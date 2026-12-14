import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import { store } from '../store.js'
import * as catalog from '../api/catalog.js'
import * as order from '../api/order.js'
import TempBadge from '../components/TempBadge.js'
import Stepper from '../components/Stepper.js'
import { text as tempText, rangeText, label, level } from '../utils/temp.js'
import { fmt } from '../utils/time.js'
import { toast } from '../ui.js'

export default {
  name: 'ProductPage',
  components: { TempBadge, Stepper },
  setup() {
    const loading = ref(true)
    const product = ref(null)
    const trace = ref(null)
    const tempNow = ref(null)
    const qty = ref(1)

    const price = computed(() => (product.value ? (product.value.priceFen / 100).toFixed(2) : '0.00'))
    const daysLeft = computed(() => {
      const p = product.value
      return p && p.expireAt ? Math.max(0, Math.ceil((p.expireAt - Date.now()) / 86400000)) : 0
    })
    const expireText = computed(() => (product.value && product.value.expireAt ? fmt(product.value.expireAt, 'YYYY-MM-DD') : '—'))
    const tempLevel = computed(() => (tempNow.value === null ? 'ok' : level(tempNow.value, product.value.tempClass)))
    const maxQty = computed(() => Math.max(1, (product.value && product.value.stock) || 1))

    async function load() {
      try {
        const r = await catalog.detail(route.params.id)
        product.value = r.product
        trace.value = r.trace
        tempNow.value = r.tempNow
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function addCart() {
      try {
        const r = await order.cart.add(route.params.id, qty.value)
        store.cartCount = r.count || 0
        toast('已加入购物车')
      } catch (e) {}
    }

    function buyNow() {
      navigate('/order-confirm?buy=' + route.params.id + '&qty=' + qty.value)
    }

    onMounted(load)
    return {
      loading, product, trace, tempNow, qty, price, daysLeft, expireText, tempLevel, maxQty,
      addCart, buyNow, navigate, back, tempText, rangeText, label
    }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/home')">‹</button>
        <span class="title">商品详情</span>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:260px;margin-top:8px"></div></div>

      <template v-else-if="product">
        <div class="p-hero" :class="'p-hero-' + product.tempClass">
          <span class="p-ph">{{ product.title.slice(0, 1) }}</span>
          <span class="p-badge"><TempBadge :temp-class="product.tempClass" /></span>
        </div>

        <div class="pad" style="margin-top:-18px;position:relative">
          <div class="card">
            <div class="row-between">
              <span class="price price-lg"><span class="sym">¥</span>{{ price }}</span>
              <span class="t-xs t-muted">{{ product.spec }} / {{ product.unit }}</span>
            </div>
            <h1 class="t-h2" style="margin-top:6px">{{ product.title }}</h1>
            <div class="row gap-8 wrap" style="margin-top:8px">
              <span class="badge badge-line">库存 {{ product.stock }}</span>
              <span class="badge badge-line">已售 {{ product.sales }}</span>
              <span v-if="daysLeft <= 2" class="badge badge-warn">剩 {{ daysLeft }} 天</span>
            </div>
          </div>

          <!-- 冷链信息：这一块是与其他商城最大的差别 -->
          <div class="card" style="margin-top:12px">
            <div class="card-head">
              <span class="t">冷链信息</span>
              <span class="badge" :class="tempNow === null ? 'badge-grey' : (tempLevel === 'ok' ? 'badge-ok' : 'badge-danger')">
                {{ tempNow === null ? '待采集' : (tempLevel === 'ok' ? '温度正常' : '温度异常') }}
              </span>
            </div>
            <div class="field"><span class="k">当前箱温</span>
              <span class="v t-strong" :style="{ color: tempLevel === 'ok' ? 'var(--brick-600)' : 'var(--brick-500)' }">
                {{ tempText(tempNow) }}
              </span>
            </div>
            <div class="field"><span class="k">储存要求</span>
              <span class="v">{{ (trace && trace.storageTempText) || rangeText(product.tempClass) }}（{{ label(product.tempClass) }}）</span>
            </div>
            <div class="field"><span class="k">产地</span><span class="v">{{ (trace && trace.origin) || '—' }}</span></div>
            <div class="field"><span class="k">保质期</span><span class="v">{{ (trace && trace.shelfLifeDays) || 0 }} 天 · 至 {{ expireText }}</span></div>
            <div class="field"><span class="k">批次号</span><span class="v mono">{{ (trace && trace.batchNo) || '—' }}</span></div>
          </div>

          <div class="card" style="margin-top:12px">
            <div class="card-head"><span class="t">配送说明</span></div>
            <p class="t-sm t-ink2" style="line-height:1.8">
              下单后按预约时段拼单配送，骑手用保温箱 + 温度探针全程记录；
              到楼下后凭取件码取货，签收后可查看这条订单的完整温度曲线。
            </p>
          </div>
        </div>

        <div class="actionbar">
          <button class="btn btn-ghost" style="width:46px;padding:0;font-size:18px;flex:none" @click="navigate('/cart')" aria-label="购物车">🛒</button>
          <Stepper v-model="qty" :min="1" :max="maxQty" />
          <button class="btn btn-ghost" style="flex:1" @click="addCart">加入购物车</button>
          <button class="btn btn-primary" style="flex:1" :class="{ 'is-disabled': product.stock <= 0 }" @click="buyNow">立即购买</button>
        </div>
      </template>
    </div>
  `
}
