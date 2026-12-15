/**
 * 单张截图（真机尺寸仿真），走 Chrome DevTools Protocol。
 *
 *   node tools/shot-once.mjs --url "https://rrr7900.github.io/xianda-campus-web/" --width 390 --height 844 --out shots/live-home.png
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
function arg(name, def) {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}

const URL_ = arg('url', 'http://localhost:5173/')
const W = Number(arg('width', 390))
const H = Number(arg('height', 844))
const DPR = Number(arg('dpr', 2))
const WAIT = Number(arg('wait', 4000))
const OUT = path.resolve(arg('out', 'shots/once.png'))
const PORT = 9444

const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find(p => fs.existsSync(p))
if (!EDGE) { console.error('没有找到 Edge / Chrome'); process.exit(1) }

function connect() {
  return new Promise(async (resolve, reject) => {
    for (let i = 0; i < 60; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
        const page = list.find(t => t.type === 'page')
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl)
          ws.addEventListener('open', () => {
            let id = 0
            const pending = new Map()
            ws.addEventListener('message', ev => {
              const msg = JSON.parse(ev.data)
              if (msg.id && pending.has(msg.id)) {
                const p = pending.get(msg.id)
                pending.delete(msg.id)
                msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result)
              }
            })
            resolve({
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
      await new Promise(r => setTimeout(r, 250))
    }
    reject(new Error('连不上调试端口'))
  })
}

const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(process.env.TEMP || '.', 'edge-shot-once-' + Date.now())}`,
  'about:blank'
], { stdio: 'ignore' })

try {
  const cdp = await connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: true })
  await cdp.send('Page.navigate', { url: URL_ })
  await new Promise(r => setTimeout(r, WAIT))
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, Buffer.from(data, 'base64'))
  console.log('saved:', OUT, `${W}x${H}@${DPR}`)
} finally {
  proc.kill()
}
