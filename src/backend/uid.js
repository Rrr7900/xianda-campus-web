/** 浏览器侧的稳定身份（localStorage 里的一串随机 id） */
const UID_KEY = 'xd_web_uid'

export function stableUid() {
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
