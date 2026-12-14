const db = require('../lib/db');
const { COLL, RENTAL_STATUS, EQUIP_STATUS, DAY } = require('../lib/const');
const { BizError } = require('../lib/err');
const { slice } = require('../lib/page');
const cfgLib = require('../lib/config');
const state = require('../lib/state');

const TYPE_NAME = { BOX_M: '保温箱（中）', BOX_L: '保温箱（大）', ICE: '冰袋', BAG: '保温袋' };
const TYPE_TEMP = { BOX_M: 'COLD', BOX_L: 'FROZEN', ICE: 'FROZEN', BAG: 'COLD' };

function rentalNoOf() {
  const d = new Date();
  const p = n => (n < 10 ? '0' + n : '' + n);
  const ymd = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate());
  return 'RT' + ymd + String(Math.floor(100000 + Math.random() * 900000));
}

function code6() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function plans() {
  const cfg = await cfgLib.load();
  const types = cfg.rental.types;
  const list = Object.keys(types).map(type => ({
    type,
    name: TYPE_NAME[type] || type,
    spec: types[type].spec,
    tempClass: TYPE_TEMP[type] || 'COLD',
    depositFen: types[type].depositFen,
    rentFenPerDay: types[type].rentFenPerDay,
    maxDays: cfg.rental.maxDays
  }));
  return { list };
}

async function stock(ctx, data) {
  const where = { status: EQUIP_STATUS.IDLE };
  if (data.stationId) where.stationId = data.stationId;
  if (data.type) where.type = data.type;
  const rows = await db.all(COLL.equipments, where, { limit: 100 });
  return {
    list: rows.map(e => ({
      equipmentNo: e.equipmentNo, type: e.type, spec: e.spec,
      tempClass: e.tempClass, stationId: e.stationId, sensorNo: e.sensorNo || ''
    }))
  };
}

/** 把 [{type, qty}] 展开成具体设备；takeDevices=false 时只算数量 */
async function pickDevices(items, stationId, take) {
  const picked = [];
  for (const it of items) {
    if (it.equipmentNo) {
      const e = await db.one(COLL.equipments, { equipmentNo: it.equipmentNo });
      if (!e) throw new BizError(404, '设备不存在');
      if (e.status !== EQUIP_STATUS.IDLE) throw new BizError(1007, e.equipmentNo + ' 已被租走');
      picked.push(e);
      continue;
    }
    const qty = Math.max(1, Number(it.qty) || 1);
    const rows = await db.all(COLL.equipments, Object.assign({ status: EQUIP_STATUS.IDLE, type: it.type }, stationId ? { stationId } : {}), { limit: 20 });
    if (rows.length < qty) throw new BizError(1007, (TYPE_NAME[it.type] || it.type) + ' 可租数量不足（还剩 ' + rows.length + '）');
    rows.slice(0, qty).forEach(e => picked.push(e));
  }
  return picked;
}

async function price(items, days) {
  const cfg = await cfgLib.load();
  const d = Math.max(1, Math.min(cfg.rental.maxDays, Number(days) || 1));
  let rentFen = 0;
  let depositFen = 0;
  items.forEach(e => {
    rentFen += (e.rentFenPerDay || 0) * d;
    depositFen += e.depositFen || 0;
  });
  return { days: d, rentFen, depositFen, totalFen: rentFen + depositFen };
}

async function preview(ctx, data) {
  const devices = await pickDevices(data.items || [], data.stationId, false);
  const p = await price(devices, data.days);
  return {
    devices: devices.map(e => ({ equipmentNo: e.equipmentNo, type: e.type, spec: e.spec })),
    amount: p,
    stationId: data.stationId || ''
  };
}

async function create(ctx, data) {
  const cfg = await cfgLib.load();
  const now = Date.now();

  if (ctx.user.rentalBanUntil && ctx.user.rentalBanUntil > now) {
    throw new BizError(1008, '租赁权限暂停中，' + new Date(ctx.user.rentalBanUntil).toLocaleDateString() + ' 后恢复');
  }
  if (data.idemKey) {
    const dup = await db.one(COLL.rentals, { idemKey: data.idemKey });
    if (dup) return { rentalNo: dup.rentalNo, totalFen: dup.amount.totalFen, duplicated: true };
  }

  const devices = await pickDevices(data.items || [], data.stationId, true);
  if (!devices.length) throw new BizError(1003, '没有选中设备');
  const p = await price(devices, data.days);
  const days = p.days;
  const rentalNo = rentalNoOf();

  const id = await db.tx(async tx => {
    for (const e of devices) {
      const cur = await tx.collection(COLL.equipments).doc(e._id).get();
      if (cur.data.status !== EQUIP_STATUS.IDLE) throw new BizError(1007, e.equipmentNo + ' 刚被租走');
      await tx.collection(COLL.equipments).doc(e._id).update({
        data: { status: EQUIP_STATUS.RESERVED, currentRentalNo: rentalNo }
      });
    }
    const r = await tx.collection(COLL.rentals).add({
      data: {
        rentalNo, openid: ctx.openid, status: RENTAL_STATUS.PENDING_PAY,
        items: devices.map(e => ({
          equipmentNo: e.equipmentNo, type: e.type, spec: e.spec,
          tempClass: e.tempClass, depositFen: e.depositFen, rentFenPerDay: e.rentFenPerDay
        })),
        days, startAt: 0, endAt: 0,
        stationId: data.stationId || devices[0].stationId,
        amount: {
          rentFen: p.rentFen, depositFen: p.depositFen, overdueFen: 0,
          cleanFen: 0, claimFen: 0, refundFen: 0, paidFen: p.totalFen, totalFen: p.totalFen
        },
        pickup: { code: '', at: 0, by: '' },
        return: { code: '', expireAt: 0, at: 0, stationId: '', by: '' },
        inspect: { grade: '', photos: [], note: '', at: 0, by: '' },
        depositRefund: { state: 'NONE', amountFen: 0, at: 0, refundId: '' },
        relationOrderNo: data.relationOrderNo || '',
        timeline: [{ status: RENTAL_STATUS.PENDING_PAY, at: now, operatorRole: 'user' }],
        createdAt: now, paidAt: 0, completedAt: 0, canceledAt: 0, cancelReason: '',
        idemKey: data.idemKey || ''
      }
    });
    return r._id;
  });

  // mock 支付：与真实支付走同一条 rental.pay 流转
  if (cfg.PAY_MODE === 'mock') {
    const code = code6();
    await db.updateById(COLL.rentals, id, {
      'pickup.code': code,
      'amount.paidFen': p.totalFen,
      paidAt: now
    });
    await state.changeRental(rentalNo, 'rental.pay', { operatorRole: 'system', payload: { mode: 'mock' } });
    return { rentalNo, totalFen: p.totalFen, paid: true, pickupCode: code };
  }

  return { rentalNo, totalFen: p.totalFen, paid: false };
}

