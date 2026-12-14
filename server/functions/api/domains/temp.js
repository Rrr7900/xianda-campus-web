const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');
const { judge, BASE } = require('../lib/temperature');

async function orderOf(orderNo) {
  const order = await db.one(COLL.orders, { orderNo });
  if (!order) throw new BizError(404, '订单不存在');
  return order;
}

async function curve(ctx, data) {
  const order = await orderOf(data.orderNo);
  const readings = await db.all(COLL.tempReadings, { orderNo: data.orderNo }, { limit: 400, orderBy: { field: 'at', desc: false } });
  const tempClass = (order.items[0] && order.items[0].snapshot.tempClass) || 'COLD';
  const alarms = await db.all(COLL.tempAlarms, { orderNo: data.orderNo }, { limit: 20, orderBy: { field: 'startedAt', desc: true } });
  return {
    points: readings.map(r => ({ at: r.at, temp: r.temp, source: r.source })),
    base: BASE[tempClass],
    alarms
  };
}

async function report(ctx, data) {
  const order = await orderOf(data.orderNo);
  const readings = await db.all(COLL.tempReadings, { orderNo: data.orderNo }, { limit: 400, orderBy: { field: 'at', desc: false } });
  const tempClass = (order.items[0] && order.items[0].snapshot.tempClass) || 'COLD';
  const j = judge(readings, tempClass);
  return {
    orderNo: data.orderNo,
    min: j.min, max: j.max, avg: j.avg,
    maxDeviation: j.maxDeviation, alarmCount: j.alarmCount,
    cumMin: j.cumMin,
    conclusion: j.conclusion,
    conclusionText: j.conclusion === 'PASS' ? '合格' : j.conclusion === 'RISK' ? '风险' : '断链',
    points: readings.length
  };
}

module.exports = { curve, report };
