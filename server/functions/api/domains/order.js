const db = require('../lib/db');
const { COLL, ORDER_STATUS } = require('../lib/const');
const { BizError } = require('../lib/err');
const { slice } = require('../lib/page');
const { validateCart } = require('../lib/cart-rule');
const state = require('../lib/state');
const cfgLib = require('../lib/config');
const { judge } = require('../lib/temperature');

function orderNoOf() {
  const d = new Date();
  const p = n => (n < 10 ? '0' + n : '' + n);
  const ymd = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate());
  return 'SC' + ymd + String(Math.floor(100000 + Math.random() * 900000));
}

/** 把「购物车条目 / 直接购买条目」统一成下单项 */
async function resolveItems(ctx, data) {
  let src = data.items;
  if (!src || !src.length) {
    const cart = await db.one(COLL.carts, { openid: ctx.openid });
    src = (cart && cart.items) || [];
  }
  const rows = [];
  for (const it of src) {
    const p = await db.byId(COLL.products, it.productId);
    if (!p) throw new BizError(404, '商品不存在或已下架');
    const qty = Math.max(1, Number(it.qty) || 1);
    rows.push({
      productId: p._id, title: p.title, qty,
      tempClass: p.tempClass, priceFen: p.priceFen, stock: p.stock, status: p.status,
      snapshot: {
        priceFen: p.priceFen, tempClass: p.tempClass, spec: p.spec || '', unit: p.unit || '份',
        origin: p.origin || '', shelfLifeDays: p.shelfLifeDays || 0,
        storageTempText: p.storageTempText || ''
      }
    });
  }
  return rows;
}

async function preview(ctx, data) {
  const cfg = await cfgLib.load();
  const items = await resolveItems(ctx, data);
  const v = validateCart(items, { minOrderFen: cfg.minOrderFen });

  const goodsFen = items.reduce((s, i) => s + i.priceFen * i.qty, 0);
  const deliveryFen = goodsFen > 0 ? cfg.deliveryFen : 0;

  let address = null;
  if (data.addressId) address = await db.byId(COLL.addresses, data.addressId);
  if (!address) address = await db.one(COLL.addresses, { openid: ctx.openid, isDefault: true });

  return {
    items: items.map(i => ({
      productId: i.productId, title: i.title, qty: i.qty, priceFen: i.priceFen,
      tempClass: i.tempClass, spec: i.snapshot.spec, amountFen: i.priceFen * i.qty
    })),
    amount: { goodsFen, deliveryFen, discountFen: 0, payableFen: goodsFen + deliveryFen },
    address, slots: cfg.slots,
    errors: v.errors, pass: v.pass
  };
}

async function create(ctx, data) {
  const cfg = await cfgLib.load();

  // 幂等：同一 idemKey 直接返回上一单
  if (data.idemKey) {
    const dup = await db.one(COLL.orders, { idemKey: data.idemKey });
    if (dup) return { orderNo: dup.orderNo, payableFen: dup.amount.payableFen, duplicated: true };
  }

  const items = await resolveItems(ctx, data);
  if (!items.length) throw new BizError(1003, '购物车是空的');
  const v = validateCart(items, { minOrderFen: cfg.minOrderFen });
  if (!v.pass) {
    const first = v.errors.filter(e => e.level === 'error')[0];
    throw new BizError(first.code || 1003, first.msg);
  }

  const address = data.addressId
    ? await db.byId(COLL.addresses, data.addressId)
    : await db.one(COLL.addresses, { openid: ctx.openid, isDefault: true });
  if (!address) throw new BizError(1003, '先选一个收货地址');

  const goodsFen = items.reduce((s, i) => s + i.priceFen * i.qty, 0);
  const deliveryFen = cfg.deliveryFen;
  const orderNo = orderNoOf();
  const now = Date.now();

  // 事务：扣库存 + 写单（同一事务，避免扣了库存没单）
  const orderId = await db.tx(async tx => {
    for (const it of items) {
      const p = await tx.collection(COLL.products).doc(it.productId).get();
      if ((p.data.stock || 0) < it.qty) throw new BizError(1001, '「' + p.data.title + '」库存不足');
      await tx.collection(COLL.products).doc(it.productId).update({
        data: { stock: db._.inc(-it.qty), sales: db._.inc(it.qty) }
      });
    }
    const r = await tx.collection(COLL.orders).add({
      data: {
        orderNo, openid: ctx.openid, status: ORDER_STATUS.PENDING_PAY,
        items: items.map(i => ({ productId: i.productId, title: i.title, qty: i.qty, snapshot: i.snapshot })),
        amount: { goodsFen, deliveryFen, discountFen: 0, payableFen: goodsFen + deliveryFen, paidFen: 0 },
        address: {
          campusId: address.campusId, areaId: address.areaId, buildingId: address.buildingId,
          room: address.room, contact: address.contact, phone: address.phone,
          nodeId: address.nodeId || 5, lat: address.lat || 0, lng: address.lng || 0
        },
        expectSlot: data.expectSlot || cfg.slots[0],
        remark: data.remark || '',
        pay: { mode: cfg.PAY_MODE, transactionId: '', paidAt: 0 },
        delivery: { batchNo: '', taskNo: '', riderId: '', boxId: '', sensorNo: '', pickupCode: '', pickupDeadline: 0, stationId: 'S1' },
        temp: { min: null, max: null, avg: null, maxDeviation: 0, alarmCount: 0, brokenChain: false },
        timeline: [{ status: ORDER_STATUS.PENDING_PAY, at: now, operatorRole: 'user' }],
        relationRentalNo: data.relationRentalNo || '',
        createdAt: now, paidAt: 0, acceptedAt: 0, pickedAt: 0, deliveredAt: 0, completedAt: 0, canceledAt: 0,
        cancelReason: '', idemKey: data.idemKey || ''
      }
    });
    return r._id;
  });

  // 清掉已下单的购物车条目
  const cart = await db.one(COLL.carts, { openid: ctx.openid });
  if (cart) {
    const ids = items.map(i => i.productId);
    const rest = (cart.items || []).filter(i => ids.indexOf(i.productId) < 0);
    await db.updateById(COLL.carts, cart._id, { items: rest, updatedAt: Date.now() });
  }

  return { orderNo, payableFen: goodsFen + deliveryFen, orderId };
}

