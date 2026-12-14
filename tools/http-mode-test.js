/**
 * 验证「HTTP 访问服务」这条路径：给 api 云函数喂一个 HTTP 事件，看它能不能返回
 * { statusCode, headers, body }，以及不带 OPENID 时靠 x-openid 认身份是否正常。
 *
 *   node tools/http-mode-test.js
 */

import Module from 'node:module'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { sdk, runAs, attachPersistence, rawFind } from '../server/mock-cloud.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const require = createRequire(import.meta.url)

// 不落盘，避免影响本地数据
attachPersistence('')

const orig = Module._load
Module._load = function (req, parent, isMain) {
  if (req === 'wx-server-sdk') return sdk
  return orig.apply(this, arguments)
}

const apiMain = require(path.join(ROOT, 'server/functions/api/index.js')).main
const initMain = require(path.join(ROOT, 'server/functions/init/index.js')).main

let pass = 0
const fails = []
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + name) }
  else { fails.push(name); console.log('  ✗ ' + name + (detail ? ' → ' + JSON.stringify(detail).slice(0, 120) : '')) }
}

const http = (method, body, headers) => ({
  httpMethod: method,
  path: '/api',
  headers: headers || {},
  body: body === undefined ? '' : JSON.stringify(body),
  isBase64Encoded: false,
  queryStringParameters: {}
})

async function callHttp(payload, openid) {
  const res = await apiMain(http('POST', payload, openid ? { 'x-openid': openid } : {}))
  return { status: res.statusCode, headers: res.headers, result: JSON.parse(res.body) }
}

;(async () => {
  console.log('\n=== 播种 ===')
  await runAs('seed-user', () => initMain({ action: 'seed' }))
  ok('种子已写入', rawFind('products', {}).length === 12)

  console.log('\n=== 1. HTTP 形态 ===')
  const opt = await apiMain(http('OPTIONS'))
  ok('OPTIONS 预检 → 204', opt.statusCode === 204, opt.statusCode)
  ok('带 CORS 头', !!opt.headers && opt.headers['access-control-allow-origin'] === '*', opt.headers)

  const bad = await apiMain({ httpMethod: 'POST', headers: {}, body: '{oops', isBase64Encoded: false })
  ok('非法 JSON → 400', bad.statusCode === 400, bad.statusCode)

  console.log('\n=== 2. 身份来自 x-openid ===')
  const cat = await callHttp({ action: 'catalog.categories', data: {} }, 'web-test-1')
  ok('HTTP 调用成功', cat.status === 200 && cat.result.code === 0, cat.result)
  ok('拿到 6 个分类', cat.result.data.list.length === 6)

  const login = await callHttp({ action: 'user.login', data: {} }, 'web-test-1')
  ok('首次调用自动建用户', login.result.code === 0 && login.result.data.openid === 'web-test-1', login.result)
  ok('默认角色 user', login.result.data.role === 'user')

  const login2 = await callHttp({ action: 'user.login', data: {} }, 'web-test-2')
  ok('换一个 x-openid 是另一个人', login2.result.data.openid === 'web-test-2')

  console.log('\n=== 3. 演示身份切换（云开发里也能验收三端） ===')
  const role = await callHttp({ action: 'demo.setRole', data: { role: 'admin' } }, 'web-test-1')
  ok('切到 admin', role.result.code === 0 && role.result.data.role === 'admin', role.result)
  const adminOrders = await callHttp({ action: 'admin.orders', data: { pageSize: 5 } }, 'web-test-1')
  ok('admin 身份可调管理端', adminOrders.result.code === 0, adminOrders.result.code)
  const deny = await callHttp({ action: 'admin.orders', data: {} }, 'web-test-2')
  ok('另一个用户仍是 403', deny.result.code === 403, deny.result.code)

  console.log('\n=== 4. 下单 / 支付 / 认单（端到端）===')
  const addr = await callHttp({ action: 'addr.save', data: {
    buildingId: '北区5栋', room: '302', contact: '张三', phone: '13800000000', tag: '宿舍', isDefault: true
  } }, 'web-test-2')
  const order = await callHttp({ action: 'order.create', data: {
    items: [{ productId: 'p01', qty: 1 }, { productId: 'p02', qty: 2 }],
    addressId: addr.result.data._id, expectSlot: '11:30-12:00', idemKey: 'http-test-1'
  } }, 'web-test-2')
  ok('HTTP 下单成功', order.result.code === 0, order.result)

  const pay = await callHttp({ action: 'pay.create', data: { orderNo: order.result.data.orderNo } }, 'web-test-2')
  ok('mock 支付成功', pay.result.code === 0 && pay.result.data.paid === true, pay.result)

  console.log('\n=== 5. 小程序 SDK 形态仍然可用（回归）===')
  const sdkRes = await runAs('mini-openid-1', () => apiMain({ action: 'catalog.categories', data: {} }))
  ok('action 形态返回 code/data', sdkRes.code === 0 && sdkRes.data.list.length === 6, sdkRes.code)

  console.log('\n==================================================')
  console.log('通过 ' + pass + ' 项，失败 ' + fails.length + ' 项')
  if (fails.length) { fails.forEach(f => console.log('  - ' + f)); process.exit(1) }
  console.log('HTTP 访问服务 与小程度调用两种形态都正常')
})().catch(e => { console.error('\n异常:', e); process.exit(1) })
