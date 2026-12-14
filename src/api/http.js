import { API_BASE, IS_CLOUD } from '../config.js'

const OPENID_KEY = 'xd_demo_openid'
const UID_KEY = 'xd_web_uid'

export function demoOpenid() {
  try { return localStorage.getItem(OPENID_KEY) || '' } catch (e) { return '' }
}

export function setDemoOpenid(id) {
  try {
    if (id) localStorage.setItem(OPENID_KEY, id)
    else localStorage.removeItem(OPENID_KEY)
  } catch (e) {}
}

/**
 * Web 端的稳定身份。
 * 云开发 HTTP 访问服务拿不到微信 OPENID，只能在浏览器侧生成一个稳定 id 带给云函数。
 * 仅用于演示/验收：它不校验改不了身份，正式上线请换微信登录或自定义登录。
 */
function stableUid() {
  try {
    let v = localStorage.getItem(UID_KEY)
    if (!v) {
      v = 'web-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
      localStorage.setItem(UID_KEY, v)
    }
    return v
  } catch (e) {
    return 'web-anon'
  }
}

export async function httpCall(action, data) {
  const headers = { 'content-type': 'application/json' }

  if (IS_CLOUD) headers['x-openid'] = stableUid()
  else {
    const id = demoOpenid()
    if (id) headers['x-demo-openid'] = id
  }

  let res
  try {
    res = await fetch(API_BASE + '/api', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, data: data || {} })
    })
  } catch (e) {
    const err = new Error('网络不可用，请检查连接')
    err.code = -1
    throw err
  }
  if (!res.ok) {
    const err = new Error('服务异常 ' + res.status)
    err.code = -1
    throw err
  }
  return res.json()
}
