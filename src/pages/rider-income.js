import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as delivery from '../api/delivery.js'
import { fmt } from '../utils/time.js'
import { toast } from '../ui.js'

export default {
  name: 'RiderIncomePage',
  setup() {
    const month = ref('')
    const loading = ref(true)
    const total = ref('0.00')
    const count = ref(0)
    const list = ref([])

    async function load() {
      try {
        const d = new Date()
        month.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
        const r = await delivery.income(month.value)
        total.value = (r.totalFen / 100).toFixed(2)
        count.value = r.orderCount
        list.value = (r.list || []).map(x => ({ ...x, atText: fmt(x.at, 'MM-DD HH:mm'), amountText: (x.amountFen / 100).toFixed(2) }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    onMounted(load)
    return { month, loading, total, count, list, navigate }
  },
  template: `
    <div class="page">
      <section class="hero" style="border-radius:0 0 16px 16px">
        <div class="t2">{{ month }}</div>
        <div style="font-size:34px;font-weight:700;margin-top:4px">¥{{ total }}</div>
        <div class="t2">已送达 {{ count }} 单 · 每单基础 2.5 元 + 楼层加价</div>
      </section>

      <div v-if="loading" class="pad"><div class="sk" style="height:100px;margin-top:12px"></div></div>

      <div v-else-if="list.length" class="pad" style="margin-top:-14px;position:relative">
        <div class="card">
          <div class="card-head"><span class="t">结算明细</span></div>
          <div v-for="x in list" :key="x.taskNo" class="row-between" style="padding:9px 0;border-bottom:1px solid var(--line-soft)">
            <div>
              <div class="t-sm">{{ x.taskNo }}</div>
              <div class="t-xs t-muted">{{ x.atText }} · {{ x.orderCount }} 单</div>
            </div>
            <span class="t-strong">¥{{ x.amountText }}</span>
          </div>
        </div>
      </div>

      <div v-else class="empty"><div class="ico">💰</div><div class="txt">本月还没有送达记录</div></div>
    </div>
  `
}
