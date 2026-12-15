/**
 * 打包版的「wx-server-sdk」替身：云函数里的 require('wx-server-sdk') 会被 esbuild
 * 解析到 node_modules/wx-server-sdk，再指向这里（见 tools/build-pages.mjs）。
 */

import { createBrowserSdk } from './browser-sdk.js'
import { stableUid } from './uid.js'

let instance = null

function ensure() {
  if (!instance) {
    instance = createBrowserSdk({ getOpenid: () => stableUid(), storageKey: 'xd_backend_v1' })
  }
  return instance
}

export const DYNAMIC_CURRENT_ENV = 'web'

export function init() {}

export function database() {
  return ensure().sdk.database()
}

export function getWXContext() {
  return ensure().sdk.getWXContext()
}

export const openapi = { subscribeMessage: { send: async () => ({ errCode: 0 }) } }
export const cloudPay = { unifiedOrder: async () => ({ returnCode: 'SUCCESS', resultCode: 'SUCCESS', payment: {} }) }

export function getRaw() {
  return ensure()
}
