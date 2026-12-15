/**
 * 浏览器内后端的运行时核心：播种、演示单、localCall。
 * 打包版（src/backend/index.js）和源码加载版（loader）共用这一份逻辑。
 */

export function createRuntime({ apiMain, initMain, rawFind, rawInsert, flush }) {
  let booted = null

  const api = (action, data) => apiMain({ action, data: data || {} })

  /** 首次打开：播种子 + 造两张演示单（一张待接单、一张配送中带温度曲线） */
  async function ensureSeed() {
    if (rawFind('products', {}).length > 0) return

    await initMain({ action: 'seed' })
    console.log('[seed] 种子已写入')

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
            rawInsert('temp_readings', {
              sensorNo: 'S005', boxNo: 'B005', orderNo: o2.data.orderNo, taskNo,
              tempClass: 'FROZEN', temp: t, at: base + i * 60000,
              source: 'ble', seq: i, offline: false
            })
          })

          // 演示：预置一条 L2 待处理告警（真实告警要连续越界 10 分钟才生成）
          rawInsert('temp_alarms', {
            orderNo: o2.data.orderNo, orderNos: [o2.data.orderNo], taskNo,
            sensorNo: 'S005', level: 2, rule: '连续越界 10 分钟',
            deviation: 20, minutes: 12,
            startedAt: Date.now() - 15 * 60000, status: 'open', handledBy: ''
          })
        }
      }

      await setRole('user')
      if (flush) flush()
      console.log('[seed] 演示订单已生成')
    } catch (e) {
      console.warn('[seed] 演示订单生成失败（不影响使用）:', e && e.message)
    }
  }

  function boot() {
    if (!booted) booted = ensureSeed()
    return booted
  }

  /** 与 httpCall 同形：返回 { code, data, msg } */
  async function localCall(action, data) {
    await boot()
    const r = await apiMain({ action, data: data || {} })
    return r && typeof r.code === 'number' ? r : { code: 500, msg: '返回格式异常', data: null }
  }

  return { localCall, boot }
}
