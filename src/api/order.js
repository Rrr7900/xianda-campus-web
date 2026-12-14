import { call } from './index.js'

export const preview = (d) => call('order.preview', d, { loading: true })
export const create = (d) => call('order.create', d, { loading: '提交订单', idem: true })
export const list = (d) => call('order.list', d || {}, { silent: true })
export const detail = (orderNo) => call('order.detail', { orderNo })
export const cancel = (orderNo) => call('order.cancel', { orderNo }, { loading: true, idem: true })
export const confirm = (orderNo) => call('order.confirm', { orderNo }, { loading: true, idem: true })
export const aftersale = (d) => call('order.aftersale', d, { loading: true })

export const cart = {
  get: () => call('cart.get', {}, { silent: true }),
  add: (productId, qty) => call('cart.add', { productId, qty: qty || 1 }, { silent: true }),
  update: (productId, qty) => call('cart.update', { productId, qty }, { silent: true }),
  remove: (productId) => call('cart.remove', { productId }, { silent: true }),
  validate: () => call('cart.validate', {}, { silent: true })
}

export const pay = { create: (orderNo) => call('pay.create', { orderNo }, { loading: '支付中' }) }
export const temp = {
  curve: (orderNo) => call('temp.curve', { orderNo }, { silent: true }),
  report: (orderNo) => call('temp.report', { orderNo }, { silent: true })
}
