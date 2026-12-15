const db = require('../lib/db');
const { COLL, ORDER_STATUS } = require('../lib/const');
const { BizError } = require('../lib/err');
const state = require('../lib/state');
const cfgLib = require('../lib/config');
const { judge, inBase, BASE } = require('../lib/temperature');
const { DAY } = require('../lib/const');

async function taskOf(taskNo) {
  const t = await db.one(COLL.deliveries, { taskNo });
  if (!t) throw new BizError(404, '配送任务不存在');
  return t;
}

async function ordersOf(task) {
  const out = [];
  for (const no of task.orderNos || []) {
    const o = await db.one(COLL.orders, { orderNo: no });
    if (o) out.push(o);
  }
  return out;
}

/** 逐单流转：idemKey 必须带上单号，否则第二单会被幂等吃掉 */
async function eachOrder(task, event, ctx, extra) {
  const orders = await ordersOf(task);
  const results = [];
  let firstErr = null;
  for (const o of orders) {
    try {
      const idemKey = ctx && ctx.idemKey ? ctx.idemKey + ':' + o.orderNo : '';
      const r = await state.changeOrder(o.orderNo, event, {
        idemKey,
        operatorRole: (ctx && ctx.operatorRole) || 'rider',
        payload: Object.assign({ riderId: ctx && ctx.riderId, order: o }, extra || {})
      });
      results.push({ orderNo: o.orderNo, ok: true, r });
    } catch (e) {
      if (!firstErr) firstErr = e;
      results.push({ orderNo: o.orderNo, ok: false, code: e.code, msg: e.message });
    }
  }
  if (!results.some(r => r.ok) && firstErr) throw firstErr;
  return results;
}

async function hall(ctx) {
  const tasks = await db.all(COLL.deliveries, { status: 'PENDING' }, { limit: 50, orderBy: { field: 'createdAt', desc: false } });
  const list = [];
  for (const t of tasks) {
    const orders = await ordersOf(t);
    if (!orders.length) continue;
    const first = orders[0];
    const zones = [];
    orders.forEach(o => o.items.forEach(i => { if (zones.indexOf(i.snapshot.tempClass) < 0) zones.push(i.snapshot.tempClass); }));
    list.push({
      taskNo: t.taskNo,
      orderCount: orders.length,
      distance: t.plannedDistance,
      building: t.building,
      slot: t.slot,
      tempClass: zones[0] || 'COLD',
      zones,
      amountFen: orders.reduce((s, o) => s + o.amount.payableFen, 0),
      nodeSeq: t.nodeSeq
    });
  }
  // 距离近的排前面：少跑路
  list.sort((a, b) => (a.distance || 0) - (b.distance || 0));
  return { list };
}

async function accept(ctx, data) {
  const cfg = await cfgLib.load();
  const task = await taskOf(data.taskNo);
  if (task.status !== 'PENDING') throw new BizError(1003, '这一趟已被接走');

  const mine = await db.all(COLL.deliveries, { riderId: ctx.openid, status: db._.in(['ACCEPTED', 'PICKING', 'PICKED']) }, { limit: 20 });
  if (mine.length >= (cfg.batch.maxInflight || 3)) throw new BizError(1003, '手上还有 ' + mine.length + ' 趟没送完');

  await eachOrder(task, 'delivery.accept', { idemKey: data.idemKey, operatorRole: 'rider', riderId: ctx.openid });
  await db.updateById(COLL.deliveries, task._id, { riderId: ctx.openid, status: 'ACCEPTED', acceptedAt: Date.now() });
  return { ok: true, taskNo: task.taskNo };
}

async function myTasks(ctx, data) {
  const where = { riderId: ctx.openid };
  if (data.status) where.status = data.status;
  const list = await db.all(COLL.deliveries, where, { limit: 50, orderBy: { field: 'createdAt', desc: true } });
  const out = [];
  for (const t of list) {
    const orders = await ordersOf(t);
    out.push({
      taskNo: t.taskNo, status: t.status, building: t.building, slot: t.slot,
      orderCount: orders.length, distance: t.plannedDistance,
      nextAction: t.status === 'ACCEPTED' ? 'startPicking' : t.status === 'PICKING' ? 'outbound' : 'deliver',
      amountFen: orders.reduce((s, o) => s + o.amount.payableFen, 0)
    });
  }
  return { list: out };
}

