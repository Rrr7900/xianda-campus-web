/**
 * 真机尺寸截图 + 前端运行时错误采集（走 Chrome DevTools Protocol）
 *
 *   node tools/shot.mjs                     # 默认拍一组
 *   node tools/shot.mjs ios               # 只拍 iPhone 尺寸
 *   node tools/shot.mjs android
 *
 * 依赖：本机 Edge/Chrome + Node 内置 WebSocket（Node 22+）
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SHOTS = path.join(ROOT, 'shots')
const BASE = process.env.BASE || 'http://localhost:5173'
const PORT = 9333

const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find(p => fs.existsSync(p))

if (!EDGE) { console.error('未找到 Edge/Chrome'); process.exit(1) }
fs.mkdirSync(SHOTS, { recursive: true })

const DEVICES = {
  ios: { width: 390, height: 844, dpr: 3, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' },
  android: { width: 412, height: 915, dpr: 2.6, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' },
  desktop: { width: 1280, height: 900, dpr: 1, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
}

/* ---------------------------------------------------------------- CDP 最小客户端 */

class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.events = []
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
      } else if (msg.method) {
        this.events.push(msg)
      }
    })
  }
  send(method, params) {
    const id = ++this.id
    this.ws.send(JSON.stringify({ id, method, params: params || {} }))
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)) }
      }, 20000)
    })
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find(t => t.type === 'page')
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((res, rej) => {
          ws.addEventListener('open', res, { once: true })
          ws.addEventListener('error', rej, { once: true })
        })
        return new CDP(ws)
      }
    } catch (e) {}
    await sleep(250)
  }
  throw new Error('连不上调试端口')
}

/* ---------------------------------------------------------------- 主流程 */

const which = process.argv[2] || 'all'
const deviceKeys = which === 'all' ? ['ios', 'android'] : [which]

/** 抓一张真实订单号，好把订单详情页（温度曲线）也拍下来 */
async function pickOrderNo() {
  try {
    await fetch(BASE + '/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demo-openid': 'web-demo-user' },
      body: JSON.stringify({ action: 'demo.setRole', data: { role: 'admin' } })
    })
    const r = await (await fetch(BASE + '/api', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demo-openid': 'web-demo-user' },
      body: JSON.stringify({ action: 'admin.orders', data: { pageSize: 20 } })
    })).json()
    const list = (r.data && r.data.list) || []
    const hit = list.find(o => o.status === 'DELIVERING') || list[0]
    return hit ? hit.orderNo : null
  } catch (e) { return null }
}

const PAGES = [
  { name: 'home', hash: '/home', role: 'user' },
  { name: 'category', hash: '/category', role: 'user' },
  { name: 'product', hash: '/product/p01', role: 'user' },
  { name: 'cart', hash: '/cart', role: 'user' },
  { name: 'order-confirm', hash: '/order-confirm', role: 'user' },
  { name: 'order-detail', hash: 'ORDER_HASH', role: 'user' },
  { name: 'mine', hash: '/mine', role: 'user' },
  { name: 'rental', hash: '/rental', role: 'user' },
  { name: 'rental-detail', hash: '/rental/detail/BOX_M?stationId=S1', role: 'user' },
  { name: 'rental-history', hash: '/rental/history', role: 'user' },
  { name: 'rider-hall', hash: '/rider', role: 'rider' },
  { name: 'rider-tasks', hash: '/rider/tasks', role: 'rider' },
  { name: 'rider-income', hash: '/rider/income', role: 'rider' },
  { name: 'admin-orders', hash: '/admin/orders', role: 'admin' },
  { name: 'admin-rentals', hash: '/admin/rentals', role: 'admin' },
  { name: 'admin-equipment', hash: '/admin/equipment', role: 'admin' },
  { name: 'admin-alarms', hash: '/admin/alarms', role: 'admin' },
  { name: 'admin-products', hash: '/admin/products', role: 'admin' }
]

/** 截图前把演示身份切到该页需要的角色（服务端持久，导航会重新加载身份） */
async function setRole(role) {
  await fetch(BASE + '/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-demo-openid': 'web-demo-user' },
    body: JSON.stringify({ action: 'demo.setRole', data: { role } })
  })
}

const errors = []

const proc = spawn(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(process.env.TEMP || '.', 'edge-cdp-' + Date.now())}`,
  'about:blank'
], { stdio: 'ignore' })

const orderNo = await pickOrderNo()
if (orderNo) {
  const p = PAGES.find(x => x.hash === 'ORDER_HASH')
  if (p) p.hash = '/order/' + orderNo
} else {
  const i = PAGES.findIndex(x => x.hash === 'ORDER_HASH')
  if (i >= 0) PAGES.splice(i, 1)
}

let cdp
try {
  cdp = await connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')

  for (const dev of deviceKeys) {
    const d = DEVICES[dev]
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: d.width, height: d.height, deviceScaleFactor: d.dpr, mobile: dev !== 'desktop'
    })
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: d.ua })

    for (const p of PAGES) {
      cdp.events.length = 0
      if (p.role) await setRole(p.role)
      // 带唯一 query 才能强制整页重载（只改 hash 不会重载，身份就不会刷新）
      const modeQuery = process.env.BACKEND ? '&backend=' + process.env.BACKEND : ''
      const url = BASE + '/?t=' + Date.now() + modeQuery + '#' + p.hash
      await cdp.send('Page.navigate', { url })
      await sleep(1600)   // 等 Vue 挂载 + 接口返回

      // 收集这一页的报错
      const thrown = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown')
      const consoleErr = cdp.events.filter(e =>
        e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'
      )
      const logErr = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')

      if (thrown.length || consoleErr.length || logErr.length) {
        errors.push({
          page: dev + '/' + p.name,
          thrown: thrown.map(t => t.params.exceptionDetails.exception && t.params.exceptionDetails.exception.description || t.params.exceptionDetails.text).slice(0, 3),
          console: consoleErr.map(c => (c.params.args || []).map(a => a.value || a.description).join(' ')).slice(0, 3),
          log: logErr.map(l => l.params.entry.text).slice(0, 3)
        })
      }

      await cdp.send('Runtime.evaluate', { expression: 'document.activeElement && document.activeElement.blur()' })
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
      const file = path.join(SHOTS, `${dev}-${p.name}.png`)
      fs.writeFileSync(file, Buffer.from(data, 'base64'))
      console.log(`  ${dev}/${p.name} → ${path.relative(ROOT, file)}`)
    }
  }
} finally {
  proc.kill()
}

if (errors.length) {
  console.log('\n前端报错：')
  errors.forEach(e => {
    console.log('  ✗ ' + e.page)
    ;[].concat(e.thrown, e.console, e.log).filter(Boolean).forEach(t => console.log('      ' + String(t).slice(0, 200)))
  })
  process.exitCode = 1
} else {
  console.log('\n没有前端报错')
}
