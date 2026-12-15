/**
 * 探针：还原「加购两件商品」时 03-cart-split 截图里的「商品不存在」toast 从哪来。
 *   node tools/probe-cart-toast.mjs
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.BASE || 'http://localhost:5175/'
const PORT = 9466
const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p))

const sleep = ms => new Promise(r => setTimeout(r, ms))

const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(process.env.TEMP || '.', 'edge-probe-' + Date.now())}`,
  'about:blank'
], { stdio: 'ignore' })

let cdp
function connect() {
  return new Promise(async (resolve, reject) => {
    for (let i = 0; i < 80; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
        const page = list.find(t => t.type === 'page')
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl)
          ws.addEventListener('open', () => {
            let id = 0
            const pending = new Map()
            const events = []
            ws.addEventListener('message', ev => {
              const msg = JSON.parse(ev.data)
              if (msg.id && pending.has(msg.id)) {
                const p = pending.get(msg.id)
                pending.delete(msg.id)
                msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result)
              } else if (msg.method) {
                events.push(msg)
              }
            })
            resolve({
              events,
              send(method, params) {
                const n = ++id
                ws.send(JSON.stringify({ id: n, method, params: params || {} }))
                return new Promise((res, rej) => {
                  pending.set(n, { resolve: res, reject: rej })
                  setTimeout(() => { if (pending.has(n)) { pending.delete(n); rej(new Error('timeout ' + method)) } }, 60000)
                })
              }
            })
          })
          return
        }
      } catch (e) {}
      await sleep(250)
    }
    reject(new Error('连不上'))
  })
}

try {
  cdp = await connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })

  const ev = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    return r.result.value
  }
  const toastText = () => ev(`(function(){ var el = document.querySelector('.toast'); return el ? el.textContent : '' })()`)
  const goto = async (p) => { await ev(`location.hash = '#' + ${JSON.stringify(p)}`); await sleep(900) }
  const printConsole = () => {
    const lines = cdp.events.filter(e =>
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
      (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    lines.forEach(l => {
      if (l.method === 'Runtime.exceptionThrown') console.log('   !! exception:', (l.params.exceptionDetails.exception && l.params.exceptionDetails.exception.description || l.params.exceptionDetails.text).toString().slice(0, 200))
      else if (l.method === 'Runtime.consoleAPICalled') console.log('   !! console.error:', (l.params.args || []).map(a => a.value || a.description).join(' ').slice(0, 200))
      else console.log('   !! log:', l.params.entry.text.slice(0, 200))
    })
    cdp.events.length = 0
  }

  await cdp.send('Page.navigate', { url: BASE })
  await sleep(2500)
  console.log('home toast:', JSON.stringify(await toastText()))

  await goto('/product/p08')
  console.log('p08 进入后 toast:', JSON.stringify(await toastText()))
  await ev(`(function(){ var b = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function(x){ return (x.textContent||'').trim() === '加入购物车' })[0]; if (b) b.click(); })()`)
  await sleep(600)
  console.log('p08 加购后 toast:', JSON.stringify(await toastText()))
  printConsole()

  await goto('/product/p03')
  console.log('p03 进入后 toast:', JSON.stringify(await toastText()))
  await sleep(600)
  console.log('p03 进入+0.6s toast:', JSON.stringify(await toastText()))
  await ev(`(function(){ var b = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function(x){ return (x.textContent||'').trim() === '加入购物车' })[0]; if (b) b.click(); })()`)
  await sleep(600)
  console.log('p03 加购后 toast:', JSON.stringify(await toastText()))
  printConsole()

  await goto('/cart')
  await sleep(600)
  console.log('cart toast:', JSON.stringify(await toastText()))
  printConsole()
} catch (e) {
  console.error('失败:', e.message)
} finally {
  setTimeout(() => { proc.kill(); process.exit() }, 600)
}
