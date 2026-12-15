/**
 * 按《功能测试操作指南》第 4 章「一条龙验收路线」在真实浏览器里走一遍，
 * 每一步截图，供生成《实操截图记录》Word 用。
 *
 * 前置：本地起了 dist 静态服务（默认 http://localhost:5175/）。
 *   node tools/route-shots.mjs
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.BASE || 'http://localhost:5175/'
const OUTDIR = path.resolve('shots/route')
const PORT = 9455

const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find(p => fs.existsSync(p))
if (!EDGE) { console.error('没有找到 Edge / Chrome'); process.exit(1) }

fs.rmSync(OUTDIR, { recursive: true, force: true })
fs.mkdirSync(OUTDIR, { recursive: true })

const sleep = ms => new Promise(r => setTimeout(r, ms))

function connect() {
  return new Promise(async (resolve, reject) => {
    for (let i = 0; i < 80; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
        const page = list.find(t => t.type === 'page')
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl)
          ws.addEventListener('open', () => {
            let id = 0
            const pending = new Map()
            ws.addEventListener('message', ev => {
              const msg = JSON.parse(ev.data)
              if (msg.id && pending.has(msg.id)) {
                const p = pending.get(msg.id)
                pending.delete(msg.id)
                msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result)
              }
            })
            resolve({
              send(method, params) {
                const n = ++id
                ws.send(JSON.stringify({ id: n, method, params: params || {} }))
                return new Promise((res, rej) => {
                  pending.set(n, { resolve: res, reject: rej })
                  setTimeout(() => { if (pending.has(n)) { pending.delete(n); rej(new Error('timeout ' + method)) } }, 60000)
                })
              }
            })
          })
          return
        }
      } catch (e) {}
      await sleep(250)
    }
    reject(new Error('连不上调试端口'))
  })
}

const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(process.env.TEMP || '.', 'edge-route-' + Date.now())}`,
  'about:blank'
], { stdio: 'ignore' })

let cdp
let ev

async function main() {
  cdp = await connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await cdp.send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  })

  ev = async function (expression) {
    const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) {
      throw new Error('页面脚本报错: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text))
    }
    return r.result.value
  }

  const waitText = async (text, timeout = 10000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < timeout) {
      const ok = await ev(`(function(){ return (document.body.innerText || '').indexOf(${JSON.stringify(text)}) >= 0 })()`)
      if (ok) return
      await sleep(150)
    }
    throw new Error('等待文字超时: ' + text)
  }

  const waitGone = async (text, timeout = 8000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < timeout) {
      const ok = await ev(`(function(){ return (document.body.innerText || '').indexOf(${JSON.stringify(text)}) < 0 })()`)
      if (ok) return
      await sleep(150)
    }
    throw new Error('等待文字消失超时: ' + text)
  }

  const waitSel = async (sel, timeout = 8000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < timeout) {
      const ok = await ev(`!!document.querySelector(${JSON.stringify(sel)})`)
      if (ok) return
      await sleep(150)
    }
    throw new Error('等待元素超时: ' + sel)
  }

  const waitBtn = async (text, timeout = 9000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < timeout) {
      const ok = await ev(`Array.prototype.slice.call(document.querySelectorAll('button')).some(function(b){ return (b.textContent||'').trim() === ${JSON.stringify(text)} })`)
      if (ok) return
      await sleep(150)
    }
    throw new Error('等待按钮超时: ' + text)
  }

  const clickText = async (sel, text, opts = {}) => {
    const exact = opts.exact !== false
    const r = await ev(`(function(){
      var els = Array.prototype.slice.call(document.querySelectorAll(${JSON.stringify(sel)}));
      var norm = function(e){ return (e.textContent || '').replace(/\\s+/g, ' ').trim(); };
      var t = ${JSON.stringify(text)};
      var el = els.filter(function(e){ return ${exact ? 'norm(e) === t' : 'norm(e).indexOf(t) >= 0'} })[0];
      if (!el) return 'NOT_FOUND';
      el.click();
      return 'OK';
    })()`)
    if (r !== 'OK') throw new Error('点击失败: ' + sel + ' / ' + text)
    await sleep(opts.wait || 550)
  }

  const clickSel = async (sel, wait = 550) => {
    const r = await ev(`(function(){ var el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'NOT_FOUND'; el.click(); return 'OK'; })()`)
    if (r !== 'OK') throw new Error('点击元素失败: ' + sel)
    await sleep(wait)
  }

  const setInput = async (sel, value) => {
    const r = await ev(`(function(){
      var el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return 'NOT_FOUND';
      var proto = (el.tagName === 'TEXTAREA') ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return 'OK';
    })()`)
    if (r !== 'OK') throw new Error('填输入框失败: ' + sel)
    await sleep(250)
  }

  const goto = async (hashPath, wait = 750) => {
    await ev(`(function(){
      var h = '#' + ${JSON.stringify(hashPath)};
      if (location.hash !== h) location.hash = h;
      return 'OK';
    })()`)
    await sleep(wait)
  }

  const scrollTop = async () => { await ev('window.scrollTo(0, 0); "OK"'); await sleep(200) }
  const scrollBottom = async () => { await ev('window.scrollTo(0, document.body.scrollHeight); "OK"'); await sleep(300) }

  const shot = async (name) => {
    await sleep(200)
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    fs.writeFileSync(path.join(OUTDIR, name + '.png'), Buffer.from(data, 'base64'))
    console.log('  📸 ' + name)
  }

  const db = async () => ev(`(function(){
    try {
      var d = JSON.parse(localStorage.getItem('xd_backend_v1') || '{}');
      return d.store || {};
    } catch (e) { return { error: String(e) } }
  })()`)

  const latestRental = async () => {
    const store = await db()
    const list = Object.values(store.rentals || {})
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    return list[0] || null
  }

  const switchRole = async (label) => {
    // 详情页没有底部 Tab，直接走 hash 到「我的」
    await goto('/mine')
    await waitText('切换身份')
    await clickText('button', '切换身份', { exact: true, wait: 500 })
    await waitSel('.sheet .si')
    await clickText('.sheet .si', label, { exact: false, wait: 900 })
    await sleep(400)
  }

  /* ============================================================ 开始 */

  console.log('\n[0] 打开站点（全新数据自动播种）')
  await cdp.send('Page.navigate', { url: BASE })
  await waitText('今日推荐', 20000)
  await sleep(600)
  await shot('01-home')

  console.log('\n[1] 确认学生身份')
  await clickText('.tabbar .tab', '我的', { exact: false, wait: 700 })
  await waitText('学生用户')
  await shot('02-mine-student')

  console.log('\n[2] 加购冷藏 + 冷冻')
  await goto('/product/p08')
  await waitText('商品详情')
  await clickText('button', '加入购物车', { exact: true, wait: 700 })
  await goto('/product/p03')
  await waitText('商品详情')
  await clickText('button', '加入购物车', { exact: true, wait: 700 })
  await goto('/cart')
  await waitText('冷冻与冷藏会分 2 个保温箱配送')
  await shot('03-cart-split')

  console.log('\n[3] 去结算 → 选时段 → 提交订单')
  await clickText('button', '去结算', { exact: true, wait: 800 })
  await waitText('确认订单')
  await clickText('.chip', '16:30-17:00', { exact: true, wait: 300 })
  await setInput('input[maxlength="60"]', '放门口')
  await sleep(200)
  await shot('04-order-confirm')
  await clickText('button', '提交订单', { exact: true, wait: 1200 })
  await waitText('支付成功')
  await shot('05-pay-result')

  console.log('\n[4] 看订单详情')
  await clickText('button', '查看订单与温度', { exact: true, wait: 900 })
  await waitText('订单详情')
  await waitText('等待接单')
  await shot('06-order-detail-pending')

  console.log('\n[5] 切到兼职骑手并接单')
  await switchRole('兼职骑手')
  await waitText('可用')
  await clickText('.cell', '配送员工作台', { exact: false, wait: 800 })
  await waitText('接单大厅')
  await shot('07-rider-hall')
  await clickText('button', '接单', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '接单后尽快取货', { exact: false, wait: 800 })
  await waitText('任务详情')
  await shot('08-task-detail')

  console.log('\n[6] 走完配送动作')
  await clickText('button', '选择', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', 'B001', { exact: false, wait: 800 })
  await waitText('B001')
  await shot('09-task-box-bound')
  await clickText('button', '开始备货装箱', { exact: true, wait: 900 })
  await waitBtn('出库')
  await clickText('button', '出库', { exact: true, wait: 900 })
  await waitBtn('扫码取货')
  await clickText('button', '扫码取货', { exact: true, wait: 600 })
  await waitSel('.modal-input')
  await clickText('.sheet .si', '确定', { exact: true, wait: 900 })
  await waitBtn('确认送达')
  await clickText('button', '确认送达', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '送达并生成取件码', { exact: false, wait: 900 })
  await waitBtn('返回任务列表')
  await sleep(500)
  await shot('10-task-delivered')

  console.log('\n[7] 报一次温度')
  await clickText('button', '报温度', { exact: true, wait: 800 })
  await waitText('温度上报')
  await clickText('.quickrow .chip', '-18.0℃', { exact: true, wait: 900 })
  await waitText('本单结论')
  await shot('11-temp-report')

  console.log('\n[8] 切回学生：订单详情看取件码与曲线 → 确认收货')
  await switchRole('学生用户')
  await goto('/orders')
  await waitText('我的订单')
  await clickText('button', '查看', { exact: true, wait: 900 })
  await waitText('订单详情')
  await waitBtn('确认收货')
  await sleep(500)
  await shot('12-order-pickup-curve')
  await clickText('button', '确认收货', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '确认收货并结算', { exact: false, wait: 900 })
  await waitText('已完成')
  await sleep(400)
  await shot('13-order-completed')

  console.log('\n[9] 切运营：处理告警')
  await switchRole('运营 / 站点')
  await waitText('运营 / 站点后台')
  await clickText('.cell', '运营 / 站点后台', { exact: false, wait: 900 })
  await waitSel('.segnav')
  await clickText('.segnav .sg', '告警', { exact: true, wait: 900 })
  await waitText('待处理')
  await waitText('连续越界 10 分钟')
  await shot('14-admin-alarms')
  await clickText('button', '处理', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '确认并记录', { exact: false, wait: 1000 })

  console.log('\n[10] 切学生：租一只保温箱')
  await switchRole('学生用户')
  await goto('/rental')
  await waitText('冷链保温设备租赁')
  await shot('15-rental-market')
  await clickText('.ecard', '保温箱（中）', { exact: false, wait: 800 })
  await waitText('设备详情')
  await clickSel('.stepper button[aria-label="加"]', 400)
  await sleep(300)
  await shot('16-rental-detail')
  await clickText('button', '去租', { exact: true, wait: 800 })
  await waitText('确认租赁')
  await clickSel('.agree input[type="checkbox"]', 300)
  await sleep(200)
  await shot('17-rental-confirm')
  await clickText('button', '确认支付', { exact: true, wait: 1600 })
  await waitText('待取货')
  await sleep(400)
  await shot('18-rental-pickup')
  const rental1 = await latestRental()
  console.log('    rental:', rental1 && rental1.rentalNo, 'pickupCode:', rental1 && rental1.pickup && rental1.pickup.code)

  console.log('\n[11] 切运营：核销取货')
  await switchRole('运营 / 站点')
  await goto('/admin/rentals')
  await waitSel('.hscroll .chip')
  await clickText('.hscroll .chip', '待取货', { exact: true, wait: 800 })
  await waitBtn('取货核销')
  await clickText('button', '取货核销', { exact: true, wait: 500 })
  await waitSel('.modal-input')
  await setInput('.modal-input', rental1.pickup.code)
  await clickText('.sheet .si', '确定', { exact: true, wait: 1200 })
  await clickText('.hscroll .chip', '使用中', { exact: true, wait: 900 })
  await waitText('使用中')
  await sleep(400)
  await shot('19-admin-rentals-inuse')

  console.log('\n[12] 切学生：续租、归还')
  await switchRole('学生用户')
  await goto('/rental/record/' + rental1.rentalNo)
  await waitText('租赁详情')
  await waitText('使用中')
  await clickText('button', '续租', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '续租 1 天', { exact: false, wait: 1200 })
  await waitText('已续租')
  await sleep(400)
  await clickText('button', '归还', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '生成归还码', { exact: false, wait: 1200 })
  await waitText('归还中')
  await sleep(500)
  await shot('20-rental-return')
  const rental2 = await latestRental()
  console.log('    returnCode:', rental2 && rental2.return && rental2.return.code)

  console.log('\n[13] 切运营：收件、质检')
  await switchRole('运营 / 站点')
  await goto('/admin/rentals')
  await waitSel('.hscroll .chip')
  await clickText('.hscroll .chip', '待收件', { exact: true, wait: 800 })
  await waitBtn('收件')
  await clickText('button', '收件', { exact: true, wait: 500 })
  await waitSel('.modal-input')
  await setInput('.modal-input', rental2.return.code)
  await clickText('.sheet .si', '确定', { exact: true, wait: 1200 })
  await clickText('.hscroll .chip', '待质检', { exact: true, wait: 900 })
  await waitBtn('录质检')
  await clickText('button', '录质检', { exact: true, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', 'A 无损（全额退）', { exact: false, wait: 1200 })
  await waitText('质检完成')
  await sleep(400)
  await shot('21-inspect-sheet')
  await clickText('.sheet .si', '知道了', { exact: true, wait: 900 })

  console.log('\n[14] 切学生：看押金退回')
  await switchRole('学生用户')
  await goto('/rental/record/' + rental1.rentalNo)
  await waitText('租赁详情')
  await waitText('已结算')
  await sleep(500)
  await shot('22-rental-completed')

  console.log('\n[15] 切运营：逛一遍管理端')
  await switchRole('运营 / 站点')
  await goto('/admin/products')
  await waitText('商品（12）')
  await shot('23-admin-products')
  await goto('/admin/orders')
  await waitSel('.segnav')
  await sleep(700)
  await shot('24-admin-orders')
  await goto('/admin/equipment')
  await waitText('EQ-B01')
  await sleep(400)
  await shot('25-admin-equipment')

  console.log('\n[16] 收尾：我的 → 重置演示数据')
  await goto('/mine')
  await waitText('重置演示数据')
  await scrollBottom()
  await shot('26-mine-reset')
  await clickText('.cell', '重置演示数据', { exact: false, wait: 500 })
  await waitSel('.sheet .si')
  await clickText('.sheet .si', '清空本机数据并重新播种', { exact: false, wait: 2000 })
  // 重置会刷新页面（仍在「我的」），重新播种后回到首页再截
  await waitText('切换身份', 15000)
  await goto('/home')
  await waitText('今日推荐', 15000)
  await sleep(700)
  await shot('27-home-after-reset')

  console.log('\n全部完成，截图在 ' + OUTDIR)
}

main().catch(async (e) => {
  console.error('\n❌ 流程失败:', e.message)
  try {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    fs.writeFileSync(path.join(OUTDIR, '_failed.png'), Buffer.from(data, 'base64'))
    console.error('   已保存失败现场截图 _failed.png')
  } catch (e2) {}
  process.exitCode = 1
}).finally(() => {
  setTimeout(() => { proc.kill(); process.exit() }, 800)
})
