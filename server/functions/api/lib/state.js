const db = require('./db');
const { BizError } = require('./err');
const { COLL } = require('./const');

/**
 * 全案唯一的状态变更入口（文档 §5.3）。
 * 任何页面、任何 domain 都不允许直接 update status 字段。
 *
 * @param {object} opt { main, events, key, doc, event, idemKey, operatorRole, payload, transitions }
 */
async function changeStatus(opt) {
  const main = opt.main;
  const events = opt.events;
  const doc = opt.doc;
  const event = opt.event;
  const idemKey = opt.idemKey || '';
  const role = opt.operatorRole || 'system';
  const payload = opt.payload || {};
  const transitions = opt.transitions;

  if (!doc) throw new BizError(404, '单据不存在');

  // 1) 幂等：同一个键已经有结果，直接还回去
  if (idemKey) {
    const dup = await db.one(events, { idemKey });
    if (dup) return dup.result || { ok: true };
  }

  // 2) 合法性：只认流转表里的组合
  const rule = transitions.filter(r => r.from === doc.status && r.event === event)[0];
  if (!rule) throw new BizError(1003, '状态 ' + doc.status + ' 不允许 ' + event);

  // 3) 守卫
  if (rule.guard) await rule.guard(doc, payload, role);

  const at = Date.now();
  const patch = Object.assign({ status: rule.to, updatedAt: at }, rule.patch ? rule.patch(doc, payload) : {});
  if (rule.stamp) patch[rule.stamp] = at;

  let result = { ok: true };
  await db.tx(async tx => {
    if (rule.effect) {
      const r = await rule.effect(tx, doc, payload, at);
      if (r) result = r;
    }
    await tx.collection(events).add({
      data: {
        bizNo: doc[opt.key],
        from: doc.status,
        to: rule.to,
        event,
        idemKey,
        operatorRole: role,
        at,
        meta: payload,
        result
      }
    });
    await tx.collection(main).doc(doc._id).update({ data: patch });
  });

  return result;
}

/** 按订单号取单并流转 */
async function changeOrder(orderNo, event, ctx) {
  const { ORDER_TRANSITIONS } = require('./transitions');
  const order = await db.one(COLL.orders, { orderNo });
  return changeStatus({
    main: COLL.orders, events: COLL.orderEvents, key: 'orderNo',
    doc: order, event, transitions: ORDER_TRANSITIONS,
    idemKey: (ctx && ctx.idemKey) || '', operatorRole: (ctx && ctx.operatorRole) || 'system',
    payload: (ctx && ctx.payload) || {}
  });
}

/** 按租赁号取单并流转 */
async function changeRental(rentalNo, event, ctx) {
  const { RENTAL_TRANSITIONS } = require('./transitions');
  const rental = await db.one(COLL.rentals, { rentalNo });
  return changeStatus({
    main: COLL.rentals, events: COLL.rentalEvents, key: 'rentalNo',
    doc: rental, event, transitions: RENTAL_TRANSITIONS,
    idemKey: (ctx && ctx.idemKey) || '', operatorRole: (ctx && ctx.operatorRole) || 'system',
    payload: (ctx && ctx.payload) || {}
  });
}

module.exports = { changeStatus, changeOrder, changeRental };
