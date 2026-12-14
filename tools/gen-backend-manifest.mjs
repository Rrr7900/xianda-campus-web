/**
 * 生成浏览器端需要的模块清单：扫描 server/functions 下的云函数源码，
 * 输出到 src/backend/manifest.js，供静态托管（GitHub Pages）时逐个 fetch。
 *
 *   node tools/gen-backend-manifest.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const FN = path.join(ROOT, 'server', 'functions')

function walk(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'data') continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, base, out)
    else if (e.name.endsWith('.js')) out.push(path.relative(base, full).replace(/\\/g, '/'))
  }
}

const files = []
for (const mod of ['api', 'init']) {
  const dir = path.join(FN, mod)
  if (fs.existsSync(dir)) walk(dir, FN, files)
}
files.sort()

const target = path.join(ROOT, 'src', 'backend', 'manifest.js')
const content = `// 由 tools/gen-backend-manifest.mjs 生成，不要手改。\n`
  + `// 这些是浏览器端要加载的云函数源码（相对 server/functions/）。\n`
  + `export const BACKEND_FILES = [\n`
  + files.map(f => `  '${f}'`).join(',\n')
  + `\n]\n`

fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, content, 'utf8')
console.log(`清单已生成：${files.length} 个模块 → ${path.relative(ROOT, target)}`)
