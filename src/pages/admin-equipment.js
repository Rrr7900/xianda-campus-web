import { ref, onMounted } from 'vue'
import * as admin from '../api/admin.js'
import PillTabs from '../components/PillTabs.js'
import { pickAction, promptText, toast } from '../ui.js'

const STATUS_TEXT = {
  IDLE: '可租', RESERVED: '已锁定', RENTED: '租出', INSPECT: '待质检',
  MAINT: '维修', RETIRED: '报废', LOST: '遗失'
}

const TABS = [
  { key: '', label: '全部' },
  { key: 'IDLE', label: '可租' },
  { key: 'RENTED', label: '租出' },
  { key: 'MAINT', label: '维修' }
]

export default {
  name: 'AdminEquipmentPage',
  components: { PillTabs },
  setup() {
    const active = ref('')
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await admin.equipmentList({ status: active.value || undefined })
        list.value = (r.list || []).map(e => ({ ...e, statusText: STATUS_TEXT[e.status] || e.status }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function retire(e) {
      const i = await pickAction('报废 ' + e.equipmentNo + '？', [{ label: '确认报废', danger: true }])
      if (i !== 0) return
      try { await admin.equipmentRetire(e.equipmentNo, '损坏报废'); load() } catch (err) {}
    }

    async function add() {
      const no = await promptText('新增设备', '设备号，EQ- 开头', '如 EQ-B05')
      if (!no) return
      if (!/^EQ-/.test(no)) return toast('设备号要以 EQ- 开头')
      try {
        await admin.equipmentSave({
          equipmentNo: no, type: 'BOX_M', spec: '30L', tempClass: 'COLD',
          stationId: 'S1', depositFen: 4000, rentFenPerDay: 400
        })
        toast('已新增')
        load()
      } catch (e) {}
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, retire, add }
  },
  template: `
    <div class="page">
      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div class="pad">
        <div class="row-between" style="margin-bottom:10px">
          <span class="t-sm t-muted">共 {{ list.length }} 台</span>
          <button class="btn btn-sm btn-primary" @click="add">新增设备</button>
        </div>

        <div v-if="loading" class="sk" style="height:80px"></div>

        <div v-else-if="list.length" class="admin-cards">
          <article v-for="e in list" :key="e._id" class="card">
            <div class="row-between">
              <div class="row gap-8">
                <strong class="mono" style="font-size:16px">{{ e.equipmentNo }}</strong>
                <span class="badge" :class="e.status === 'IDLE' ? 'badge-ok' : e.status === 'RENTED' ? 'badge-cold' : 'badge-grey'">{{ e.statusText }}</span>
              </div>
              <span class="t-xs t-muted">{{ e.stationId }}</span>
            </div>
            <div class="t-xs t-muted" style="margin-top:6px">
              {{ e.spec }} · 押金 ¥{{ (e.depositFen / 100).toFixed(0) }} · 日租 ¥{{ (e.rentFenPerDay / 100).toFixed(0) }} · 已租 {{ e.rentCount || 0 }} 次
              <span v-if="e.sensorNo"> · 探针 {{ e.sensorNo }}</span>
            </div>
            <div class="toolrow" style="margin-top:10px;justify-content:flex-end">
              <button v-if="e.status !== 'RETIRED' && e.status !== 'RENTED'" class="btn btn-sm btn-danger" @click="retire(e)">报废</button>
              <span v-if="e.status === 'RENTED'" class="t-xs t-muted">租用中不可报废</span>
            </div>
          </article>
        </div>

        <div v-else class="empty"><div class="ico">🧊</div><div class="txt">没有设备</div></div>
      </div>
    </div>
  `
}
