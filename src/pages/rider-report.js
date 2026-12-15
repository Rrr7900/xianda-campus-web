import { ref, onMounted } from 'vue'
import { route, navigate, back } from '../router.js'
import * as delivery from '../api/delivery.js'
import { pickAction, toast } from '../ui.js'

const QUICK = ['4.0', '6.0', '12.0', '-18.0']

export default {
  name: 'RiderReportPage',
  setup() {
    const taskNo = route.params.taskNo
    const value = ref('4.0')
    const submitting = ref(false)
    const result = ref(null)

    function step(d) {
      const n = Math.round(Number(value.value) * 10) + d
      value.value = (n / 10).toFixed(1)
      result.value = null
    }

    async function submit() {
      const v = Number(value.value)
      if (!isFinite(v)) return toast('温度格式不对')
      if (submitting.value) return
      submitting.value = true
      try {
        const r = await delivery.reportTemp(taskNo, Math.round(v * 10), 'manual')
        result.value = r.judge
        if (r.judge.level >= 2) {
          toast('已越界，告警已发出')
        } else if (r.judge.inBase === false) {
          toast('已越界，已记录')
        } else {
          toast('已记录')
        }
      } catch (e) {
        toast(e.message)
      } finally {
        submitting.value = false
      }
    }

    async function quick(v) {
      value.value = v
      await submit()
    }

    onMounted(() => {})

    return { taskNo, value, quick, QUICK, step, submit, submitting, result, back, navigate }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/rider/tasks')">‹</button>
        <span class="title">温度上报</span>
      </header>

      <div class="pad" style="padding-top:12px">
        <div class="card">
          <p class="t-xs t-muted" style="text-align:center">箱内温度</p>
          <div class="bignum">
            <input class="val" v-model="value" type="text" inputmode="decimal" style="text-align:center;width:60%" @input="result = null" />
            <span class="unit">℃</span>
          </div>

          <div class="row center gap-12" style="margin-top:8px">
            <button class="btn btn-sm btn-ghost" @click="step(-1)">− 0.1</button>
            <button class="btn btn-sm btn-ghost" @click="step(1)">+ 0.1</button>
          </div>

          <div class="quickrow">
            <button v-for="q in QUICK" :key="q" class="chip" @click="quick(q)">{{ q }}℃</button>
          </div>
        </div>

        <div v-if="result" class="card" style="margin-top:12px"
             :style="{ background: result.level >= 2 ? 'var(--brick-100)' : (result.inBase === false || result.level === 1) ? 'var(--amber-100)' : 'var(--amber-50)' }">
          <div class="t-strong">
            {{ result.level >= 2 ? '已越界，触发告警'
               : result.inBase === false ? '已越界，已记录（连续 10 分钟触发告警）'
               : result.level === 1 ? '轻微越界，已记录'
               : '温度正常，已记录' }}
          </div>
          <div class="t-xs t-ink2" style="margin-top:4px">
            基线 {{ (result.base[0] / 10).toFixed(0) }} ~ {{ (result.base[1] / 10).toFixed(0) }}℃ · 本单结论 {{ result.conclusion }}
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="card-head"><span class="t">为什么必须报</span></div>
          <p class="t-sm t-ink2" style="line-height:1.8">
            这条温度会进订单的温度曲线，是用户签收后判断「冷链有没有断」的唯一依据。
            越界 10 分钟以上会触发告警并通知用户，发货前越界则不让出库。
          </p>
        </div>
      </div>

      <div class="actionbar">
        <button class="btn btn-primary btn-lg btn-block" :class="{ 'is-disabled': submitting }" @click="submit">
          {{ submitting ? '上报中…' : '上报温度' }}
        </button>
      </div>
    </div>
  `
}
