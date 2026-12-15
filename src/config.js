/**
 * 部署配置。
 *
 * API_BASE —— 后端地址（结尾不要带斜杠）：
 *   · 本地跑（node server/index.js）：留空，走同源的 /api
 *   · 微信云开发（HTTP 访问服务）：通常也不用填，页面放在云开发静态托管
 *     （xxx.tcloudbaseapp.com）时会自动识别成 https://xxx.service.tcloudbase.com
 *   · 用了自定义域名 / CDN 导致自动识别不生效：把下面 OVERRIDE 填成
 *     'https://<环境ID>.service.tcloudbase.com'
 */
const OVERRIDE = ''

function detectCloudBase() {
  try {
    const host = location.hostname
    const m = host.match(/^([a-z0-9-]+)\.tcloudbaseapp\.com$/i)
    if (m) return 'https://' + m[1] + '.service.tcloudbase.com'
  } catch (e) {}
  return ''
}

export const API_BASE = OVERRIDE || detectCloudBase()
export const IS_CLOUD = API_BASE !== ''

/**
 * 纯静态托管（GitHub Pages）没有 Node 服务，此时把云函数源码装进浏览器跑。
 * 也可以手动指定：?backend=browser（强制浏览器内后端）/ ?backend=http（强制走 /api）。
 */
function detectBrowserBackend() {
  try {
    const q = new URLSearchParams(location.search)
    // 打包版页面（GitHub Pages）会在 index.html 里设这个标记，保证总走浏览器内后端
    if (typeof window !== 'undefined' && window.__FORCE_BROWSER_BACKEND__) return true
    if (q.get('backend') === 'browser') return true
    if (q.get('backend') === 'http') return false
    if (/\.github\.io$/i.test(location.hostname)) return true
    if (location.protocol === 'file:') return true
    return false
  } catch (e) {
    return false
  }
}

export const IN_BROWSER_BACKEND = !IS_CLOUD && detectBrowserBackend()
