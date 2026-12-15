import { reactive } from 'vue'
import { toast } from './ui.js'

/**
 * 极简 hash 路由：静态托管无需 rewrite，任何 CDN 都能放。
 * 页面用动态 import 懒加载，首屏只拉当前页。
 */
const ROUTES = [
  // ---- 用户端 5 个 Tab ----
  { path: '/home', page: () => import('./pages/home.js'), tab: 'home', title: '鲜达校园' },
  { path: '/category', page: () => import('./pages/category.js'), tab: 'category', title: '分类' },
  { path: '/cart', page: () => import('./pages/cart.js'), tab: 'cart', title: '购物车' },
  { path: '/orders', page: () => import('./pages/orders.js'), tab: 'orders', title: '我的订单' },
  { path: '/mine', page: () => import('./pages/mine.js'), tab: 'mine', title: '我的' },

  // ---- 用户端二级页 ----
  { path: '/product/:id', page: () => import('./pages/product.js'), title: '商品详情' },
  { path: '/order-confirm', page: () => import('./pages/order-confirm.js'), title: '确认订单' },
  { path: '/pay-result/:orderNo', page: () => import('./pages/pay-result.js'), title: '支付结果' },
  { path: '/order/:orderNo', page: () => import('./pages/order-detail.js'), title: '订单详情' },
  { path: '/address', page: () => import('./pages/address.js'), title: '收货地址' },
  { path: '/address-edit/:id?', page: () => import('./pages/address-edit.js'), title: '编辑地址' },
  { path: '/search', page: () => import('./pages/search.js'), title: '搜索' },

  // ---- 设备租赁 5 页 ----
  { path: '/rental', page: () => import('./pages/rental-home.js'), title: '租保温箱' },
  { path: '/rental/detail/:type', page: () => import('./pages/rental-detail.js'), title: '设备详情' },
  { path: '/rental/confirm', page: () => import('./pages/rental-confirm.js'), title: '确认租赁' },
  { path: '/rental/history', page: () => import('./pages/rental-list.js'), title: '我的租借' },
  { path: '/rental/record/:rentalNo', page: () => import('./pages/rental-record.js'), title: '租赁详情' },

  // ---- 骑手端 5 页 ----
  { path: '/rider', page: () => import('./pages/rider-hall.js'), seg: 'rider', needRole: 'rider', title: '接单大厅' },
  { path: '/rider/tasks', page: () => import('./pages/rider-tasks.js'), seg: 'rider', needRole: 'rider', title: '我的任务' },
  { path: '/rider/task/:taskNo', page: () => import('./pages/rider-task.js'), seg: 'rider', needRole: 'rider', title: '任务详情' },
  { path: '/rider/report/:taskNo', page: () => import('./pages/rider-report.js'), seg: 'rider', needRole: 'rider', title: '温度上报' },
  { path: '/rider/income', page: () => import('./pages/rider-income.js'), seg: 'rider', needRole: 'rider', title: '我的收益' },

  // ---- 管理端 5 页（宽屏） ----
  { path: '/admin/products', page: () => import('./pages/admin-products.js'), seg: 'admin', needRole: 'admin', wide: true, title: '商品管理' },
  { path: '/admin/orders', page: () => import('./pages/admin-orders.js'), seg: 'admin', needRole: 'admin', wide: true, title: '订单管理' },
  { path: '/admin/alarms', page: () => import('./pages/admin-alarms.js'), seg: 'admin', needRole: 'admin', wide: true, title: '告警中心' },
  { path: '/admin/rentals', page: () => import('./pages/admin-rentals.js'), seg: 'admin', needRole: 'admin', wide: true, title: '租赁管理' },
  { path: '/admin/equipment', page: () => import('./pages/admin-equipment.js'), seg: 'admin', needRole: 'admin', wide: true, title: '设备台账' }
]

export const route = reactive({
  path: '/home', params: {}, query: {}, fullPath: '/home', meta: {}
})

export const view = reactive({ component: null, loading: true })

const compiled = ROUTES.map(r => ({
  ...r,
  segs: r.path.split('/').filter(Boolean).map(s => (s.startsWith(':') ? { param: s.slice(1).replace('?', ''), optional: s.endsWith('?') } : { lit: s }))
}))

function match(path) {
  const parts = path.split('/').filter(Boolean)
  for (const r of compiled) {
    const need = r.segs.filter(s => !s.optional).length
    if (parts.length < need || parts.length > r.segs.length) continue
    const params = {}
    let ok = true
    for (let i = 0; i < r.segs.length; i++) {
      const seg = r.segs[i]
      const p = parts[i]
      if (seg.lit !== undefined) {
        if (seg.lit !== p) { ok = false; break }
      } else if (p !== undefined) {
        params[seg.param] = decodeURIComponent(p)
      }
    }
    if (ok) return { r, params }
  }
  return null
}

let token = 0

async function sync() {
  const raw = location.hash.replace(/^#/, '') || '/home'
  const [pathPart, queryPart] = raw.split('?')
  const path = pathPart || '/home'
  const query = {}
  if (queryPart) new URLSearchParams(queryPart).forEach((v, k) => { query[k] = v })

  const hit = match(path)
  if (!hit) {
    navigate('/home', { replace: true })
    return
  }

  route.path = path
  route.params = hit.params
  route.query = query
  route.fullPath = raw
  route.meta = hit.r
  document.title = (hit.r.title ? hit.r.title + ' · ' : '') + '鲜达校园'

  const my = ++token
  view.loading = true
  // 先卸载旧页面再加载新页面：否则旧页面会带着新路由的参数重建，
  // 用空参数请求一次接口，冒出一个「商品不存在 / 订单不存在」的假 toast。
  view.component = null
  try {
    const mod = await hit.r.page()
    if (my !== token) return
    view.component = mod.default || mod
  } catch (e) {
    if (my === token) {
      view.component = null
      toast('页面加载失败，请下拉刷新')
      console.error(e)
    }
  } finally {
    if (my === token) view.loading = false
  }
  window.scrollTo(0, 0)
}

export function navigate(to, opts) {
  const target = '#' + (to.startsWith('/') ? to : '/' + to)
  if (opts && opts.replace) location.replace(target)
  else location.hash = target
}

export function back(fallback) {
  if (history.length > 1) history.back()
  else navigate(fallback || '/home', { replace: true })
}

export function initRouter() {
  window.addEventListener('hashchange', sync)
  if (!location.hash) location.replace('#/home')
  sync()
}

export function currentPath() { return route.path }