async function list(ctx, data) {
  const where = { openid: ctx.openid };
  if (data.status) where.status = data.status;
  const rows = await db.all(COLL.rentals, where, { limit: 100, orderBy: { field: 'createdAt', desc: true } });
  return slice(rows, data.pageSize || 20, data.cursor);
}

async function detail(ctx, data) {
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  if (r.openid !== ctx.openid && ctx.user.role === 'user') throw new BizError(403, '无权查看');
  const events = await db.all(COLL.rentalEvents, { bizNo: data.rentalNo }, { limit: 50, orderBy: { field: 'at', desc: false } });
  const equipments = [];
  for (const it of r.items) {
    const e = await db.one(COLL.equipments, { equipmentNo: it.equipmentNo });
    if (e) equipments.push({ equipmentNo: e.equipmentNo, type: e.type, status: e.status, sensorNo: e.sensorNo || '' });
  }
  return { rental: r, events, equipments };
}

async function renew(ctx, data) {
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  if (r.openid !== ctx.openid) throw new BizError(403, '无权操作');
  return state.changeRental(data.rentalNo, 'rental.renew', {
    idemKey: data.idemKey, operatorRole: 'user', payload: { days: Number(data.days) || 1 }
  });
}

async function applyReturn(ctx, data) {
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  if (r.openid !== ctx.openid) throw new BizError(403, '无权操作');
  const cfg = await cfgLib.load();
  const code = code6();
  await db.updateById(COLL.rentals, r._id, {
    'return.code': code,
    'return.expireAt': Date.now() + (cfg.rental.returnCodeHours || 24) * 3600000
  });
  const res = await state.changeRental(data.rentalNo, 'rental.applyReturn', {
    idemKey: data.idemKey, operatorRole: 'user', payload: {}
  });
  return { returnCode: code, expireAt: Date.now() + 24 * 3600000, ok: res.ok !== false };
}

async function cancel(ctx, data) {
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  if (r.openid !== ctx.openid) throw new BizError(403, '无权操作');
  return state.changeRental(data.rentalNo, 'rental.cancel', {
    idemKey: data.idemKey, operatorRole: 'user', payload: {}
  });
}

/** 取还点核销取货 */
function needAdmin(ctx) {
  if (ctx.user.role !== 'admin') throw new BizError(403, '只有取还点或运营能核销');
}

async function pickup(ctx, data) {
  needAdmin(ctx);
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  if (String(data.code || '') !== String((r.pickup || {}).code || '')) throw new BizError(1003, '取货码不对');
  return state.changeRental(data.rentalNo, 'rental.pickup', {
    idemKey: data.idemKey, operatorRole: 'admin', payload: { operatorName: ctx.user.nickName || 'station' }
  });
}

/** 取还点收件 */
async function confirmReturn(ctx, data) {
  needAdmin(ctx);
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  const rt = r.return || {};
  if (!rt.code) throw new BizError(1009, '用户还没发起归还');
  if (String(data.code || '') !== String(rt.code)) throw new BizError(1009, '归还码不对');
  if (rt.expireAt && Date.now() > rt.expireAt) throw new BizError(1009, '归还码已失效');

  return state.changeRental(data.rentalNo, 'rental.confirmReturn', {
    idemKey: data.idemKey, operatorRole: 'admin', payload: { stationId: r.stationId }
  });
}

/** 质检：A/B 直接结算，C/D 进赔付 */
async function inspect(ctx, data) {
  needAdmin(ctx);
  const r = await db.one(COLL.rentals, { rentalNo: data.rentalNo });
  if (!r) throw new BizError(404, '租赁单不存在');
  const grade = data.grade;
  if (['A', 'B', 'C', 'D'].indexOf(grade) < 0) throw new BizError(1003, '质检等级只能是 A/B/C/D');
  return state.changeRental(data.rentalNo, 'rental.inspect', {
    operatorRole: 'admin',
    payload: { grade, photos: data.photos || [], note: data.note || '' }
  });
}

module.exports = {
  plans, stock, preview, create, list, detail, renew, applyReturn, cancel,
  pickup, confirmReturn, inspect
};
