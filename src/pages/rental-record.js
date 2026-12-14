import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as rental from '../api/rental.js'
import StatusTimeline from '../components/StatusTimeline.js'
import PickupCode from '../components/PickupCode.js'
import { fmt } from '../utils/time.js'
import { toast, pickAction } from '../ui.js'

const STEPS = [
  { key: 'PENDING_PICKUP', label: '待取货' },
  { key: 'IN_USE', label: '使用中' },
  { key: 'RETURNING', label: '归还中' },
  { key: 'INSPECTING', label: '待质检' },
  { key: 'COMPLETED', label: '已结算' }
]

const STATUS = {
  PENDING_PAY: '待支付', PENDING_PICKUP: '待取货', IN_USE: '使用中', OVERDUE: '已逾期',
  RETURNING: '归还中', INSPECTING: '待质检', CLAIMING: '赔付中', COMPLETED: '已结算', CANCELED: '已取消'
}

export default {
  name: 'RentalRecordPage',
  components: { StatusTimeline, PickupCode },
  setup() {
    const rentalNo = route.params.rentalNo
    const loading = ref(true)
    const data = ref(null)

    const statusText = computed(() => (data.value ? (STATUS[data.value.rental.status] || data.value.rental.status) : ''))
    const steps = computed(() => {
      const r = data.value && data.value.rental
      if (!r) return []
      const idx = STEPS.findIndex(s => s.key === r.status)
      return STEPS.map((s, i) => ({
        key: s.key, label: s.label, at: '',
        done: idx >= 0 ? i <= idx : r.status === 'OVERDUE' && i <= 1,
        active: i === idx
      }))
    })
    const canReturn = computed(() => {
      const s = data.value && data.value.rental.status
      return s === 'IN_USE' || s === 'OVERDUE'
    })
    const canCancel = computed(() => {
      const s = data.value && data.value.rental.status
      return s === 'PENDING_PAY' || s === 'PENDING_PICKUP'
    })
    const showPickup = computed(() => data.value && data.value.rental.status === 'PENDING_PICKUP')
    const showReturn = computed(() => data.value && data.value.rental.status === 'RETURNING')
    const endText = computed(() => {
      const r = data.value && data.value.rental
      return r && r.endAt ? fmt(r.endAt, 'MM-DD HH:mm') : '待取货后计算'
    })

    async function load() {
      try {
        data.value = await rental.detail(rentalNo)
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function renew() {
      const i = await pickAction('续租', [{ label: '续租 1 天' }, { label: '续租 2 天' }, { label: '续租 3 天' }])
      if (i < 0) return
      try { await rental.renew(rentalNo, i + 1); toast('已续租 ' + (i + 1) + ' 天'); load() } catch (e) {}
    }

    async function doReturn() {
      const i = await pickAction('发起归还', [{ label: '生成归还码（24 小时有效）' }])
      if (i !== 0) return
      try {
        const r = await rental.applyReturn(rentalNo)
        toast('归还码 ' + r.returnCode + '，到任一取还点报给站点')
        load()
      } catch (e) {}
    }

    async function doCancel() {
      const i = await pickAction('取消租赁？', [{ label: '取消并退款', danger: true }])
      if (i !== 0) return
      try { await rental.cancel(rentalNo); load() } catch (e) {}
    }

    onMounted(load)
    return { loading, data, statusText, steps, canReturn, canCancel, showPickup, showReturn, endText, load, renew, doReturn, doCancel, back, navigate }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/rental/history')">‹</button>
        <span class="title">租赁详情</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="load">刷新</button></div>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:200px;margin-top:8px"></div></div>

      <template v-else-if="data">
        <section class="hero" style="border-radius:0 0 16px 16px">
          <div class="t1">{{ statusText }}</div>
          <div class="t2">{{ data.rental.items[0].spec }} × {{ data.rental.items.length }} 件 · {{ data.rental.days }} 天</div>
        </section>

        <div class="pad" style="margin-top:-16px;position:relative">
          <div v-if="showPickup" class="card">
            <PickupCode :code="data.rental.pickup.code" title="取货码" tip="到取还点报数字领箱" />
          </div>

          <div v-if="showReturn" class="card" :style="{ marginTop: showPickup ? '12px' : '0' }">
            <PickupCode :code="data.rental.return.code" :deadline="data.rental.return.expireAt"
                        title="归还码" tip="送到任一取还点，站点扫码收件" />
          </div>

          <div class="card" :style="{ marginTop: (showPickup || showReturn) ? '12px' : '0' }">
            <div class="card-head"><span class="t">进度</span></div>
            <StatusTimeline :steps="steps" />
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head">
              <span class="t">押金与费用</span>
              <span class="badge" :class="data.rental.depositRefund.state === 'DONE' ? 'badge-ok' : 'badge-grey'">
                {{ data.rental.depositRefund.state === 'DONE' ? '已退 ¥' + ((data.rental.depositRefund.amountFen || 0) / 100).toFixed(2) : '待退回' }}
              </span>
            </div>
            <div class="field"><span class="k">租金</span><span class="v" style="text-align:right">¥{{ (data.rental.amount.rentFen / 100).toFixed(2) }}</span></div>
            <div class="field"><span class="k">押金</span><span class="v" style="text-align:right">¥{{ (data.rental.amount.depositFen / 100).toFixed(2) }}</span></div>
            <div v-if="data.rental.amount.overdueFen > 0" class="field">
              <span class="k">逾期费</span>
              <span class="v" style="text-align:right;color:var(--brick-600)">¥{{ (data.rental.amount.overdueFen / 100).toFixed(2) }}</span>
            </div>
            <div v-if="data.rental.amount.cleanFen > 0" class="field">
              <span class="k">清洁费</span><span class="v" style="text-align:right">¥{{ (data.rental.amount.cleanFen / 100).toFixed(2) }}</span>
            </div>
            <div v-if="data.rental.amount.claimFen > 0" class="field">
              <span class="k">赔付扣款</span>
              <span class="v" style="text-align:right;color:var(--brick-600)">¥{{ (data.rental.amount.claimFen / 100).toFixed(2) }}</span>
            </div>
            <div class="field"><span class="k">到期时间</span><span class="v" style="text-align:right">{{ endText }}</span></div>
          </div>

          <div v-if="data.rental.inspect.grade" class="card" style="margin-top:12px">
            <div class="card-head">
              <span class="t">质检结论</span>
              <span class="badge" :class="data.rental.inspect.grade === 'A' ? 'badge-ok' : 'badge-danger'">{{ data.rental.inspect.grade }} 级</span>
            </div>
            <p class="t-sm t-ink2">
              {{ data.rental.inspect.grade === 'A' ? '无异常，押金全额退回'
                 : data.rental.inspect.grade === 'B' ? '轻微污渍，扣清洁费 10 元'
                 : data.rental.inspect.grade === 'C' ? '有损伤，按折旧扣减押金' : '遗失或不可修复，扣除全部押金' }}
            </p>
            <p v-if="data.rental.inspect.note" class="t-xs t-muted" style="margin-top:6px">备注：{{ data.rental.inspect.note }}</p>
          </div>

          <p class="mono t-xs t-muted" style="text-align:center;margin:18px 0">租赁单号 {{ data.rental.rentalNo }}</p>
        </div>

        <div class="actionbar">
          <template v-if="canCancel">
            <button class="btn btn-ghost" style="flex:1" @click="doCancel">取消租赁</button>
          </template>
          <template v-else-if="canReturn">
            <button class="btn btn-ghost" style="flex:1" @click="renew">续租</button>
            <button class="btn btn-primary" style="flex:1" @click="doReturn">归还</button>
          </template>
          <template v-else>
            <button class="btn btn-ghost btn-block" @click="navigate('/rental')">再租一只</button>
          </template>
        </div>
      </template>
    </div>
  `
}
