import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import { store, refreshSession, isRider } from '../store.js'
import * as delivery from '../api/delivery.js'
import TempBadge from '../components/TempBadge.js'
import EmptyState from '../components/EmptyState.js'
import { toast, pickAction } from '../ui.js'

export default {
  name: 'RiderHallPage',
  components: { TempBadge, EmptyState },
  setup() {
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await delivery.hall()
        list.value = r.list || []
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function accept(t) {
      const i = await pickAction('接这一趟？', [{ label: '共 ' + t.orderCount + ' 单，接单后尽快取货' }])
      if (i !== 0) return
      try {
        await delivery.accept(t.taskNo)
        toast('已接单')
        navigate('/rider/task/' + t.taskNo)
      } catch (e) {}
    }

    async function becomeRider() {
      const i = await pickAction('认证兼职配送员', [{ label: '去认证' }])
      if (i !== 0) return
      navigate('/mine')
      toast('到「我的」点认证')
    }

    onMounted(load)
    return { loading, list, load, accept, becomeRider, navigate, isRider, store }
  },
  template: `
    <div class="page">
      <section class="hero" style="border-radius:0 0 16px 16px">
        <div class="row-between">
          <div>
            <div class="t1">接单大厅</div>
            <div class="t2">{{ isRider() ? '在线 · 按单结算' : '未认证配送员' }}</div>
          </div>
          <span class="badge" style="background:rgba(255,246,241,.18);color:#FFF6F1">在线</span>
        </div>
        <div class="statrow" style="margin-top:14px">
          <div class="stat"><div class="n">{{ list.length }}</div><div class="l">可接任务</div></div>
          <div class="stat"><div class="n">{{ list.reduce((s, t) => s + t.orderCount, 0) }}</div><div class="l">待送件数</div></div>
          <div class="stat"><div class="n">{{ list.length ? list[0].distance : '—' }}</div><div class="l">最近距离(百米)</div></div>
        </div>
      </section>

      <div v-if="!isRider()" class="pad">
        <EmptyState icon="🚚" title="还没认证" text="认证后即可接单">
          <button class="btn btn-primary" @click="becomeRider">去认证</button>
        </EmptyState>
      </div>

      <div v-else-if="loading" class="pad"><div class="sk" style="height:110px;margin-top:12px"></div></div>

      <div v-else-if="list.length" class="pad stack" style="padding-top:14px;padding-bottom:20px">
        <article v-for="t in list" :key="t.taskNo" class="card">
          <div class="row-between">
            <div class="row gap-8">
              <strong style="font-size:19px">{{ t.orderCount }} 单</strong>
              <TempBadge :temp-class="t.tempClass" />
            </div>
            <span class="t-xs t-muted">{{ t.distance }} 百米</span>
          </div>

          <div class="row gap-8" style="margin-top:8px">
            <span class="t-strong">{{ t.building }}</span>
            <span class="t-xs t-muted">· {{ t.slot }}</span>
          </div>
          <div class="t-xs t-muted" style="margin-top:2px">
            路线 {{ (t.nodeSeq || []).length > 2 ? (t.nodeSeq || []).join(' → ') : '直达 ' + t.building }}
          </div>

          <div class="row gap-8" style="margin-top:12px;justify-content:flex-end">
            <button class="btn btn-sm btn-ghost" @click="navigate('/rider/task/' + t.taskNo)">看看</button>
            <button class="btn btn-sm btn-primary" @click="accept(t)">接单</button>
          </div>
        </article>
      </div>

      <EmptyState v-else icon="❄" text="暂时没有待接的单" />
    </div>
  `
}
