/**
 * 把 dist/ 发布到 GitHub Pages（gh-pages 分支，整分支替换成只有 3 个文件的站点）。
 *
 *   $env:GH_TOKEN="github_pat_xxx"; node tools/deploy-pages.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
const OWNER = process.env.GH_OWNER || 'Rrr7900'
const REPO = process.env.GH_REPO || 'xianda-campus-web'
const BRANCH = 'gh-pages'

if (!TOKEN) { console.error('缺少 GH_TOKEN'); process.exit(1) }
if (!fs.existsSync(path.join(DIST, 'app.js'))) {
  console.error('dist/ 还没有产物，先跑 node tools/build-pages.mjs')
  process.exit(1)
}

const API = `https://api.github.com/repos/${OWNER}/${REPO}`

async function gh(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dsh-deploy',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

// 当前分支头
let baseCommit = null
try {
  const ref = await gh('GET', `${API}/git/ref/heads/${BRANCH}`)
  baseCommit = ref.object.sha
} catch (e) {
  console.log('分支不存在，将新建')
}

// 逐个文件建 blob
const files = fs.readdirSync(DIST, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name)
const tree = []
for (const name of files) {
  const buf = fs.readFileSync(path.join(DIST, name))
  const blob = await gh('POST', `${API}/git/blobs`, { content: buf.toString('base64'), encoding: 'base64' })
  tree.push({ path: name, mode: '100644', type: 'blob', sha: blob.sha })
  console.log('  blob', name, (buf.length / 1024).toFixed(1) + 'KB')
}

// 新 tree 不传 base_tree → 整分支只保留这些文件
const treeRes = await gh('POST', `${API}/git/trees`, { tree })
const commit = await gh('POST', `${API}/git/commits`, {
  message: 'deploy: 打包版（1 JS + 1 CSS，整站 3 个请求）',
  tree: treeRes.sha,
  parents: baseCommit ? [baseCommit] : []
})

if (baseCommit) {
  await gh('PATCH', `${API}/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: true })
} else {
  await gh('POST', `${API}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit.sha })
}

console.log('\n已发布到 gh-pages @', commit.sha.slice(0, 7))
console.log('页面：https://' + OWNER.toLowerCase() + '.github.io/' + REPO + '/')
