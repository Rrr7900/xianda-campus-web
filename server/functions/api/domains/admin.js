const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');
const { slice } = require('../lib/page');
const state = require('../lib/state');
const auth = require('../auth');

async function ensureAdmin(ctx) {
  if (ctx.user.role !== 'admin') throw new BizError(403, '需要管理员权限');
}

async function products(ctx, data) {
  await ensureAdmin(ctx);
  const rows = await db.all(COLL.products, {}, { limit: 200, orderBy: { field: 'categoryId', desc: false } });
  return slice(rows, data.pageSize || 20, data.cursor);
}

async function productSave(ctx, data) {
  await ensureAdmin(ctx);
  const p = data.product || {};
  if (!p.title || !p.priceFen || !p.tempClass) throw new BizError(1003, '名称、价格、温区必填');
  const patch = {
    title: p.title, subtitle: p.subtitle || '', images: p.images || [],
    categoryId: p.categoryId || 'c1',
    tempClass: p.tempClass,
    origin: p.origin || '', shelfLifeDays: p.shelfLifeDays || 0,
    storageTempText: p.storageTempText || '',
    productionDate: p.productionDate || null, expireAt: p.expireAt || null,
    batchNo: p.batchNo || '', priceFen: p.priceFen, memberPriceFen: p.memberPriceFen || p.priceFen,
    stock: p.stock === undefined ? 0 : p.stock, unit: p.unit || '份', spec: p.spec || '',
    status: p.status || 'on', tags: p.tags || [], updatedAt: Date.now()
  };
  if (p._id) {
    await db.updateById(COLL.products, p._id, patch);
    return { _id: p._id };
  }
  patch.sales = 0;
  patch.createdAt = Date.now();
  const id = await db.add(COLL.products, patch);
  return { _id: id };
}

async function stock(ctx, data) {
  await ensureAdmin(ctx);
  const p = await db.byId(COLL.products, data.productId);
  if (!p) throw new BizError(404, '商品不存在');
  const delta = Number(data.delta) || 0;
  const next = Math.max(0, (p.stock || 0) + delta);
  await db.updateById(COLL.products, p._id, { stock: next, updatedAt: Date.now() });
  return { stock: next, reason: data.reason || '' };
}

async function orders(ctx, data) {
  await ensureAdmin(ctx);
  const where = {};
  if (data.status) where.status = data.status;
  let rows = await db.all(COLL.orders, where, { limit: 200, orderBy: { field: 'createdAt', desc: true } });
  if (data.keyword) {
    const k = data.keyword;
    rows = rows.filter(o => o.orderNo.indexOf(k) >= 0 || (o.address.room || '').indexOf(k) >= 0 || (o.address.contact || '').indexOf(k) >= 0);
  }
  return slice(rows, data.pageSize || 20, data.cursor);
}

async function alarms(ctx, data) {
  await ensureAdmin(ctx);
  const where = {};
  if (data.level) where.level = Number(data.level);
  if (data.status) where.status = data.status;
  const rows = await db.all(COLL.tempAlarms, where, { limit: 100, orderBy: { field: 'startedAt', desc: true } });
  return { list: rows };
}

async function handleAlarm(ctx, data) {
  await ensureAdmin(ctx);
  const a = await db.byId(COLL.tempAlarms, data.alarmId);
  if (!a) throw new BizError(404, '告警不存在');
  await db.updateById(COLL.tempAlarms, a._id, {
    status: data.action === 'dismiss' ? 'dismissed' : 'confirmed',
    note: data.note || '',
    handledBy: ctx.openid,
    handledAt: Date.now()
  });
  return { ok: true };
}

async function dispatch(ctx, data) {
  await ensureAdmin(ctx);
  const o = await db.one(COLL.orders, { orderNo: data.orderNo });
  if (!o) throw new BizError(404, '订单不存在');
  await db.updateById(COLL.orders, o._id, { 'delivery.riderId': data.riderId || '' });
  return { ok: true };
}

async function refund(ctx, data) {
  await ensureAdmin(ctx);
  return state.changeOrder(data.orderNo, 'admin.refund', {
    idemKey: data.idemKey, operatorRole: 'admin', payload: { reason: data.reason || '' }
  });
}

async function redispatch(ctx, data) {
  await ensureAdmin(ctx);
  return state.changeOrder(data.orderNo, 'admin.redispatch', {
    idemKey: data.idemKey, operatorRole: 'admin', payload: { riderId: data.riderId || '' }
  });
}

async function rentals(ctx, data) {
  await ensureAdmin(ctx);
  const where = {};
  if (data.status) where.status = data.status;
  let rows = await db.all(COLL.rentals, where, { limit: 200, orderBy: { field: 'createdAt', desc: true } });
  if (data.keyword) rows = rows.filter(r => r.rentalNo.indexOf(data.keyword) >= 0);
  const p = slice(rows, data.pageSize || 20, data.cursor);
  // 带出设备与到期信息，管理端一眼看出该催谁
  p.list = p.list.map(r => Object.assign({}, r, {
    equipmentNos: (r.items || []).map(i => i.equipmentNo),
    overdueDays: r.endAt && Date.now() > r.endAt ? Math.ceil((Date.now() - r.endAt) / 86400000) : 0
  }));
  return p;
}

async function claimReview(ctx, data) {
  await ensureAdmin(ctx);
  return state.changeRental(data.rentalNo, 'admin.claimReview', {
    operatorRole: 'admin',
    payload: { action: data.action || 'approve', amountFen: Number(data.amountFen), note: data.note || '' }
  });
}

async function equipmentList(ctx, data) {
  await ensureAdmin(ctx);
  const where = {};
  if (data.status) where.status = data.status;
  if (data.stationId) where.stationId = data.stationId;
  const rows = await db.all(COLL.equipments, where, { limit: 100 });
  return { list: rows };
}

async function equipmentSave(ctx, data) {
  await ensureAdmin(ctx);
  const e = data.equipment || {};
  const patch = {
    type: e.type, spec: e.spec || '', tempClass: e.tempClass || 'COLD',
    stationId: e.stationId || 'S1',
    depositFen: e.depositFen, rentFenPerDay: e.rentFenPerDay,
    sensorNo: e.sensorNo || '', updatedAt: Date.now()
  };
  if (e._id) {
    await db.updateById(COLL.equipments, e._id, patch);
    return { _id: e._id };
  }
  patch.equipmentNo = e.equipmentNo;
  patch.status = 'IDLE';
  patch.currentRentalNo = '';
  patch.rentCount = 0;
  patch.createdAt = Date.now();
  const id = await db.add(COLL.equipments, patch);
  return { _id: id };
}

async function equipmentRetire(ctx, data) {
  await ensureAdmin(ctx);
  const e = await db.one(COLL.equipments, { equipmentNo: data.equipmentNo });
  if (!e) throw new BizError(404, '设备不存在');
  if (e.status === 'RENTED') throw new BizError(1003, '设备还在租用中，不能报废');
  await db.updateById(COLL.equipments, e._id, { status: 'RETIRED', retireReason: data.reason || '' });
  return { ok: true };
}

module.exports = {
  products, productSave, stock, orders, alarms, handleAlarm, dispatch, refund, redispatch,
  rentals, claimReview, equipmentList, equipmentSave, equipmentRetire
};
