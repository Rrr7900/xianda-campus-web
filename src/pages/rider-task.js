import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as delivery from '../api/delivery.js'
import StatusTimeline from '../components/StatusTimeline.js'
import { pickAction, promptText, toast } from '../ui.js'

export default {
  name: 'RiderTaskPage',
  components: { StatusTimeline },
  setup() {
    const taskNo = route.params.taskNo
    const loading = ref(true)
    const data = ref(null)
    const busy = ref(false)

    const task = computed(() => (data.value ? data.value.task : null))
    const steps = computed(() => {
      const t = task.value
      if (!t) return []
      return [
        { key: 'ACCEPTED', label: '接单', done: !!t.acceptedAt || t.status !== 'PENDING' },
        { key: 'PICKING', label: '备货装箱', done: ['PICKING', 'OUTBOUND', 'PICKED', 'DELIVERED'].indexOf(t.status) >= 0 },
        { key: 'PICKED', label: '扫码取货', done: ['PICKED', 'DELIVERED'].indexOf(t.status) >= 0 },
        { key: 'DELIVERED', label: '送达', done: t.status === 'DELIVERED' }
      ]
    })

    async function load() {
      try {
        data.value = await delivery.taskDetail(taskNo)
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function bindBox() {
      const boxes = (data.value && data.value.boxes) || []
      if (!boxes.length) return toast('没有可用的保温箱')
      const idx = await pickAction('选择保温箱', boxes.map(b => ({
        label: b.boxNo + '（' + (b.tempClass === 'FROZEN' ? '冷冻' : '冷藏') + '）'
      })))
      if (idx < 0) return
      const b = boxes[idx]
      try {
        await delivery.bindBox(taskNo, b.boxNo, b.sensorNo)
        toast('已绑定 ' + b.boxNo)
        load()
      } catch (e) {}
    }

    async function act(fn, okText) {
      if (busy.value) return
      busy.value = true
      try { await fn(); toast(okText || '已完成'); load() } catch (e) {} finally { busy.value = false }
    }

    function start() { act(() => delivery.startPicking(task.value.taskNo), '开始备货') }
    function shipOut() { act(() => delivery.outbound(task.value.taskNo), '已出库') }

    async function pickup() {
      const code = await promptText('扫码取货', '扫不了就手输单号或任务号', '直接点确定也可核销')
      if (code === null) return
      act(() => delivery.pickup(taskNo, code || ''), '取货成功')
    }

    async function deliver() {
      const i = await pickAction('确认送达', [{ label: '送达并生成取件码' }])
      if (i !== 0) return
      act(() => delivery.deliver(taskNo, 'face', ''), '已送达')
    }

    async function abnormal() {
      const i = await pickAction('上报异常', [
        { label: '温度异常' }, { label: '超时' }, { label: '包装破损' }, { label: '地址有问题' }
      ])
      if (i < 0) return
      const types = ['TEMP', 'TIMEOUT', 'DAMAGE', 'ADDRESS']
      act(() => delivery.abnormal(taskNo, types[i], ''), '已上报')
    }

    onMounted(load)
    return { loading, data, task, steps, busy, bindBox, pickup, deliver, abnormal, act, start, shipOut, load, navigate, back }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/rider/tasks')">‹</button>
        <span class="title">任务详情</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="load">刷新</button></div>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:180px;margin-top:8px"></div></div>

      <template v-else-if="data">
        <section class="hero" style="border-radius:0 0 16px 16px">
          <div class="t1">{{ task.building }} · {{ data.orders.length }} 单</div>
          <div class="t2">{{ task.slot }} · 路线 {{ (task.nodeSeq || []).join(' → ') }}</div>
        </section>

        <div class="pad" style="margin-top:-16px;position:relative">
          <div class="card">
            <div class="card-head"><span class="t">进度</span><span class="badge badge-line">{{ task.status }}</span></div>
            <StatusTimeline :steps="steps" />
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head">
              <span class="t">保温箱与探针</span>
              <span class="badge" :class="task.boxId ? 'badge-ok' : 'badge-warn'">{{ task.boxId || '未绑定' }}</span>
            </div>
            <div class="field"><span class="k">保温箱</span>
              <button class="btn btn-sm btn-ghost" style="margin-left:auto" @click="bindBox">选择</button>
            </div>
            <p class="t-xs t-muted" style="margin-top:6px">
              探针 {{ task.sensorNo || '—' }}（出库前会自动查一次温度，越界不让发车）
            </p>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">这一趟的单</span></div>
            <div v-for="o in data.orders" :key="o.orderNo" style="padding:8px 0;border-bottom:1px solid var(--line-soft)">
              <div class="row-between">
                <strong>{{ o.building }} {{ o.room }}</strong>
                <span class="mono t-xs t-muted">{{ o.orderNo }}</span>
              </div>
              <div class="t-xs t-muted" style="margin-top:2px">{{ o.items.join('、') }}</div>
              <div v-if="o.remark" class="badge badge-warn" style="margin-top:6px">备注：{{ o.remark }}</div>
            </div>
          </div>

          <div class="row gap-8" style="margin-top:12px">
            <button class="btn btn-ghost btn-block" @click="abnormal">上报异常</button>
            <button class="btn btn-ghost btn-block" @click="navigate('/rider/report/' + task.taskNo)">报温度</button>
          </div>
        </div>

        <div class="actionbar">
          <button v-if="task.status === 'ACCEPTED'" class="btn btn-primary btn-lg btn-block"
                  @click="start">开始备货装箱</button>
          <button v-else-if="task.status === 'PICKING'" class="btn btn-primary btn-lg btn-block"
                  @click="shipOut">出库</button>
          <button v-else-if="task.status === 'OUTBOUND'" class="btn btn-primary btn-lg btn-block" @click="pickup">扫码取货</button>
          <button v-else-if="task.status === 'PICKED'" class="btn btn-primary btn-lg btn-block" @click="deliver">确认送达</button>
          <button v-else class="btn btn-ghost btn-lg btn-block" @click="navigate('/rider/tasks')">返回任务列表</button>
        </div>
      </template>
    </div>
  `
}
