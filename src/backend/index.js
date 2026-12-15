/**
 * 浏览器内后端（打包版）。
 * 云函数源码通过 esbuild 直接打进这个模块（require('wx-server-sdk') 解析到 sdk-global），
 * 所以线上只需要一个 app.js 就能跑完整后端。
 *
 * 只用于演示/验收：数据存在本机浏览器 localStorage 里，换设备不互通。
 */

import apiPkg from '../../server/functions/api/index.js'
import initPkg from '../../server/functions/init/index.js'
import { getRaw } from './sdk-global.js'
import { stableUid } from './uid.js'
import { createRuntime } from './runtime-core.js'

const raw = getRaw()

const runtime = createRuntime({
  apiMain: apiPkg.main,
  initMain: initPkg.main,
  rawFind: raw.rawFind,
  rawInsert: raw.rawInsert,
  flush: raw.flush
})

export const localCall = runtime.localCall

/** 清空本机数据（调试/演示用）：下次刷新重新播种 */
export function resetBackend() {
  try { localStorage.removeItem('xd_backend_v1') } catch (e) {}
  location.reload()
}

export { stableUid }
