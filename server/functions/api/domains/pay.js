const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');
const cfgLib = require('../lib/config');
const state = require('../lib/state');

/**
 * 支付：PAY_MODE=mock 时直接置为已支付，走的是同一条 pay.notify 流转，
 * 保证「mock 验收通过」与「真实支付通过」走的是同一段代码。
 */
async function create(ctx, data) {
  const cfg = await cfgLib.load();
  const order = await db.one(COLL.orders, { orderNo: data.orderNo });
  if (!order) throw new BizError(404, '订单不存在');
  if (order.openid !== ctx.openid) throw new BizError(403, '无权支付');
  if (order.status !== 'PENDING_PAY') throw new BizError(1003, '这一单不需要支付了');

  if (cfg.PAY_MODE === 'mock') {
    await db.updateById(COLL.orders, order._id, {
      pay: { mode: 'mock', transactionId: 'MOCK' + Date.now(), paidAt: Date.now() },
      'amount.paidFen': order.amount.payableFen
    });
    const r = await state.changeOrder(order.orderNo, 'pay.notify', {
      operatorRole: 'system', payload: { mode: 'mock' }
    });
    return { paid: true, orderNo: order.orderNo, taskNo: r.taskNo, mode: 'mock' };
  }

  // 真实支付：云调用统一下单，回调进 api 云函数（functionName=api, action=pay.notify）
  const res = await ctx.cloud.cloudPay.unifiedOrder({
    body: '鲜达校园-冷链订单',
    outTradeNo: order.orderNo,
    spbillCreateIp: '127.0.0.1',
    subMchId: cfg.subMchId || '',
    totalFee: order.amount.payableFen,
    envId: ctx.cloud.DYNAMIC_CURRENT_ENV,
    functionName: 'api',
    nonceStr: String(Math.random()).slice(2, 12),
    tradeType: 'JSAPI'
  });
  if (res.returnCode !== 'SUCCESS' || res.resultCode !== 'SUCCESS') {
    throw new BizError(1003, res.errCodeDes || '下单失败');
  }
  return { paid: false, payParams: res.payment };
}

/** 支付回调（真实支付时由云调用触发；mock 时内部调用） */
async function notify(ctx, data) {
  const orderNo = data.orderNo || (data.outTradeNo || '');
  if (!orderNo) throw new BizError(1003, '缺少订单号');
  const r = await state.changeOrder(orderNo, 'pay.notify', {
    operatorRole: 'system', payload: { transactionId: data.transactionId || '' }
  });
  return { errcode: 0, errmsg: 'ok', taskNo: r.taskNo };
}

module.exports = { create, notify };
