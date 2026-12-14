import { ref, onMounted, computed } from 'vue'
import { navigate, back } from '../router.js'
import * as rental from '../api/rental.js'
import PillTabs from '../components/PillTabs.js'
import EmptyState from '../components/EmptyState.js'
import { fmt } from '../utils/time.js'
import { toast } from '../ui.js'

const STATUS = {
  PENDING_PAY: '待支付', PENDING_PICKUP: '待取货', IN_USE: '使用中', OVERDUE: '已逾期',
  RETURNING: '归还中', INSPECTING: '待质检', CLAIMING: '赔付中', COMPLETED: '已结算', CANCELED: '已取消'
}

const TABS = [
  { key: '', label: '全部' },
  { key: 'IN_USE', label: '进行中' },
  { key: 'RETURNING', label: '待归还' },
  { key: 'COMPLETED', label: '已结算' }
]

export default {
  name: 'RentalListPage',
  components: { PillTabs, EmptyState },
  setup() {
    const active = ref('')
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await rental.list({ status: active.value, pageSize: 40 })
        list.value = (r.list || []).map(x => ({
          ...x,
          statusText: STATUS[x.status] || x.status,
          endText: x.endAt ? fmt(x.endAt, 'MM-DD HH:mm') : '—',
          overdueDays: x.endAt && Date.now() > x.endAt ? Math.ceil((Date.now() - x.endAt) / 86400000) : 0,
          deposited: (x.amount.depositFen / 100).toFixed(2),
          refunded: ((x.depositRefund && x.depositRefund.amountFen) || 0) / 100
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, navigate, back }
  },
  template: `
    <div class="page">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/mine')">‹</button>
        <span class="title">我的租借</span>
        <div class="right"><button class="btn btn-sm btn-primary" @click="navigate('/rental')">去租</button></div>
      </header>

      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div v-if="loading" class="pad"><div class="sk" style="height:110px"></div></div>

      <div v-else-if="list.length" class="pad stack" style="padding-bottom:20px">
        <article v-for="x in list" :key="x.rentalNo" class="card" style="cursor:pointer" @click="navigate('/rental/record/' + x.rentalNo)">
          <div class="row-between">
            <span class="mono t-xs t-muted">{{ x.rentalNo }}</span>
            <span class="st" :class="x.status === 'OVERDUE' || x.status === 'CLAIMING' ? 'st-ABNORMAL' : 'st-COMPLETED'">{{ x.statusText }}</span>
          </div>

          <div class="li" style="margin-top:10px">
            <div class="li-thumb" style="background:var(--amber-100)">🧊</div>
            <div class="info">
              <div class="t">{{ x.items[0].spec }} × {{ x.items.length }} 件 · {{ x.days }} 天</div>
              <div class="s">到期 {{ x.endText }}</div>
            </div>
          </div>

          <div v-if="x.overdueDays > 0" class="notice error" style="margin-top:8px">
            <span class="ni">!</span><span>已逾期 {{ x.overdueDays }} 天 · 逾期费 ¥{{ (x.amount.overdueFen / 100).toFixed(2) }}</span>
          </div>

          <div class="row-between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line-soft)">
            <span class="t-xs t-muted">押金 ¥{{ x.deposited }}</span>
            <span v-if="x.depositRefund.state === 'DONE'" class="t-xs" style="color:var(--amber-700)">已退 ¥{{ x.refunded.toFixed(2) }}</span>
            <span v-else class="t-xs t-muted">归还后退回</span>
          </div>
        </article>
      </div>

      <EmptyState v-else icon="📦" text="还没租过东西">
        <button class="btn btn-primary" @click="navigate('/rental')">去租一只保温箱</button>
      </EmptyState>
    </div>
  `
}
