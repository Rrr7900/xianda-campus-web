import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as admin from '../api/admin.js'
import { fmt } from '../utils/time.js'
import PillTabs from '../components/PillTabs.js'
import { pickAction, toast } from '../ui.js'

const TABS = [
  { key: 'open', label: '待处理' },
  { key: '', label: '全部' }
]

export default {
  name: 'AdminAlarmsPage',
  components: { PillTabs },
  setup() {
    const active = ref('open')
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await admin.alarms({ status: active.value || undefined })
        list.value = (r.list || []).map(a => ({
          ...a,
          atText: fmt(a.startedAt, 'MM-DD HH:mm'),
          levelText: a.level >= 3 ? 'L3 断链' : a.level === 2 ? 'L2 拦截' : 'L1 提醒'
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function handle(a) {
      const i = await pickAction(a.orderNo, [{ label: '确认并记录' }, { label: '忽略（误报）' }])
      if (i < 0) return
      try {
        await admin.handleAlarm(a._id, i === 0 ? 'confirm' : 'dismiss', i === 0 ? '已处理' : '误报')
        load()
      } catch (e) {}
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, handle, navigate }
  },
  template: `
    <div class="page">
      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div class="pad">
        <div v-if="loading" class="sk" style="height:80px"></div>

        <div v-else-if="list.length" class="admin-cards">
          <article v-for="a in list" :key="a._id" class="card" style="border-left:4px solid var(--brick-500)">
            <div class="row-between">
              <span class="t-strong" style="color:var(--brick-600)">{{ a.levelText }}</span>
              <span class="t-xs t-muted">{{ a.atText }}</span>
            </div>
            <div class="mono t-xs" style="margin-top:6px;cursor:pointer" @click="navigate('/order/' + a.orderNo)">{{ a.orderNo }} ›</div>
            <div class="t-xs t-muted" style="margin-top:4px">
              规则：{{ a.rule }} · 最大偏差 {{ (a.deviation / 10).toFixed(1) }}℃ · 累计 {{ a.minutes }} 分钟
            </div>
            <div class="toolrow" style="margin-top:10px;justify-content:flex-end">
              <button class="btn btn-sm btn-primary" @click="handle(a)">处理</button>
            </div>
          </article>
        </div>

        <div v-else class="empty"><div class="ico">✅</div><div class="txt">没有待处理的告警</div></div>
      </div>
    </div>
  `
}