async function taskDetail(ctx, data) {
  const task = await taskOf(data.taskNo);
  const orders = await ordersOf(task);
  const sensor = task.sensorNo ? await db.one(COLL.sensors, { sensorNo: task.sensorNo }) : null;
  return {
    task,
    orders: orders.map(o => ({
      orderNo: o.orderNo, status: o.status, building: o.address.buildingId, room: o.address.room,
      contact: o.address.contact, phone: o.address.phone, remark: o.remark,
      pickupCode: o.delivery.pickupCode, items: o.items.map(i => i.title + '×' + i.qty)
    })),
    route: { nodeSeq: task.nodeSeq, distance: task.plannedDistance },
    sensor,
    boxes: (await db.all(COLL.boxes, { status: '在库' }, { limit: 20 })).map(b => ({ boxNo: b.boxNo, tempClass: b.tempClass, sensorNo: b.sensorNo }))
  };
}

async function startPicking(ctx, data) {
  const task = await taskOf(data.taskNo);
  await eachOrder(task, 'delivery.startPicking', { operatorRole: 'rider', riderId: ctx.openid });
  await db.updateById(COLL.deliveries, task._id, { status: 'PICKING' });
  return { ok: true };
}

async function bindBox(ctx, data) {
  const task = await taskOf(data.taskNo);
  const box = await db.one(COLL.boxes, { boxNo: data.boxNo });
  if (!box) throw new BizError(404, '保温箱不存在');
  if (box.status !== '在库') throw new BizError(1003, '这个箱子还在路上');

  const orders = await ordersOf(task);
  for (const o of orders) {
    await db.updateById(COLL.orders, o._id, {
      'delivery.boxId': data.boxNo,
      'delivery.sensorNo': data.sensorNo || box.sensorNo || '',
      'delivery.batchNo': task.taskNo
    });
  }
  await db.updateById(COLL.deliveries, task._id, { boxId: data.boxNo, sensorNo: data.sensorNo || box.sensorNo || '' });
  return { ok: true, sensorNo: data.sensorNo || box.sensorNo || '' };
}

async function outbound(ctx, data) {
  const cfg = await cfgLib.load();
  const task = await taskOf(data.taskNo);
  const orders = await ordersOf(task);
  const tempClass = (orders[0].items[0].snapshot.tempClass) || 'COLD';

  // 发货拦截：当前温度不在基线内就不让出库（L2）
  if (task.sensorNo) {
    const last = await db.one(COLL.tempReadings, { sensorNo: task.sensorNo }, { field: 'at', desc: true });
    if (last && !inBase(last.temp, tempClass)) {
      throw new BizError(1005, '箱内温度 ' + (last.temp / 10).toFixed(1) + '℃ 越界，先降温再出库');
    }
  }

  await eachOrder(task, 'delivery.outbound', { operatorRole: 'rider', riderId: ctx.openid });
  await db.updateById(COLL.deliveries, task._id, { status: 'OUTBOUND' });
  return { ok: true };
}

async function pickup(ctx, data) {
  const task = await taskOf(data.taskNo);
  const orders = await ordersOf(task);
  const code = data.scanCode || '';
  if (code && code !== task.taskNo && orders.every(o => o.orderNo !== code)) {
    throw new BizError(1003, '扫到的不是这一趟的货');
  }
  await eachOrder(task, 'delivery.pickup', { idemKey: data.idemKey, operatorRole: 'rider', riderId: ctx.openid });
  await db.updateById(COLL.deliveries, task._id, { status: 'PICKED', pickedAt: Date.now() });
  return { ok: true };
}

