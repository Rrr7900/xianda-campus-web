/**
 * 运行时：让云函数源码在这里跑起来。
 * 关键点：只替换 wx-server-sdk，云函数与 domain 代码一行不改。
 */

import path from 'node:path'
import Module from 'node:module'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import { sdk, runAs, attachPersistence, rawFind, rawUpdate, rawInsert, stats, resetAll } from './mock-cloud.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

const DATA_FILE = path.join(__dirname, 'data', 'db.json')
attachPersistence(DATA_FILE)

// ---- 把 wx-server-sdk 换成内存实现（必须在 require 云函数之前） ----
const origLoad = Module._load
Module._load = function (request, parent, isMain) {
  if (request === 'wx-server-sdk') return sdk
  return origLoad.apply(this, arguments)
}

const apiMain = require(path.join(__dirname, 'functions/api/index.js')).main
const initMain = require(path.join(__dirname, 'functions/init/index.js')).main

const DEMO = process.env.DEMO !== '0'
const DEFAULT_OPENID = 'web-demo-user'

/* ---------------------------------------------------------------- 通用入口 */

/** 等价于小程序里的 wx.cloud.callFunction({name:'api', data:{action,data}}) */
export async function callApi(action, data, openid) {
  const uid = openid || DEFAULT_OPENID

  if (action === 'demo.setRole') return demoSetRole(uid, data && data.role)
  if (action === 'demo.stats') return { code: 0, msg: 'ok', data: stats() }
  if (action === 'demo.reset') {
    if (!DEMO) return { code: 404, msg: '演示接口已关闭', data: null }
    resetAll()
    await ensureSeed()
    return { code: 0, msg: 'ok', data: { ok: true } }
  }

  return runAs(uid, async () => {
    try {
      return await apiMain({ action, data: data || {} })
    } catch (e) {
      console.error('[api]', action, e)
      return { code: 500, msg: '服务异常', data: null }
    }
  })
}

function findUser(openid) {
  return rawFind('users', { openid })[0] || null
}

/** 演示：切换当前用户的角色（仅本地/演示环境） */
export function demoSetRole(openid, role) {
  if (!DEMO) return { code: 404, msg: '演示接口已关闭', data: null }
  if (['user', 'rider', 'admin'].indexOf(role) < 0) {
    return { code: 1003, msg: '角色只能是 user / rider / admin', data: null }
  }
  const u = findUser(openid)
  if (!u) {
    rawInsert('users', {
      openid, nickName: '校园用户', role, points: 0, memberLevel: 1,
      rentalBanUntil: 0, status: 'active', createdAt: Date.now(), updatedAt: Date.now()
    })
  } else {
    rawUpdate('users', u._id, { role, updatedAt: Date.now() })
  }
  return { code: 0, msg: 'ok', data: { ok: true, openid, role } }
}

/* ---------------------------------------------------------------- 启动播种 */

export async function ensureSeed() {
  if (rawFind('products', {}).length > 0) return { seeded: false }

  await runAs(DEFAULT_OPENID, () => initMain({ action: 'seed' }))

  if (!findUser(DEFAULT_OPENID)) {
    rawInsert('users', {
      openid: DEFAULT_OPENID, nickName: '校园用户', role: 'user', points: 0, memberLevel: 1,
      rentalBanUntil: 0, status: 'active', createdAt: Date.now(), updatedAt: Date.now()
    })
  }
  console.log('[seed] 已写入种子数据:', JSON.stringify(stats()))

  await seedDemoOrders()
  return { seeded: true }
}

/**
 * 演示数据：用真实接口跑出两张单，让首屏就有内容可看。
 * 一张停在「待接单」（骑手大厅有单可接），一张推进到「配送中」并带温度读数（详情有曲线）。
 */
async function seedDemoOrders() {
  if (rawFind('orders', {}).length) return

  const uid = DEFAULT_OPENID
  const call = (action, data, openid) => callApi(action, data, openid)
  const setRole = role => call('demo.setRole', { role }, uid)

  try {
    // ---- 1. 以学生身份下单 ----
    await setRole('user')
    await call('user.login', {}, uid)

    const addr = await call('addr.save', {
      buildingId: '北区5栋', room: '302', contact: '张三', phone: '13800000000',
      tag: '宿舍', isDefault: true, nodeId: 5
    }, uid)
    const addressId = addr.data && addr.data._id

    await call('cart.add', { productId: 'p04', qty: 1 }, uid)
    await call('cart.add', { productId: 'p03', qty: 2 }, uid)
    const o1 = await call('order.create', {
      addressId, expectSlot: '16:30-17:00', remark: '放门口', idemKey: 'demo-order-1'
    }, uid)
    if (o1.code === 0) await call('pay.create', { orderNo: o1.data.orderNo }, uid)

    await call('cart.add', { productId: 'p07', qty: 1 }, uid)
    const o2 = await call('order.create', {
      addressId, expectSlot: '11:30-12:00', idemKey: 'demo-order-2'
    }, uid)

    if (o2.code === 0) {
      const pay2 = await call('pay.create', { orderNo: o2.data.orderNo }, uid)
      const taskNo = pay2.data && pay2.data.taskNo

      if (taskNo) {
        // ---- 2. 换成骑手身份把这一趟推进到配送中 ----
        await setRole('rider')
        await call('delivery.accept', { taskNo, idemKey: 'demo-accept' }, uid)
        await call('delivery.startPicking', { taskNo }, uid)
        await call('delivery.bindBox', { taskNo, boxNo: 'B005' }, uid)
        await call('delivery.outbound', { taskNo }, uid)
        await call('delivery.pickup', { taskNo, scanCode: taskNo, idemKey: 'demo-pickup' }, uid)

        const base = Date.now() - 6 * 60000
        ;[-195, -192, -188, -190, -189, -193].forEach((t, i) => {
          rawInsert('temp_readings', {
            sensorNo: 'S005', boxNo: 'B005', orderNo: o2.data.orderNo, taskNo,
            tempClass: 'FROZEN', temp: t, at: base + i * 60000,
            source: 'ble', seq: i, offline: false
          })
        })
      }
    }

    // ---- 3. 身份还原成学生，首屏是逛店而不是骑手台 ----
    await setRole('user')
    console.log('[seed] 演示订单已生成')
  } catch (e) {
    console.warn('[seed] 演示订单生成失败（不影响使用）:', e.message)
  }
}

export { DEFAULT_OPENID, DEMO, DATA_FILE }
