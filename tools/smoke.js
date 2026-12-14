/**
 * 冒烟验收：把 27 个页面真正会用到的接口全部走一遍。
 * 直接打本地服务器，不依赖浏览器。
 *
 *   node tools/smoke.js            # 默认 http://localhost:5173
 *   BASE=http://127.0.0.1:8080 node tools/smoke.js
 */

const BASE = process.env.BASE || 'http://127.0.0.1:5173'

const U = { user: 'u-user', rider: 'u-rider', admin: 'u-admin' }

let pass = 0
const fails = []

function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name) }
  else { fails.push(name + (detail !== undefined ? ' → ' + JSON.stringify(detail).slice(0, 200) : '')); console.log('  ✗ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail).slice(0, 200) : '')) }
}

async function api(action, data, openid) {
  const res = await fetch(BASE + '/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-demo-openid': openid || U.user },
    body: JSON.stringify({ action, data: data || {} })
  })
  if (!res.ok) throw new Error('HTTP ' + res.status + ' @ ' + action)
  return res.json()
}

async function must(action, data, openid) {
  const r = await api(action, data, openid)
  if (r.code !== 0) throw new Error(action + ' → ' + r.code + ' ' + r.msg)
  return r.data
}

async function head(path) {
  const res = await fetch(BASE + path)
  return { status: res.status, type: res.headers.get('content-type') || '', size: (await res.text()).length }
}

