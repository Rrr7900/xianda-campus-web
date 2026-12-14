import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as order from '../api/order.js'
import StatusTimeline from '../components/StatusTimeline.js'
import TempCurve from '../components/TempCurve.js'
import PickupCode from '../components/PickupCode.js'
import TempBadge from '../components/TempBadge.js'
import { fmt } from '../utils/time.js'
import { toast, pickAction } from '../ui.js'

const STEPS = [
  { key: 'PENDING_ACCEPT', label: '已支付，等待接单' },
  { key: 'ACCEPTED', label: '骑手已接单' },
  { key: 'PICKING', label: '备货装箱' },
  { key: 'OUTBOUND', label: '已出库，绑定保温箱' },
  { key: 'DELIVERING', label: '配送中' },
  { key: 'DELIVERED', label: '已送达' },
  { key: 'COMPLETED', label: '已完成' }
]

const STATUS = {
  PENDING_PAY: '待付款', PENDING_ACCEPT: '等待接单', ACCEPTED: '骑手已接单', PICKING: '备货中',
  OUTBOUND: '已出库', DELIVERING: '配送中', DELIVERED: '已送达', COMPLETED: '已完成',
  CANCELED: '已取消', ABNORMAL: '配送异常', REFUNDED: '已退款', AFTERSALE: '售后中'
}