async function reportTemp(ctx, data) {
  const cfg = await cfgLib.load();
  const task = await taskOf(data.taskNo);
  const orders = await ordersOf(task);
  const temp = Number(data.temp);
  if (!isFinite(temp)) throw new BizError(1003, '温度格式不对');

  const at = Date.now();
  const sensorNo = data.sensorNo || task.sensorNo || 'S-MANUAL';
  const tempClass = (orders[0].items[0].snapshot.tempClass) || 'COLD';

  for (const o of orders) {
    await db.add(COLL.tempReadings, {
      sensorNo, boxNo: task.boxId || '', orderNo: o.orderNo, taskNo: task.taskNo,
      tempClass, temp, at, source: data.source || 'manual', seq: at, offline: false
    });
  }

  // 判定：连续越界到 L2 就落告警
  const readings = await db.all(COLL.tempReadings, { taskNo: task.taskNo }, { limit: 400, orderBy: { field: 'at', desc: false } });
  const j = judge(readings, tempClass);
  let alarm = null;
  if (j.level >= 2 && !j._alarmed) {
    const open = await db.one(COLL.tempAlarms, { taskNo: task.taskNo, status: 'open' });
    if (!open) {
      const id = await db.add(COLL.tempAlarms, {
        orderNo: orders[0].orderNo, orderNos: orders.map(o => o.orderNo),
        taskNo: task.taskNo, sensorNo,
        level: j.level, rule: '连续越界 ' + (j.level === 2 ? '10' : '5') + ' 分钟',
        deviation: j.maxDeviation, minutes: j.cumMin,
        startedAt: at, status: 'open', handledBy: ''
      });
      alarm = { _id: id, level: j.level };
    }
  }

  return {
    ok: true,
    judge: {
      level: j.level,
      brokenChain: j.brokenChain,
      conclusion: j.conclusion,
      inBase: inBase(temp, tempClass),
      base: BASE[tempClass],
      alarmId: alarm ? alarm._id : ''
    }
  };
}

async function deliver(ctx, data) {
  const task = await taskOf(data.taskNo);
  const results = [];
  let code = '';
  const orders = await ordersOf(task);
  for (const o of orders) {
    const r = await state.changeOrder(o.orderNo, 'delivery.deliver', {
      idemKey: data.idemKey ? data.idemKey + ':' + o.orderNo : '',
      operatorRole: 'rider',
      payload: { mode: data.mode || 'face', photo: data.photo || '', lockerSlot: data.lockerSlot || '' }
    });
    code = r.pickupCode || code;
    results.push({ orderNo: o.orderNo, ok: true });
  }
  await db.updateById(COLL.deliveries, task._id, { status: 'DELIVERED', deliveredAt: Date.now() });
  return { ok: true, pickupCode: code, orders: results };
}

async function abnormal(ctx, data) {
  const task = await taskOf(data.taskNo);
  await eachOrder(task, 'delivery.abnormal', { operatorRole: 'rider', riderId: ctx.openid }, { type: data.type || 'OTHER', desc: data.desc || '' });
  await db.updateById(COLL.deliveries, task._id, { status: 'ABNORMAL', abnormal: { type: data.type, desc: data.desc, at: Date.now() } });
  return { ok: true };
}

/** 收益：本月已送达单量 × （基础 + 楼层加价） */
async function income(ctx, data) {
  const month = data.month || new Date().toISOString().slice(0, 7);
  const tasks = await db.all(COLL.deliveries, { riderId: ctx.openid, status: 'DELIVERED' }, { limit: 200 });
  const rows = [];
  let total = 0;
  let count = 0;
  for (const t of tasks) {
    if (String(new Date(t.deliveredAt || 0).toISOString().slice(0, 7)) !== month) continue;
    const orders = await ordersOf(t);
    const amt = orders.reduce((s, o) => {
      const floor = Number((String((o.address || {}).room || '101')).slice(0, 1)) || 1;
      return s + 250 + Math.max(0, floor - 1) * 20;
    }, 0);
    total += amt;
    count += orders.length;
    rows.push({ taskNo: t.taskNo, at: t.deliveredAt, orderCount: orders.length, amountFen: amt });
  }
  rows.sort((a, b) => b.at - a.at);
  return { month, totalFen: total, orderCount: count, list: rows };
}

module.exports = {
  hall, accept, myTasks, taskDetail, startPicking, bindBox, outbound, pickup,
  reportTemp, deliver, abnormal, income
};
