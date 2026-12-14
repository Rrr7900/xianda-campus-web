import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as rental from '../api/rental.js'
import { STATIONS } from '../utils/validate.js'
import { toast } from '../ui.js'

export default {
  name: 'RentalConfirmPage',
  setup() {
    const type = route.query.type || 'BOX_M'
    const days = Number(route.query.days) || 1
    const stationId = route.query.stationId || 'S1'
    const station = STATIONS.filter(s => s.id === stationId)[0]

    const loading = ref(true)
    const plan = ref(null)
    const agreed = ref(false)
    const submitting = ref(false)

    const rent = computed(() => (plan.value ? plan.value.rentFenPerDay * days : 0))
    const deposit = computed(() => (plan.value ? plan.value.depositFen : 0))
    const total = computed(() => ((rent.value + deposit.value) / 100).toFixed(2))

    async function load() {
      try {
        const r = await rental.plans()
        plan.value = (r.list || []).filter(p => p.type === type)[0] || null
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function submit() {
      if (!agreed.value) return toast('先勾选租赁规则')
      if (submitting.value) return
      submitting.value = true
      try {
        const r = await rental.create({ items: [{ type, qty: 1 }], days, stationId })
        toast(r.pickupCode ? '已支付，凭码取货' : '已创建')
        setTimeout(() => navigate('/rental/record/' + r.rentalNo, { replace: true }), 500)
      } catch (e) {
        submitting.value = false
      }
    }

    onMounted(load)
    return { loading, plan, days, station, agreed, submitting, rent, deposit, total, submit, back }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/rental')">‹</button>
        <span class="title">确认租赁</span>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:160px;margin-top:8px"></div></div>

      <div v-else-if="plan" class="pad" style="padding-top:10px">
        <div class="card">
          <div class="row-between">
            <div class="row gap-12">
              <div class="eico" :class="'eico-' + plan.tempClass">{{ plan.type === 'ICE' ? '❄' : plan.type === 'BAG' ? '👜' : '🧊' }}</div>
              <div>
                <div class="t-strong">{{ plan.name }}</div>
                <div class="t-xs t-muted">{{ plan.spec }} · {{ days }} 天</div>
              </div>
            </div>
            <div class="price price-md">¥{{ total }}</div>
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="field"><span class="k">取还点</span><span class="v" style="text-align:right">{{ station ? station.name : stationId }}</span></div>
          <div class="field"><span class="k">租期</span><span class="v" style="text-align:right">今日起 {{ days }} 天</span></div>
          <div class="field"><span class="k">租金</span><span class="v" style="text-align:right">¥{{ (rent / 100).toFixed(2) }}</span></div>
          <div class="field"><span class="k">押金</span><span class="v" style="text-align:right">¥{{ (deposit / 100).toFixed(2) }}</span></div>
          <div class="field"><span class="k">合计支付</span><span class="v price" style="text-align:right;font-size:19px">¥{{ total }}</span></div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="card-head"><span class="t">租赁与赔付规则</span></div>
          <ul class="termlist">
            <li>押金在归还验箱后原路退回，3 个工作日内到账</li>
            <li>逾期按日租 1.5 倍计费，封顶等于押金</li>
            <li>质检 A 无损、B 收清洁费 10 元、C 按折旧扣、D 全扣押金</li>
            <li>归还后 2 小时未质检，系统按 A 级自动结算</li>
          </ul>
          <label class="agree">
            <input type="checkbox" v-model="agreed" />
            <span class="t-sm">我已阅读并同意以上规则</span>
          </label>
        </div>
      </div>

      <div class="actionbar">
        <div class="sum">
          <div class="t-xs t-muted">合计</div>
          <div class="price price-lg"><span class="sym">¥</span>{{ total }}</div>
        </div>
        <button class="btn btn-primary btn-lg" :class="{ 'is-disabled': !agreed || submitting }" @click="submit">
          {{ submitting ? '提交中…' : '确认支付' }}
        </button>
      </div>
    </div>
  `
}
