/**
 * 复现「接单后开始备货」：浏览器内后端下，订单合并进已有任务后调 delivery.startPicking 会不会失败。
 *   node tools/test-route-api.js
 */

import Module from 'node:module'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const mem = new Map()
globalThis.window = {
  localStorage: {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k)
  }
}

const { createBrowserSdk } = await import('../src/backend/browser-sdk.js')
const { createRuntime } = await import('../src/backend/runtime-core.js')

const bundle = createBrowserSdk({ getOpenid: () => 'web-test', storageKey: 'xd_route_api' })
const require = createRequire(import.meta.url)
const orig = Module._load
Module._load = function (req, parent, isMain) {
  if (req === 'wx-server-sdk') return bundle.sdk
  return orig.apply(this, arguments)
}
const apiMain = require(path.join(ROOT, 'server/functions/api/index.js')).main
const initMain = require(path.join(ROOT, 'server/functions/init/index.js')).main
const runtime = createRuntime({ apiMain, initMain, rawFind: bundle.rawFind, rawInsert: bundle.rawInsert, flush: bundle.flush })

const call = async (action, data) => runtime.localCall(action, data || {})

// 触发播种
await call('user.login', {})

// 下单（16:30 档，与演示待接单任务同楼同档 → 会合并）
await call('cart.add', { productId: 'p08', qty: 1 })
await call('cart.add', { productId: 'p03', qty: 1 })
const addr = bundle.rawFind('addresses', {})[0]
const o = await call('order.create', { addressId: addr._id, expectSlot: '16:30-17:00', remark: '放门口' })
console.log('order.create:', o.code, o.msg)
const pay = await call('pay.create', { orderNo: o.data.orderNo })
console.log('pay.create:', pay.code, pay.msg)

const tasks = bundle.rawFind('deliveries', { status: 'PENDING' })
console.log('pending tasks:', tasks.length, tasks.map(t => ({ taskNo: t.taskNo, orders: (t.orderNos || []).length })))

const task = tasks[0]
await call('demo.setRole', { role: 'rider' })
const acc = await call('delivery.accept', { taskNo: task.taskNo, idemKey: 't-accept' })
console.log('accept:', acc.code, acc.msg)
const sp = await call('delivery.startPicking', { taskNo: task.taskNo })
console.log('startPicking:', sp.code, sp.msg)
const t2 = bundle.rawFind('deliveries', { taskNo: task.taskNo })[0]
console.log('task status after startPicking:', t2 && t2.status)
console.log('orders:', bundle.rawFind('orders', {}).map(x => ({ no: x.orderNo, status: x.status })))
