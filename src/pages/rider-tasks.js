import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as delivery from '../api/delivery.js'
import EmptyState from '../components/EmptyState.js'
import { toast } from '../ui.js'

const NEXT = { startPicking: '开始备货', outbound: '出库', deliver: '送达' }
const STATUS = { ACCEPTED: '已接单', PICKING: '备货中', PICKED: '已取货', DELIVERED: '已送达', PENDING: '待接单' }

export default {
  name: 'RiderTasksPage',
  components: { EmptyState },
  setup() {
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await delivery.myTasks()
        list.value = (r.list || []).map(t => ({
          ...t,
          actionText: NEXT[t.nextAction] || '处理',
          statusText: STATUS[t.status] || t.status
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    onMounted(load)
    return { loading, list, load, navigate }
  },
  template: `
    <div class="page">
      <header class="topbar" style="position:static">
        <span class="title">我的任务</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="load">刷新</button></div>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:100px;margin-top:10px"></div></div>

      <div v-else-if="list.length" class="pad stack" style="padding-top:12px;padding-bottom:20px">
        <article v-for="t in list" :key="t.taskNo" class="card">
          <div class="row-between">
            <span class="mono t-xs t-muted">{{ t.taskNo }}</span>
            <span class="st" :class="'st-' + t.status">{{ t.statusText }}</span>
          </div>
          <div class="row gap-8" style="margin-top:8px">
            <strong>{{ t.building }}</strong>
            <span class="t-xs t-muted">{{ t.orderCount }} 单 · {{ t.orderCount }} 件</span>
          </div>
          <div class="row gap-8" style="margin-top:12px;justify-content:flex-end">
            <button class="btn btn-sm btn-ghost" @click="navigate('/rider/task/' + t.taskNo)">详情</button>
            <button class="btn btn-sm btn-primary" @click="navigate('/rider/task/' + t.taskNo)">{{ t.actionText }}</button>
          </div>
        </article>
      </div>

      <EmptyState v-else icon="📋" text="手上没有任务">
        <button class="btn btn-primary" @click="navigate('/rider')">去接单</button>
      </EmptyState>
    </div>
  `
}
