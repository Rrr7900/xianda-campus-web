import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as order from '../api/order.js'
import { fmt } from '../utils/time.js'
import PillTabs from '../components/PillTabs.js'
import EmptyState from '../components/EmptyState.js'
import { toast } from '../ui.js'

const TABS = [
  { key: '', label: '全部' },
  { key: 'paying', label: '待付款' },
  { key: 'doing', label: '进行中' },
  { key: 'done', label: '已完成' }
]

const STATUS = {
  PENDING_PAY: '待付款', PENDING_ACCEPT: '等待接单', ACCEPTED: '已接单', PICKING: '备货中',
  OUTBOUND: '已出库', DELIVERING: '配送中', DELIVERED: '已送达', COMPLETED: '已完成',
  CANCELED: '已取消', ABNORMAL: '配送异常', REFUNDED: '已退款', AFTERSALE: '售后中'
}

export default {
  name: 'OrdersPage',
  components: { PillTabs, EmptyState },
  setup() {
    const active = ref('')
    const loading = ref(true)
    const list = ref([])

    function tempBadge(t) {
      if (!t || t.max === null || t.max === undefined) return { text: '温度待采集', cls: 'badge badge-grey' }
      if (t.brokenChain || t.conclusion === 'BROKEN') return { text: '冷链断链', cls: 'badge badge-danger' }
      if (t.conclusion === 'RISK') return { text: '温度有波动', cls: 'badge badge-warn' }
      return { text: '冷链达标', cls: 'badge badge-ok' }
    }

    async function load() {
      loading.value = true
      try {
        const r = await order.list({ status: active.value, pageSize: 30 })
        list.value = (r.list || []).map(o => ({
          ...o,
          statusText: STATUS[o.status] || o.status,
          amountText: (o.amount.payableFen / 100).toFixed(2),
          timeText: fmt(o.createdAt, 'MM-DD HH:mm'),
          first: (o.items[0] || {}).title || '',
          count: (o.items || []).reduce((s, i) => s + i.qty, 0),
          badge: tempBadge(o.temp)
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function pay(o) {
      try {
        await order.pay.create(o.orderNo)
        navigate('/pay-result/' + o.orderNo + '?mock=1')
      } catch (e) {}
    }

    onMounted(load)
    return { tabs: TABS, active, loading, list, load, pay, navigate }
  },
  template: `
    <div class="page">
      <header class="topbar" style="position:static">
        <span class="title">我的订单</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="load">刷新</button></div>
      </header>

      <PillTabs :tabs="tabs" v-model="active" @update:model-value="load" />

      <div v-if="loading" class="pad"><div class="sk" style="height:120px"></div></div>

      <div v-else-if="list.length" class="pad stack" style="padding-bottom:20px">
        <article v-for="o in list" :key="o.orderNo" class="card" style="cursor:pointer" @click="navigate('/order/' + o.orderNo)">
          <div class="row-between">
            <span class="mono t-xs t-muted">{{ o.orderNo }}</span>
            <span class="st" :class="'st-' + o.status">{{ o.statusText }}</span>
          </div>

          <div class="li" style="margin-top:10px">
            <div class="li-thumb">{{ o.first.slice(0, 1) }}</div>
            <div class="info">
              <div class="t ellipsis">{{ o.first }}</div>
              <div class="s">共 {{ o.count }} 件 · {{ o.timeText }}</div>
            </div>
            <div class="r price price-md">¥{{ o.amountText }}</div>
          </div>

          <div class="row-between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line-soft)">
            <span :class="o.badge.cls">{{ o.badge.text }}</span>
            <div class="row gap-8">
              <span class="t-xs t-muted">{{ o.status === 'DELIVERED' ? '取件码在手' : '' }}</span>
              <button v-if="o.status === 'PENDING_PAY'" class="btn btn-sm btn-primary" @click.stop="pay(o)">去支付</button>
              <button v-else class="btn btn-sm btn-ghost" @click.stop="navigate('/order/' + o.orderNo)">查看</button>
            </div>
          </div>
        </article>
      </div>

      <EmptyState v-else icon="🧾" text="还没有订单">
        <button class="btn btn-primary" @click="navigate('/home')">去逛逛</button>
      </EmptyState>
    </div>
  `
}
