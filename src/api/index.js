import { httpCall } from './http.js'
import { IN_BROWSER_BACKEND } from '../config.js'
import { toast, showLoading } from '../ui.js'

/** 与小程序端保持一致的错误码文案 */
export const ERR_MSG = {
  401: '请先登录',
  403: '当前账号没有这个权限',
  404: '数据不存在或已删除',
  1001: '库存不足了',
  1002: '一单最多 2 个温区，请拆单',
  1003: '当前状态不允许这个操作',
  1004: '请勿重复提交',
  1005: '温度越界，已拦截',
  1006: '超出配送范围',
  1007: '这台设备已被租走',
  1008: '押金未结清，暂不能继续租',
  1009: '归还码已失效，请重新生成'
}

let uid = 0
function uuid() {
  uid += 1
  return Date.now().toString(36) + '-' + uid + '-' + Math.random().toString(36).slice(2, 8)
}

/**
 * 全站唯一后端出口。页面里不直接 fetch。
 * 后端返回 {code,data,msg}；这里统一转成 data 或抛错。
 */
let localBackend = null

/** 按部署形态选择后端：GitHub Pages → 浏览器内云函数；其他 → /api */
async function invoke(action, payload) {
  if (!IN_BROWSER_BACKEND) return httpCall(action, payload)
  if (!localBackend) localBackend = await import('../backend/index.js')
  return localBackend.localCall(action, payload)
}

export async function call(action, data, opts) {
  const o = opts || {}
  const payload = Object.assign({}, data)
  if (o.idem && !payload.idemKey) payload.idemKey = uuid()

  if (o.loading) showLoading(true)
  try {
    const r = await invoke(action, payload)
    if (!r || typeof r.code !== 'number') {
      const err = new Error('返回格式异常')
      err.code = -1
      throw err
    }
    if (r.code === 0) return r.data

    const err = new Error(r.msg || ERR_MSG[r.code] || '服务开小差了')
    err.code = r.code
    err.data = r.data
    if (!o.silent) toast(err.message)
    throw err
  } catch (e) {
    if (!e.code) {
      e.code = -1
      if (!o.silent) toast(e.message || '网络异常，请重试')
    }
    throw e
  } finally {
    if (o.loading) showLoading(false)
  }
}

export function yuan(fen) { return (Number(fen || 0) / 100).toFixed(2) }
