import { reactive } from 'vue'
import { call } from './api/index.js'

const KEY = 'xd_session'

/** 全局会话：身份、角色、购物车角标 */
export const store = reactive({
  openid: '',
  role: 'user',
  profile: null,
  cartCount: 0,
  booted: false,
  error: ''
})

export function readSession() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch (e) { return null }
}

export function writeSession() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      openid: store.openid, role: store.role, profile: store.profile
    }))
  } catch (e) {}
}

export function isRider() { return store.role === 'rider' || store.role === 'admin' }
export function isAdmin() { return store.role === 'admin' }

/** 启动：拿身份 + 购物车角标（失败不阻塞浏览） */
export async function bootstrap() {
  try {
    const d = await call('user.login', {}, { silent: true })
    store.openid = d.openid
    store.role = d.role || 'user'
    store.profile = d.profile || null
    store.booted = true
    store.error = ''
    writeSession()
    refreshCartBadge()
    return d
  } catch (e) {
    store.booted = true
    store.error = e.message || '连接失败'
    return null
  }
}

export async function refreshSession() {
  store.booted = false
  return bootstrap()
}

export async function refreshCartBadge() {
  try {
    const c = await call('cart.get', {}, { silent: true })
    store.cartCount = (c.summary && c.summary.count) || 0
  } catch (e) {}
}