async function list(ctx, data) {
  const where = { openid: ctx.openid };
  if (data.status === 'paying') where.status = ORDER_STATUS.PENDING_PAY;
  else if (data.status === 'doing') where.status = db._.in([ORDER_STATUS.PENDING_ACCEPT, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PICKING, ORDER_STATUS.OUTBOUND, ORDER_STATUS.DELIVERING, ORDER_STATUS.DELIVERED, ORDER_STATUS.ABNORMAL]);
  else if (data.status === 'done') where.status = db._.in([ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELED, ORDER_STATUS.REFUNDED]);

  const rows = await db.all(COLL.orders, where, { limit: 200, orderBy: { field: 'createdAt', desc: true } });
  return slice(rows, data.pageSize || 20, data.cursor);
}

async function detail(ctx, data) {
  const order = await db.one(COLL.orders, { orderNo: data.orderNo });
  if (!order) throw new BizError(404, '订单不存在');
  if (order.openid !== ctx.openid && ctx.user.role === 'user') throw new BizError(403, '无权查看');

  const events = await db.all(COLL.orderEvents, { bizNo: data.orderNo }, { limit: 50, orderBy: { field: 'at', desc: false } });
  const readings = await db.all(COLL.tempReadings, { orderNo: data.orderNo }, { limit: 400, orderBy: { field: 'at', desc: false } });
  const tempClass = (order.items && order.items[0] && order.items[0].snapshot.tempClass) || 'COLD';

  return {
    order,
    events,
    tempCurve: { points: readings.map(r => ({ at: r.at, temp: r.temp })), base: require('../lib/temperature').BASE[tempClass] },
    report: judge(readings, tempClass)
  };
}

async function cancel(ctx, data) {
  return state.changeOrder(data.orderNo, 'order.cancel', {
    idemKey: data.idemKey, operatorRole: 'user', payload: { reason: data.reason || '用户取消' }
  });
}

async function confirm(ctx, data) {
  return state.changeOrder(data.orderNo, 'order.confirm', {
    idemKey: data.idemKey, operatorRole: 'user', payload: {}
  });
}

async function aftersale(ctx, data) {
  const order = await db.one(COLL.orders, { orderNo: data.orderNo });
  if (!order) throw new BizError(404, '订单不存在');
  const r = await state.changeOrder(data.orderNo, 'order.aftersale', {
    idemKey: data.idemKey, operatorRole: 'user',
    payload: { type: data.type, desc: data.desc, images: data.images || [] }
  });
  return { afterSaleNo: 'AS' + String(Date.now()).slice(-9), ok: r.ok !== false };
}

module.exports = { preview, create, list, detail, cancel, confirm, aftersale };
