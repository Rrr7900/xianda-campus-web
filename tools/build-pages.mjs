/**
 * 打包 GitHub Pages 用的静态站点：
 *   前端全部模块 + Vue + 云函数源码 + 浏览器内后端  →  dist/app.js（1 个文件）
 *   8 个 CSS → dist/app.css（1 个文件）
 *   dist/index.html（3 个请求就能打开整个应用）
 *
 *   node tools/build-pages.mjs
 *
 * 依赖 D:\dsh工作区\bin\esbuild.exe（从 npm registry 下载的单文件版，不走 npm install）
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const ESBUILD = process.env.ESBUILD || 'D:\\dsh工作区\\bin\\esbuild.exe'

if (!fs.existsSync(ESBUILD)) {
  console.error('找不到 esbuild：' + ESBUILD)
  console.error('从 https://registry.npmjs.org/@esbuild/win32-x64/latest 下载 tarball，解压出 esbuild.exe 放到该路径')
  process.exit(1)
}

fs.rmSync(DIST, { recursive: true, force: true })
fs.mkdirSync(DIST, { recursive: true })

const shared = ['--bundle', '--minify', '--charset=utf8', '--log-level=warning', '--target=es2019']

console.log('打包 JS（前端 + Vue + 云函数源码）…')
execFileSync(ESBUILD, [
  'src/main.js',
  ...shared,
  '--format=esm',
  '--outfile=' + path.join(DIST, 'app.js'),
  "--define:process.env.NODE_ENV='production'"
], { cwd: ROOT, stdio: 'inherit' })

console.log('打包 CSS…')
execFileSync(ESBUILD, [
  'src/styles/all.css',
  ...shared,
  '--outfile=' + path.join(DIST, 'app.css')
], { cwd: ROOT, stdio: 'inherit' })

// 由现有 index.html 生成：去掉 8 个 stylesheet 和 importmap，改成 1 css + 1 js
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
html = html.replace(/\s*<link rel="stylesheet"[^>]*>/g, '')
html = html.replace(/\s*<script type="importmap">[\s\S]*?<\/script>/g, '')
html = html.replace(
  '<link rel="icon"',
  '<link rel="stylesheet" href="./app.css" />\n  <link rel="icon"'
)
html = html.replace(
  /<script type="module" src="\.\/src\/main\.js"><\/script>/,
  '<!-- 打包版：强制走浏览器内后端（纯静态托管，没有 Node 服务） -->\n  <script>window.__FORCE_BROWSER_BACKEND__ = true</script>\n  <script type="module" src="./app.js"></script>'
)
fs.writeFileSync(path.join(DIST, 'index.html'), html, 'utf8')

// Pages 不需要 Jekyll
fs.writeFileSync(path.join(DIST, '.nojekyll'), '')

const list = fs.readdirSync(DIST).map(f => {
  const st = fs.statSync(path.join(DIST, f))
  return `${f.padEnd(14)} ${(st.size / 1024).toFixed(1)} KB`
})
console.log('\n产出：\n  ' + list.join('\n  '))
console.log('\n整站只需 3 个请求（index.html + app.css + app.js）')
