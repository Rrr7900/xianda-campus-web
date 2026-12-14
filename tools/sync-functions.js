/**
 * 把小程序工程里的云函数同步到网页版（保持「同一份后端代码」）。
 *
 *   node tools/sync-functions.js
 *   node tools/sync-functions.js "D:\\其他\\鲜达校园小程序"
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DEFAULT_SRC = path.resolve(ROOT, '..', '鲜达校园小程序', 'cloudfunctions')
const SRC = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SRC
const DEST = path.join(ROOT, 'server', 'functions')

if (!fs.existsSync(SRC)) {
  console.error('找不到源目录：' + SRC)
  console.error('用法：node tools/sync-functions.js <小程序工程的 cloudfunctions 目录>')
  process.exit(1)
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'data') continue
    const s = path.join(src, e.name)
    const d = path.join(dest, e.name)
    if (e.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

for (const name of ['api', 'init']) {
  const s = path.join(SRC, name)
  if (!fs.existsSync(s)) { console.warn('跳过（不存在）: ' + name); continue }
  copyDir(s, path.join(DEST, name))
  console.log('已同步 ' + name + ' ← ' + s)
}

console.log('\n完成。注意：网页版在 server/functions/api/auth.js 里给 openid 加了 UID 兜底，')
console.log('如果你覆盖了它，请确认这一行仍然存在（Web 匿名登录没有 OPENID）。')
