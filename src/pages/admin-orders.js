import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as admin from '../api/admin.js'
import { fmt } from '../utils/time.js'
import PillTabs from '../components/PillTabs.js'
import { pickAction, toast } from '../ui.js'

const TABS = [
  { key: '', label: '全部' },
  { key: 'PENDING_ACCEPT', label: '待接单' },
  { key: 'DELIVERING', label: '配送中' },
  { key: 'ABNORMAL', label: '异常' },
  { key: 'DELIVERED', label: '已送达' }
]

const STATUS = {
  PENDING_PAY: '待付款', PENDING_ACCEPT: '待接单', ACCEPTED: '已接单', PICKING: '备货中',
  OUTBOUND: '已出库', DELIVERING: '配送中', DELIVERED: '已送达', COMPLETED: '已完成',
  CANCELED: '已取消', ABNORMAL: '配送异常', REFUNDED: '已退款', AFTERSALE: '售后中'
}

export default {
  name: 'AdminOrdersPage',
  components: { PillTabs },
  setup() {
    const active = ref('')
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await admin.orders({ status: active.value || undefined, pageSize: 100 })
        list.value = (r.list || []).map(o => ({
          ...o,
          statusText: STATUS[o.status] || o.status,
          amountText: (o.amount.payableFen / 100).toFixed(2),
          timeText: fmt(o.createdAt, 'MM-DD HH:mm')
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function refund(o) {
      const i = await pickAction('对 ' + o.orderNo + ' 退款？', [{ label: '确认退款', danger: true }])
      if (i !== 0) return
      try { await admin.refund(o.orderNo, '运营退款'); toast('已退款'); load() } catch (e) {}
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, refund, navigate }
  },
  template: `
    <div class="page">
      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div class="pad">
        <div v-if="loading" class="sk" style="height:80px"></div>

        <div v-else-if="list.length" class="admin-cards">
          <article v-for="o in list" :key="o.orderNo" class="card">
            <div class="row-between">
              <span class="mono t-xs t-muted">{{ o.orderNo }}</span>
              <span class="st" :class="'st-' + o.status">{{ o.statusText }}</span>
            </div>
            <div class="row-between" style="margin-top:8px">
              <div>
                <div class="t-strong">{{ o.address.buildingId }} {{ o.address.room }}</div>
                <div class="t-xs t-muted">{{ o.address.contact }} {{ o.address.phone }} · {{ o.timeText }}</div>
              </div>
              <span class="price price-md">¥{{ o.amountText }}</span>
            </div>
            <div class="toolrow" style="margin-top:10px;justify-content:flex-end">
              <button class="btn btn-sm btn-ghost" @click="navigate('/order/' + o.orderNo)">详情</button>
              <button v-if="o.status === 'ABNORMAL'" class="btn btn-sm btn-danger" @click="refund(o)">退款</button>
            </div>
          </article>
        </div>

        <div v-else class="empty"><div class="ico">🧾</div><div class="txt">这个状态下没有订单</div></div>
      </div>
    </div>
  `
}