;(async () => {
  console.log('\n=== 0. 静态资源 ===')
  const idx = await head('/')
  ok('index.html 可访问', idx.status === 200 && idx.type.includes('text/html'), idx)
  const vue = await head('/vendor/vue.esm-browser.prod.js')
  ok('Vue ESM 产物可访问', vue.status === 200 && vue.size > 100000, vue)
  const css = await head('/src/styles/tokens.css')
  ok('设计令牌可访问', css.status === 200 && css.type.includes('text/css'), css)
  const main = await head('/src/main.js')
  ok('入口模块可访问', main.status === 200, main)
  const health = await head('/health')
  ok('健康检查', health.status === 200)

  console.log('\n=== 1. 身份与角色 ===')
  const reset = await api('demo.reset', {}, U.user)
  ok('演示数据重置（每次跑都是干净状态）', reset.code === 0, reset.code)
  await api('demo.setRole', { role: 'user' }, U.user)
  await api('demo.setRole', { role: 'rider' }, U.rider)
  await api('demo.setRole', { role: 'admin' }, U.admin)

  const login = await must('user.login', {}, U.user)
  ok('登录返回角色', login.role === 'user', login)
  const riderLogin = await must('user.login', {}, U.rider)
  ok('骑手身份生效', riderLogin.role === 'rider')

  console.log('\n=== 2. 地址 / 首页 / 分类 / 搜索 / 详情 ===')
  const addr = await must('addr.save', {
    buildingId: '北区5栋', room: '302', contact: '张三', phone: '13800000000', tag: '宿舍', isDefault: true, nodeId: 5
  }, U.user)
  ok('保存地址', !!addr._id)
  ok('地址列表', (await must('addr.list', {}, U.user)).list.length >= 1)

  const cats = await must('catalog.categories', {}, U.user)
  ok('分类 6 个', (cats.list || []).length === 6, cats.list.length)

  const prods = await must('catalog.products', { sort: 'sales', pageSize: 8 }, U.user)
  ok('首页推荐有商品', (prods.list || []).length > 0, prods.list.length)

  const detail = await must('catalog.detail', { productId: 'p01' }, U.user)
  ok('商品详情含冷链字段', !!detail.product && !!detail.trace, !!detail.product)

  const search = await must('catalog.search', { keyword: '酸奶' }, U.user)
  ok('搜索能命中', (search.list || []).length > 0, search.list.length)

  console.log('\n=== 3. 购物车与温区校验 ===')
  await must('cart.add', { productId: 'p01', qty: 1 }, U.user)
  await must('cart.add', { productId: 'p02', qty: 2 }, U.user)
  await must('cart.add', { productId: 'p07', qty: 1 }, U.user)
  const cart = await must('cart.get', {}, U.user)
  ok('购物车 3 条 4 件', cart.items.length === 3 && cart.summary.count === 4, cart.summary)
  const v = await must('cart.validate', {}, U.user)
  ok('冷藏+冷冻提示分箱', v.errors.some(e => e.code === 'TEMP_SPLIT_BOX'))
  ok('校验放行', v.pass === true)

  console.log('\n=== 4. 下单与支付 ===')
  const preview = await must('order.preview', { addressId: addr._id }, U.user)
  ok('预览金额 = 商品 + 运费', preview.amount.payableFen === preview.amount.goodsFen + 200, preview.amount)

  const created = await must('order.create', {
    addressId: addr._id, expectSlot: '11:30-12:00', remark: '放门口', idemKey: 'smoke-order-1'
  }, U.user)
  ok('下单成功', !!created.orderNo, created)

  const dup = await must('order.create', { addressId: addr._id, expectSlot: '11:30-12:00', idemKey: 'smoke-order-1' }, U.user)
  ok('幂等：同 idemKey 同单', dup.orderNo === created.orderNo)

  const paid = await must('pay.create', { orderNo: created.orderNo }, U.user)
  ok('mock 支付并生成任务', paid.paid === true && !!paid.taskNo, paid)

  console.log('\n=== 5. 骑手全流程 ===')
  const hall = await must('delivery.hall', {}, U.rider)
  ok('大厅能看到任务', (hall.list || []).some(t => t.taskNo === paid.taskNo))

  await must('delivery.accept', { taskNo: paid.taskNo, idemKey: 'smoke-accept' }, U.rider)
  await must('delivery.startPicking', { taskNo: paid.taskNo }, U.rider)
  const bound = await must('delivery.bindBox', { taskNo: paid.taskNo, boxNo: 'B001' }, U.rider)
  ok('绑定保温箱带出探针', bound.sensorNo === 'S001', bound)
  await must('delivery.outbound', { taskNo: paid.taskNo }, U.rider)
  await must('delivery.pickup', { taskNo: paid.taskNo, scanCode: paid.taskNo, idemKey: 'smoke-pickup' }, U.rider)

  const t1 = await must('delivery.reportTemp', { taskNo: paid.taskNo, temp: 40, source: 'manual' }, U.rider)
  ok('报 4.0℃ 判定合格', t1.judge.conclusion === 'PASS', t1.judge)

  const delivered = await must('delivery.deliver', { taskNo: paid.taskNo, mode: 'face', idemKey: 'smoke-deliver' }, U.rider)
  ok('送达生成 6 位取件码', /^\d{6}$/.test(delivered.pickupCode || ''), delivered)

  const od = await must('order.detail', { orderNo: created.orderNo }, U.user)
  ok('订单已送达', od.order.status === 'DELIVERED', od.order.status)
  ok('温度曲线有点', (od.tempCurve.points || []).length > 0, od.tempCurve.points.length)
  ok('温度摘要已结算', od.order.temp && od.order.temp.max !== null, od.order.temp)

  await must('order.confirm', { orderNo: created.orderNo, idemKey: 'smoke-confirm' }, U.user)
  ok('确认收货完成', (await must('order.detail', { orderNo: created.orderNo }, U.user)).order.status === 'COMPLETED')

  console.log('\n=== 6. 租赁闭环 ===')
  const plans = await must('rental.plans', {}, U.user)
  ok('四类设备', (plans.list || []).length === 4)

  const stockS1 = await must('rental.stock', { stationId: 'S1' }, U.user)
  ok('S1 有可租设备', (stockS1.list || []).length >= 3, stockS1.list.length)

  const rp = await must('rental.preview', { items: [{ type: 'BOX_M', qty: 1 }], days: 2, stationId: 'S1' }, U.user)
  ok('预览：租金 8 元 + 押金 40 元', rp.amount.rentFen === 800 && rp.amount.depositFen === 4000, rp.amount)

  const rental = await must('rental.create', { items: [{ type: 'BOX_M', qty: 1 }], days: 2, stationId: 'S1', idemKey: 'smoke-rental-1' }, U.user)
  ok('创建租赁并取货码', !!rental.rentalNo && /^\d{6}$/.test(rental.pickupCode || ''), rental)

  const rlist = await must('rental.list', {}, U.user)
  ok('我的租借有记录', (rlist.list || []).length >= 1)

  await must('rental.pickup', { rentalNo: rental.rentalNo, code: rental.pickupCode, idemKey: 'smoke-rp' }, U.admin)
  let rd = await must('rental.detail', { rentalNo: rental.rentalNo }, U.user)
  ok('核销取货 → 使用中', rd.rental.status === 'IN_USE', rd.rental.status)
  ok('取货写入租期', rd.rental.endAt - rd.rental.startAt === 2 * 86400000)

  await must('rental.renew', { rentalNo: rental.rentalNo, days: 1, idemKey: 'smoke-renew' }, U.user)
  rd = await must('rental.detail', { rentalNo: rental.rentalNo }, U.user)
  ok('续租 1 天', rd.rental.days === 3, rd.rental.days)

  const ret = await must('rental.applyReturn', { rentalNo: rental.rentalNo, idemKey: 'smoke-ret' }, U.user)
  ok('归还码 6 位', /^\d{6}$/.test(ret.returnCode || ''), ret)

  await must('rental.confirmReturn', { rentalNo: rental.rentalNo, code: ret.returnCode, idemKey: 'smoke-cr' }, U.admin)
  rd = await must('rental.detail', { rentalNo: rental.rentalNo }, U.user)
  ok('收件 → 待质检', rd.rental.status === 'INSPECTING', rd.rental.status)

  const ins = await must('rental.inspect', { rentalNo: rental.rentalNo, grade: 'A', photos: [], note: '外观完好' }, U.admin)
  ok('质检 A 全额退押金', ins.refundFen === 4000, ins)
  rd = await must('rental.detail', { rentalNo: rental.rentalNo }, U.user)
  ok('租赁已结算', rd.rental.status === 'COMPLETED')
  ok('押金状态 DONE', rd.rental.depositRefund.state === 'DONE')

  console.log('\n=== 7. 管理端 5 页 ===')
  ok('商品管理', (await must('admin.products', { pageSize: 50 }, U.admin)).list.length > 0)
  ok('订单管理', (await must('admin.orders', { pageSize: 50 }, U.admin)).list.length > 0)
  ok('告警中心', Array.isArray((await must('admin.alarms', {}, U.admin)).list))
  ok('租赁管理', (await must('admin.rentals', { pageSize: 50 }, U.admin)).list.length > 0)
  ok('设备台账', (await must('admin.equipmentList', {}, U.admin)).list.length >= 7)

  console.log('\n=== 8. 权限边界 ===')
  const forbidden = await api('admin.rentals', {}, U.user)
  ok('普通用户调管理端 → 403', forbidden.code === 403, forbidden.code)

  const badInspect = await api('rental.inspect', { rentalNo: rental.rentalNo, grade: 'B', photos: [] }, U.admin)
  ok('已结算再审 → 1003', badInspect.code === 1003, badInspect.code)

  console.log('\n==================================================')
  console.log('通过 ' + pass + ' 项，失败 ' + fails.length + ' 项')
  if (fails.length) {
    console.log('\n失败明细：')
    fails.forEach(f => console.log('  - ' + f))
    process.exit(1)
  }
  console.log('27 个页面所需接口全部通过')
})().catch(e => {
  console.error('\n运行异常：', e.message)
  process.exit(1)
})
