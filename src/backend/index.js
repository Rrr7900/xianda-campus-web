/**
 * 纯静态托管（GitHub Pages）下的后端：
 *   把云函数源码装进浏览器跑，数据存 localStorage。
 *   第一次打开会自动播种（含两张演示单），之后刷新数据还在。
 *
 * 只用于演示/验收：数据在本机浏览器里，换手机/换浏览器就是另一份。
 */

import { bootBackend } from './loader.js'

const UID_KEY = 'xd_web_uid'

let bootPromise = null
let backend = null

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

async function api(action, data) {
  return backend.apiMain({ action, data: data || {} })
}

/** 首次打开：播种子 + 造两张演示单（一张待接单、一张配送中带温度曲线） */
async function ensureSeed() {
  if (backend.rawFind('products', {}).length > 0) return

  await backend.initMain({ action: 'seed' })
  console.log('[seed] 种子已写入', backend.stats())

  try {
    const setRole = role => api('demo.setRole', { role })

    await setRole('user')
    await api('user.login', {})

    const addr = await api('addr.save', {
      buildingId: '北区5栋', room: '302', contact: '张三', phone: '13800000000',
      tag: '宿舍', isDefault: true, nodeId: 5
    })
    const addressId = addr.data && addr.data._id

    await api('cart.add', { productId: 'p04', qty: 1 })
    await api('cart.add', { productId: 'p03', qty: 2 })
    const o1 = await api('order.create', {
      addressId, expectSlot: '16:30-17:00', remark: '放门口', idemKey: 'web-demo-order-1'
    })
    if (o1.code === 0) await api('pay.create', { orderNo: o1.data.orderNo })

    await api('cart.add', { productId: 'p07', qty: 1 })
    const o2 = await api('order.create', {
      addressId, expectSlot: '11:30-12:00', idemKey: 'web-demo-order-2'
    })

    if (o2.code === 0) {
      const pay2 = await api('pay.create', { orderNo: o2.data.orderNo })
      const taskNo = pay2.data && pay2.data.taskNo

      if (taskNo) {
        await setRole('rider')
        await api('delivery.accept', { taskNo, idemKey: 'web-demo-accept' })
        await api('delivery.startPicking', { taskNo })
        await api('delivery.bindBox', { taskNo, boxNo: 'B005' })
        await api('delivery.outbound', { taskNo })
        await api('delivery.pickup', { taskNo, scanCode: taskNo, idemKey: 'web-demo-pickup' })

        const base = Date.now() - 6 * 60000
        ;[-195, -192, -188, -190, -189, -193].forEach((t, i) => {
          backend.rawInsert('temp_readings', {
            sensorNo: 'S005', boxNo: 'B005', orderNo: o2.data.orderNo, taskNo,
            tempClass: 'FROZEN', temp: t, at: base + i * 60000,
            source: 'ble', seq: i, offline: false
          })
        })
      }
    }

    await setRole('user')
    backend.flush()
    console.log('[seed] 演示订单已生成')
  } catch (e) {
    console.warn('[seed] 演示订单生成失败（不影响使用）:', e && e.message)
  }
}

function doBoot() {
  if (bootPromise) return bootPromise
  bootPromise = (async () => {
    backend = await bootBackend({ openid: stableUid() })
    await ensureSeed()
    return backend
  })()
  return bootPromise
}

/** 与 httpCall 同形：返回 { code, data, msg } */
export async function localCall(action, data) {
  await doBoot()
  const r = await backend.apiMain({ action, data: data || {} })
  return r && typeof r.code === 'number' ? r : { code: 500, msg: '返回格式异常', data: null }
}

/** 清空本机数据，下次打开重新播种（调试/演示用） */
export async function resetBackend() {
  await doBoot()
  backend.resetAll()
  bootPromise = null
  backend = null
  try { localStorage.removeItem('xd_backend_v1') } catch (e) {}
  await doBoot()
}

export { stableUid }
