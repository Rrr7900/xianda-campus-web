import { ref, onMounted } from 'vue'
import * as admin from '../api/admin.js'
import * as rentalApi from '../api/rental.js'
import { fmt } from '../utils/time.js'
import PillTabs from '../components/PillTabs.js'
import { pickAction, promptText, toast } from '../ui.js'

const TABS = [
  { key: '', label: '全部' },
  { key: 'PENDING_PICKUP', label: '待取货' },
  { key: 'IN_USE', label: '使用中' },
  { key: 'RETURNING', label: '待收件' },
  { key: 'INSPECTING', label: '待质检' }
]

const STATUS = {
  PENDING_PAY: '待支付', PENDING_PICKUP: '待取货', IN_USE: '使用中', OVERDUE: '已逾期',
  RETURNING: '归还中', INSPECTING: '待质检', CLAIMING: '赔付中', COMPLETED: '已结算', CANCELED: '已取消'
}

export default {
  name: 'AdminRentalsPage',
  components: { PillTabs },
  setup() {
    const active = ref('')
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await admin.rentals({ status: active.value || undefined, pageSize: 100 })
        list.value = (r.list || []).map(x => ({
          ...x,
          statusText: STATUS[x.status] || x.status,
          endText: x.endAt ? fmt(x.endAt, 'MM-DD HH:mm') : '—',
          devices: (x.items || []).map(i => i.equipmentNo).join('、')
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    /** 取货 / 收件：一个输入框 + 回车，不用点进详情 */
    async function verify(x, type) {
      const code = await promptText(type === 'pickup' ? '输入取货码' : '输入归还码', '6 位数字')
      if (!code) return
      if (!/^\d{6}$/.test(code)) return toast('请输入 6 位数字')
      try {
        if (type === 'pickup') await rentalApi.pickup(x.rentalNo, code)
        else await rentalApi.confirmReturn(x.rentalNo, code)
        toast('已核销')
        load()
      } catch (e) {}
    }

    async function inspect(x) {
      const i = await pickAction('质检定级', [
        { label: 'A 无损（全额退）' },
        { label: 'B 需清洁（扣 10 元）' },
        { label: 'C 有损伤（按折旧扣）' },
        { label: 'D 遗失（全扣押金）', danger: true }
      ])
      if (i < 0) return
      const grade = ['A', 'B', 'C', 'D'][i]
      try {
        const res = await rentalApi.inspect({
          rentalNo: x.rentalNo, grade,
          photos: grade === 'A' ? [] : ['inspect/' + x.rentalNo + '.jpg'],
          note: grade === 'A' ? '外观完好' : '站点验箱结果'
        })
        const r = pickAction('质检完成：退 ¥' + ((res.refundFen || 0) / 100).toFixed(2) + '，扣 ¥' + ((res.claimFen || 0) / 100).toFixed(2), [{ label: '知道了' }])
        await r
        load()
      } catch (e) {}
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, verify, inspect }
  },
  template: `
    <div class="page">
      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div class="pad">
        <div v-if="loading" class="sk" style="height:80px"></div>

        <div v-else-if="list.length" class="admin-cards">
          <article v-for="x in list" :key="x.rentalNo" class="card">
            <div class="row-between">
              <span class="mono t-xs t-muted">{{ x.rentalNo }}</span>
              <span class="st" :class="x.overdueDays > 0 ? 'st-ABNORMAL' : 'st-COMPLETED'">{{ x.statusText }}</span>
            </div>

            <div class="row-between" style="margin-top:8px">
              <div>
                <div class="t-strong">{{ x.devices }}</div>
                <div class="t-xs t-muted">到期 {{ x.endText }} · 押金 ¥{{ (x.amount.depositFen / 100).toFixed(2) }}</div>
              </div>
              <span v-if="x.overdueDays > 0" class="badge badge-danger">逾期 {{ x.overdueDays }} 天</span>
            </div>

            <div class="toolrow" style="margin-top:10px;justify-content:flex-end">
              <button v-if="x.status === 'PENDING_PICKUP'" class="btn btn-sm btn-primary" @click="verify(x, 'pickup')">取货核销</button>
              <button v-if="x.status === 'RETURNING'" class="btn btn-sm btn-primary" @click="verify(x, 'return')">收件</button>
              <button v-if="x.status === 'INSPECTING'" class="btn btn-sm btn-accent" @click="inspect(x)">录质检</button>
              <span v-if="x.status === 'CLAIMING'" class="badge badge-warn">待赔付复核</span>
            </div>
          </article>
        </div>

        <div v-else class="empty"><div class="ico">📦</div><div class="txt">这个状态下没有租赁单</div></div>
      </div>
    </div>
  `
}
