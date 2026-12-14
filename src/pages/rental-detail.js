import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as rental from '../api/rental.js'
import { rangeText, label } from '../utils/temp.js'
import Stepper from '../components/Stepper.js'
import { toast } from '../ui.js'

export default {
  name: 'RentalDetailPage',
  components: { Stepper },
  setup() {
    const type = route.params.type
    const stationId = route.query.stationId || 'S1'
    const loading = ref(true)
    const plan = ref(null)
    const stock = ref(0)
    const days = ref(1)

    const rent = computed(() => (plan.value ? plan.value.rentFenPerDay * days.value : 0))
    const deposit = computed(() => (plan.value ? plan.value.depositFen : 0))
    const total = computed(() => ((rent.value + deposit.value) / 100).toFixed(2))

    async function load() {
      try {
        const r = await rental.plans()
        plan.value = (r.list || []).filter(p => p.type === type)[0] || null
        const s = await rental.stock(stationId)
        stock.value = (s.list || []).filter(e => e.type === type).length
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    function go() {
      if (stock.value <= 0) return toast('这个取还点没货了')
      navigate('/rental/confirm?type=' + type + '&days=' + days.value + '&stationId=' + stationId)
    }

    onMounted(load)
    return { loading, plan, stock, days, rent, deposit, total, go, back, rangeText, label }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/rental')">‹</button>
        <span class="title">设备详情</span>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:200px;margin-top:8px"></div></div>

      <template v-else-if="plan">
        <div class="rd-hero" :class="'rd-' + plan.tempClass">
          <div class="rd-ico">{{ plan.type === 'ICE' ? '❄' : plan.type === 'BAG' ? '👜' : '🧊' }}</div>
          <div class="rd-name">{{ plan.name }}</div>
          <div class="rd-spec">{{ plan.spec }} · {{ label(plan.tempClass) }}</div>
        </div>

        <div class="pad" style="margin-top:-16px;position:relative">
          <div class="card">
            <div class="field"><span class="k">押金</span><span class="v" style="text-align:right">¥{{ (plan.depositFen / 100).toFixed(0) }} <span class="t-xs t-muted">归还后退</span></span></div>
            <div class="field"><span class="k">日租</span><span class="v" style="text-align:right">¥{{ (plan.rentFenPerDay / 100).toFixed(0) }} / 天</span></div>
            <div class="field"><span class="k">适用温区</span><span class="v" style="text-align:right">{{ rangeText(plan.tempClass) }}</span></div>
            <div class="field"><span class="k">可租数量</span><span class="v" style="text-align:right">{{ stock > 0 ? stock + ' 只' : '已租完' }}</span></div>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">租几天</span><span class="t-xs t-muted">最多 {{ plan.maxDays }} 天</span></div>
            <div class="row center gap-16" style="padding:6px 0">
              <Stepper v-model="days" :min="1" :max="plan.maxDays" />
              <span class="t-sm t-muted">今日取货，{{ days }} 天后到期</span>
            </div>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">费用</span></div>
            <div class="field"><span class="k">租金（{{ days }} 天）</span><span class="v" style="text-align:right">¥{{ (rent / 100).toFixed(2) }}</span></div>
            <div class="field"><span class="k">押金（可退）</span><span class="v" style="text-align:right">¥{{ (deposit / 100).toFixed(2) }}</span></div>
            <div class="field"><span class="k">小计</span><span class="v price" style="text-align:right;font-size:18px">¥{{ total }}</span></div>
          </div>

          <p class="t-xs t-muted" style="margin-top:12px;line-height:1.8">
            押金在归还验箱后原路退回，通常 3 个工作日内到账；箱子有损伤会按 A/B/C/D 等级扣减，
            C/D 级会先给照片与结论再扣款。
          </p>
        </div>

        <div class="actionbar">
          <div class="sum">
            <div class="t-xs t-muted">合计</div>
            <div class="price price-lg"><span class="sym">¥</span>{{ total }}</div>
          </div>
          <button class="btn btn-primary btn-lg" :class="{ 'is-disabled': stock <= 0 }" @click="go">去租</button>
        </div>
      </template>
    </div>
  `
}
