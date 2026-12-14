/**
 * 浏览器端装载器：把 server/functions 下的 CJS 云函数源码 fetch 下来，
 * 用一个 ~40 行的 require 模拟执行——这样「同一份后端代码」在纯静态托管上也能跑。
 *
 * 局限：只能用于演示/验收；数据存在浏览器 localStorage 里，换设备不互通。
 */

import { createBrowserSdk } from './browser-sdk.js'
import { BACKEND_FILES } from './manifest.js'

const BASE = new URL('../../server/functions/', import.meta.url)

function resolveSpec(spec, fromPath) {
  const dir = fromPath.split('/').slice(0, -1).join('/')
  const parts = (dir ? dir.split('/') : []).concat(spec.split('/'))
  const out = []
  for (const p of parts) {
    if (p === '.' || p === '') continue
    if (p === '..') out.pop()
    else out.push(p)
  }
  let key = out.join('/')
  if (!/\.js$/.test(key)) key += '.js'
  return key
}

/**
 * @param {object} opts
 * @param {string} opts.openid      浏览器侧稳定身份（对应云函数里的 OPENID）
 * @param {string} [opts.storageKey]
 */
export async function bootBackend(opts) {
  const o = opts || {}
  let currentOpenid = o.openid || 'web-anon'

  const bundle = createBrowserSdk({
    getOpenid: () => currentOpenid,
    storageKey: o.storageKey || 'xd_backend_v1'
  })
  const { sdk, rawFind, rawInsert, rawUpdate, resetAll, stats, flush } = bundle

  // 先把所有源码拉下来（26 个模块，约 90KB），之后 require 就能同步解析
  const sources = {}
  const base = BASE.href
  await Promise.all(BACKEND_FILES.map(async p => {
    const res = await fetch(base + p, { cache: 'no-cache' })
    if (!res.ok) throw new Error('后端模块加载失败：' + p + '（' + res.status + '）')
    sources[p] = await res.text()
  }))

  const cache = {}
  const missing = []

  function loadFile(file) {
    if (cache[file]) return cache[file].exports
    const module = { exports: {} }
    cache[file] = module
    const dir = file.split('/').slice(0, -1).join('/')
    try {
      const fn = new Function(
        'exports', 'require', 'module', '__filename', '__dirname',
        sources[file] + '\n//# sourceURL=backend/' + file
      )
      fn(module.exports, makeRequire(file), module, file, dir)
    } catch (e) {
      delete cache[file]
      throw new Error('后端模块执行失败：' + file + ' — ' + e.message)
    }
    return module.exports
  }

  function makeRequire(fromPath) {
    return function req(spec) {
      if (spec === 'wx-server-sdk') return sdk
      const file = resolveSpec(spec, fromPath)
      if (!sources[file]) {
        missing.push(spec + ' @ ' + fromPath)
        throw new Error('后端模块不存在：' + spec + '（from ' + fromPath + '）')
      }
      return loadFile(file)
    }
  }

  const apiMain = loadFile('api/index.js').main
  const initMain = loadFile('init/index.js').main

  return {
    apiMain,
    initMain,
    setOpenid(v) { currentOpenid = v },
    getOpenid() { return currentOpenid },
    rawFind,
    rawInsert,
    rawUpdate,
    resetAll,
    stats,
    flush,
    missing
  }
}
