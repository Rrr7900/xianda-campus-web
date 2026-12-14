/**
 * 鲜达校园 · 网页版服务器
 *   1) 托管 index.html / src / vendor / assets
 *   2) POST /api  → 直接跑 server/functions/api 那份云函数
 *
 *   node server/index.js            # 默认 http://0.0.0.0:5173
 *   PORT=8080 node server/index.js  # 指定端口
 *   DEMO=0 node server/index.js     # 关闭 demo.setRole（生产用）
 */

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

import { callApi, ensureSeed, DEFAULT_OPENID, DEMO } from './runtime.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.PORT || 5173)
const HOST = process.env.HOST || '0.0.0.0'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
}

function send(res, code, body, headers) {
  res.writeHead(code, Object.assign({ 'cache-control': 'no-store' }, headers || {}))
  res.end(body)
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname.split('?')[0])
  if (rel === '/' || rel === '') rel = '/index.html'

  // 防目录穿越
  const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''))
  if (!file.startsWith(ROOT)) return send(res, 403, 'forbidden')

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      // SPA 兜底：非资源请求一律回 index.html
      if (!path.extname(rel)) return sendFile(res, path.join(ROOT, 'index.html'))
      return send(res, 404, 'not found')
    }
    sendFile(res, file, st)
  })
}

function sendFile(res, file, st) {
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'not found')
    const ext = path.extname(file).toLowerCase()
    send(res, 200, buf, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': buf.length
    })
  })
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    let size = 0
    req.on('data', chunk => {
      size += chunk.length
      if (size > 2 * 1024 * 1024) { reject(new Error('payload too large')); req.destroy(); return }
      raw += chunk
    })
    req.on('end', () => resolve(raw))
    req.on('error', reject)
  })
}

async function handleApi(req, res) {
  let payload
  try {
    const raw = await readBody(req)
    payload = raw ? JSON.parse(raw) : {}
  } catch (e) {
    return send(res, 400, JSON.stringify({ code: 400, msg: '请求体不是合法 JSON', data: null }), { 'content-type': MIME['.json'] })
  }

  const action = payload.action
  if (!action) {
    return send(res, 400, JSON.stringify({ code: 400, msg: '缺少 action', data: null }), { 'content-type': MIME['.json'] })
  }

  // 与云开发 HTTP 访问服务一致：x-openid 就是调用方身份；
  // x-demo-openid 是本地演示用的固定身份，优先于 x-openid。
  const openid = req.headers['x-demo-openid'] || req.headers['x-openid'] || DEFAULT_OPENID
  const result = await callApi(action, payload.data, openid)

  send(res, 200, JSON.stringify(result), { 'content-type': MIME['.json'] })
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    return send(res, 204, '', {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,x-demo-openid',
      'access-control-allow-methods': 'POST,GET,OPTIONS'
    })
  }

  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'))

  if (url.pathname === '/api') {
    if (req.method !== 'POST') return send(res, 405, 'method not allowed')
    return handleApi(req, res)
  }

  if (url.pathname === '/health') {
    return send(res, 200, JSON.stringify({ ok: true, demo: DEMO }), { 'content-type': MIME['.json'] })
  }

  return serveStatic(req, res, url.pathname)
})

function lanIps() {
  const out = []
  const nets = os.networkInterfaces()
  Object.keys(nets).forEach(name => {
    const list = nets[name] || []
    // 跳过虚拟网卡（WSL / Docker / VM）与未连接的适配器
    if (/vEthernet|Loopback|WSL|Docker|VMware|VirtualBox|Hyper-V|Tailscale|ZeroTier/i.test(name)) return
    list.forEach(n => {
      if (n.family !== 'IPv4' || n.internal) return
      // 169.254 是没拿到 DHCP 的自分配地址
      if (String(n.address).startsWith('169.254.')) return
      out.push({ name, address: n.address })
    })
  })
  return out
}

function reachableIps() {
  // 只保留「当前有默认路由」的网卡：真正能收到手机请求的那个地址
  const gateways = new Set()
  try {
    for (const line of require('node:child_process').execSync('route print 0.0.0.0', { encoding: 'utf8' }).split('\n')) {
      const m = line.match(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\S+)\s+(\S+)/)
      if (m) gateways.add(m[2])
    }
  } catch (e) {}
  const all = lanIps()
  const active = all.filter(x => gateways.has(x.address))
  return active.length ? active : all
}

ensureSeed().then(() => {
  server.listen(PORT, HOST, () => {
    console.log('')
    console.log('  鲜达校园 · 网页版已启动')
    console.log('  本机:    http://localhost:' + PORT)
    const ips = reachableIps()
    if (ips.length) {
      ips.forEach(x => console.log('  手机:    http://' + x.address + ':' + PORT + '   （' + x.name + '；手机需与电脑同一局域网）'))
    } else {
      console.log('  手机:    当前没有可用的局域网地址')
    }
    console.log('  手机打不开时：用手机热点让电脑连上，或按 README 第七节部署到公网')
    console.log('  API:     POST /api  { action, data }')
    console.log('  演示身份: 我的 → 切换身份（' + (DEMO ? '已开启' : '已关闭') + '）')
    console.log('')
  })
}).catch(e => {
  console.error('启动失败:', e)
  process.exit(1)
})
