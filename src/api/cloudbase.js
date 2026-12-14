/**
 * 云开发适配（可选路线）：把同一份 api 云函数挂到 CloudBase Web SDK 上。
 * 用法：在 index.html 里额外引入 @cloudbase/js-sdk，然后 api/index.js 改成 import 本文件。
 * 前置：云开发控制台开通「Web 应用」、配置安全域名、开启匿名登录。
 */
let app = null

export function initCloudbase(envId) {
  if (app) return app
  // 全局挂载的 cloudbase（由 index.html 的 <script> 引入）
  app = window.cloudbase.init({ env: envId })
  return app
}

export async function cloudbaseCall(action, data) {
  if (!app) throw new Error('未初始化 CloudBase')
  const auth = app.auth({ persistence: 'local' })
  const state = auth.getLoginState()
  if (!state) await auth.signInAnonymously()

  const r = await app.callFunction({ name: 'api', data: { action, data: data || {} } })
  return r.result
}