export default {
  name: 'OrderDetailPage',
  components: { StatusTimeline, TempCurve, PickupCode, TempBadge },
  setup() {
    const orderNo = route.params.orderNo
    const loading = ref(true)
    const data = ref(null)
    const points = ref([])
    const base = ref([0, 80])
    const report = ref({ avg: null, maxDeviation: 0, conclusion: 'PASS' })

    const steps = computed(() => {
      const o = data.value && data.value.order
      if (!o) return []
      const idx = STEPS.findIndex(s => s.key === o.status)
      const events = (data.value.events || [])
      return STEPS.map((s, i) => {
        const ev = events.filter(e => e.to === s.key)[0]
        return {
          key: s.key, label: s.label,
          at: ev ? fmt(ev.at, 'MM-DD HH:mm') : '',
          done: idx >= 0 ? i <= idx : s.key === o.status,
          active: i === idx
        }
      })
    })

    const statusText = computed(() => (data.value ? (STATUS[data.value.order.status] || data.value.order.status) : ''))
    const amountText = computed(() => (data.value ? (data.value.order.amount.payableFen / 100).toFixed(2) : '0.00'))
    const showPickup = computed(() => {
      const o = data.value && data.value.order
      return o && (o.status === 'DELIVERED' || o.status === 'COMPLETED') && o.delivery && o.delivery.pickupCode
    })

    async function load() {
      try {
        const r = await order.detail(orderNo)
        data.value = r
        points.value = (r.tempCurve && r.tempCurve.points) || []
        base.value = (r.tempCurve && r.tempCurve.base) || [0, 80]
        report.value = r.report || report.value
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function doCancel() {
      const i = await pickAction('取消这一单？', [{ label: '取消订单（库存立即释放）', danger: true }])
      if (i !== 0) return
      try { await order.cancel(orderNo); load() } catch (e) {}
    }

    async function doConfirm() {
      const i = await pickAction('确认收货', [{ label: '确认收货并结算' }])
      if (i !== 0) return
      try { await order.confirm(orderNo); load() } catch (e) {}
    }

    async function doAftersale() {
      const i = await pickAction('提交售后', [{ label: '温度异常（附温度曲线）' }, { label: '包装破损' }])
      if (i < 0) return
      try {
        await order.aftersale({ orderNo, type: i === 0 ? 'TEMP' : 'DAMAGE', desc: i === 0 ? '温度异常' : '包装破损' })
        toast('已提交')
        load()
      } catch (e) {}
    }

    onMounted(load)
    return { loading, data, points, base, report, steps, statusText, amountText, showPickup, doCancel, doConfirm, doAftersale, load, navigate, back }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/orders')">‹</button>
        <span class="title">订单详情</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="load">刷新</button></div>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:200px;margin-top:8px"></div></div>

      <template v-else-if="data">
        <section class="hero" style="border-radius:0 0 16px 16px">
          <div class="t1">{{ statusText }}</div>
          <div class="t2">{{ data.order.expectSlot }} 送达 · {{ data.order.address.buildingId }} {{ data.order.address.room }}</div>
        </section>

        <div class="pad" style="margin-top:-16px;position:relative">
          <div v-if="showPickup" class="card">
            <PickupCode :code="data.order.delivery.pickupCode" :deadline="data.order.delivery.pickupDeadline"
                        tip="到楼下报数字取货" />
          </div>

          <div class="card" :style="{ marginTop: showPickup ? '12px' : '0' }">
            <div class="card-head">
              <span class="t">冷链温度曲线</span>
              <span class="badge" :class="report.conclusion === 'PASS' ? 'badge-ok' : report.conclusion === 'RISK' ? 'badge-warn' : 'badge-danger'">
                {{ report.conclusion === 'PASS' ? '合格' : report.conclusion === 'RISK' ? '风险' : '断链' }}
              </span>
            </div>
            <TempCurve :points="points" :base="base" :height="170" />
            <div class="row-between t-xs t-muted" style="margin-top:10px">
              <span>采样 {{ points.length }} 点</span>
              <span>均值 {{ report.avg === null ? '--' : (report.avg / 10).toFixed(1) }}℃</span>
              <span>最大偏差 {{ (report.maxDeviation / 10).toFixed(1) }}℃</span>
            </div>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">配送进度</span></div>
            <StatusTimeline :steps="steps" />
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">商品</span><span class="t-xs t-muted">{{ data.order.items.length }} 种</span></div>
            <div v-for="it in data.order.items" :key="it.productId" class="li" style="padding:8px 0">
              <div class="li-thumb">{{ it.title.slice(0, 1) }}</div>
              <div class="info">
                <div class="t ellipsis">{{ it.title }}</div>
                <div class="row gap-8" style="margin-top:2px">
                  <TempBadge :temp-class="it.snapshot.tempClass" />
                  <span class="t-xs t-muted">{{ it.snapshot.spec }}</span>
                </div>
              </div>
              <div class="r"><div class="t-strong">¥{{ (it.snapshot.priceFen / 100).toFixed(2) }}</div><div class="t-xs t-muted">×{{ it.qty }}</div></div>
            </div>
            <div class="divider" style="height:1px;background:var(--line-soft);margin:10px 0"></div>
            <div class="row-between t-sm"><span class="t-muted">商品金额</span><span>¥{{ (data.order.amount.goodsFen / 100).toFixed(2) }}</span></div>
            <div class="row-between t-sm" style="margin-top:6px"><span class="t-muted">配送费</span><span>¥{{ (data.order.amount.deliveryFen / 100).toFixed(2) }}</span></div>
            <div class="row-between" style="margin-top:8px"><span class="t-muted">实付</span><span class="price price-md">¥{{ amountText }}</span></div>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="field"><span class="k">收货人</span><span class="v" style="text-align:right">{{ data.order.address.contact }} {{ data.order.address.phone }}</span></div>
            <div class="field"><span class="k">地址</span><span class="v" style="text-align:right">{{ data.order.address.buildingId }} {{ data.order.address.room }}</span></div>
            <div v-if="data.order.remark" class="field"><span class="k">备注</span><span class="v" style="text-align:right">{{ data.order.remark }}</span></div>
          </div>

          <p class="mono t-xs t-muted" style="text-align:center;margin:18px 0">订单号 {{ data.order.orderNo }}</p>
        </div>

        <div class="actionbar">
          <template v-if="data.order.status === 'PENDING_PAY'">
            <button class="btn btn-ghost" style="flex:1" @click="doCancel">取消订单</button>
            <button class="btn btn-primary" style="flex:1" @click="navigate('/pay-result/' + data.order.orderNo + '?mock=1', { replace: true })">去支付</button>
          </template>
          <template v-else-if="data.order.status === 'DELIVERED'">
            <button class="btn btn-primary btn-block" @click="doConfirm">确认收货</button>
          </template>
          <template v-else-if="data.order.status === 'COMPLETED'">
            <button class="btn btn-ghost" style="flex:1" @click="doAftersale">申请售后</button>
            <button class="btn btn-primary" style="flex:1" @click="navigate('/orders')">再买一单</button>
          </template>
          <template v-else>
            <button class="btn btn-ghost" style="flex:1" @click="doAftersale">申请售后</button>
            <button class="btn btn-primary" style="flex:1" @click="load">刷新进度</button>
          </template>
        </div>
      </template>
    </div>
  `
}
