/**
 * 用 Node 跑一遍「浏览器内后端」的播种逻辑，确认演示数据（含演示单、告警）都能生成。
 *   node tools/test-browser-seed.js
 */

import Module from 'node:module'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

// 假的 localStorage，让 browser-sdk 能用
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

const bundle = createBrowserSdk({ getOpenid: () => 'web-test', storageKey: 'xd_test_seed' })

const require = createRequire(import.meta.url)
const orig = Module._load
Module._load = function (req, parent, isMain) {
  if (req === 'wx-server-sdk') return bundle.sdk
  return orig.apply(this, arguments)
}

const apiMain = require(path.join(ROOT, 'server/functions/api/index.js')).main
const initMain = require(path.join(ROOT, 'server/functions/init/index.js')).main

const runtime = createRuntime({
  apiMain, initMain,
  rawFind: bundle.rawFind,
  rawInsert: bundle.rawInsert,
  flush: bundle.flush
})

let pass = 0
const fails = []
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + name) }
  else { fails.push(name); console.log('  ✗ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail).slice(0, 140) : '')) }
}

console.log('\n=== 播种（浏览器内后端）===')
const r = await runtime.localCall('user.login', {})
ok('播种后能登录', r.code === 0 && !!r.data.openid, r)
ok('分类 6 个', bundle.rawFind('categories', {}).length === 6)
ok('商品 12 个', bundle.rawFind('products', {}).length === 12)
ok('演示订单 2 张', bundle.rawFind('orders', {}).length === 2, bundle.rawFind('orders', {}).length)
ok('1 张待接单', bundle.rawFind('orders', { status: 'PENDING_ACCEPT' }).length === 1)
ok('1 张配送中', bundle.rawFind('orders', { status: 'DELIVERING' }).length === 1)
ok('温度读数 6 条', bundle.rawFind('temp_readings', {}).length === 6, bundle.rawFind('temp_readings', {}).length)
ok('演示告警 1 条（待处理）', bundle.rawFind('temp_alarms', { status: 'open' }).length === 1, bundle.rawFind('temp_alarms', {}).length)
ok('默认地址 1 条', bundle.rawFind('addresses', {}).length >= 1)
ok('角色还原为学生', r.data.role === 'user', r.data.role)

console.log('\n=== 二次打开不应重复播种 ===')
await runtime.localCall('catalog.categories', {})
ok('订单仍是 2 张', bundle.rawFind('orders', {}).length === 2)
ok('告警仍是 1 条', bundle.rawFind('temp_alarms', {}).length === 1)

console.log('\n=== 管理端能读到告警 ===')
bundle.sdk.getWXContext = () => ({ OPENID: 'web-test' })
const setRole = await runtime.localCall('demo.setRole', { role: 'admin' })
ok('切到 admin', setRole.code === 0, setRole)
const alarms = await runtime.localCall('admin.alarms', {})
ok('告警列表 1 条', alarms.code === 0 && alarms.data.list.length === 1, alarms.data)
const handle = await runtime.localCall('admin.handleAlarm', { alarmId: alarms.data.list[0]._id, action: 'confirm', note: '已处理' })
ok('处理告警', handle.code === 0, handle)

console.log('\n==================================================')
console.log('通过 ' + pass + ' 项，失败 ' + fails.length + ' 项')
if (fails.length) process.exit(1)
