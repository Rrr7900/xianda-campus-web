import { ref, computed, onMounted } from 'vue'
import { navigate } from '../router.js'
import { store, refreshCartBadge } from '../store.js'
import * as order from '../api/order.js'
import { validateCart } from '../utils/validate.js'
import Stepper from '../components/Stepper.js'
import TempBadge from '../components/TempBadge.js'
import { toast, pickAction } from '../ui.js'

export default {
  name: 'CartPage',
  components: { Stepper, TempBadge },
  setup() {
    const loading = ref(true)
    const items = ref([])
    const summary = ref({ count: 0, goodsFen: 0, deliveryFen: 0, payableFen: 0 })

    const errors = computed(() => validateCart(items.value).errors)
    const pass = computed(() => validateCart(items.value).pass)
    const shortText = computed(() => {
      const gap = 1500 - (summary.value.goodsFen || 0)
      return gap > 0 ? (gap / 100).toFixed(2) : ''
    })
    const payable = computed(() => (summary.value.payableFen / 100).toFixed(2))

    async function load() {
      try {
        const r = await order.cart.get()
        items.value = (r.items || []).map(i => ({
          ...i,
          priceText: (i.priceFen / 100).toFixed(2),
          amountText: (i.amountFen / 100).toFixed(2)
        }))
        summary.value = r.summary
        store.cartCount = r.summary.count
        refreshCartBadge()
      } finally {
        loading.value = false
      }
    }

    async function setQty(item, qty) {
      if (qty <= 0) return remove(item)
      await order.cart.update(item.productId, qty)
      load()
    }

    async function remove(item) {
      const idx = await pickAction('把「' + item.title + '」移出购物车？', [
        { label: '移出', danger: true }
      ])
      if (idx !== 0) return
      await order.cart.remove(item.productId)
      load()
    }

    async function clearInvalid() {
      const bad = items.value.filter(i => i.invalid)
      for (const i of bad) await order.cart.remove(i.productId)
      load()
    }

    function checkout() {
      if (!pass.value) {
        const err = errors.value.filter(e => e.level === 'error')[0]
        toast(err ? err.msg : '还不能结算')
        return
      }
      navigate('/order-confirm')
    }

    onMounted(load)

    return { loading, items, summary, errors, pass, shortText, payable, setQty, remove, clearInvalid, checkout, navigate }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar" style="position:static">
        <span class="title">购物车</span>
        <div class="right"><button v-if="items.length" class="btn btn-sm btn-ghost" @click="navigate('/category')">再逛逛</button></div>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:120px"></div></div>

      <template v-else-if="items.length">
        <div v-if="errors.length" class="pad" style="padding-top:10px">
          <div v-for="e in errors" :key="e.code + e.msg" class="notice" :class="e.level">
            <span class="ni">{{ e.level === 'error' ? '!' : 'i' }}</span><span>{{ e.msg }}</span>
          </div>
        </div>

        <div class="pad" style="padding-top:10px">
          <div class="card" style="padding:4px 16px">
            <div v-for="it in items" :key="it.productId" class="cart-row" :class="{ off: it.invalid }">
              <div class="li-thumb" :style="{ background: '#EFDCC6' }">{{ it.title.slice(0, 1) }}</div>
              <div class="grow">
                <div class="t t-strong ellipsis-2">{{ it.title }}</div>
                <div class="row gap-8" style="margin-top:4px">
                  <TempBadge :temp-class="it.tempClass" />
                  <span class="t-xs t-muted">{{ it.spec }}</span>
                  <span v-if="it.invalid" class="badge badge-danger">失效</span>
                </div>
                <div class="row-between" style="margin-top:8px">
                  <span class="price"><span class="sym">¥</span>{{ it.priceText }}</span>
                  <Stepper :model-value="it.qty" :min="1" :max="99" @update:model-value="v => setQty(it, v)" />
                </div>
              </div>
            </div>
          </div>

          <button v-if="items.some(i => i.invalid)" class="btn btn-ghost btn-block" style="margin-top:10px" @click="clearInvalid">
            清除失效商品
          </button>
        </div>

        <div class="actionbar">
          <div class="sum">
            <div class="row gap-8">
              <span class="t-xs t-muted">合计</span>
              <span class="price price-lg"><span class="sym">¥</span>{{ payable }}</span>
            </div>
            <div class="t-xs t-muted">
              含配送费 ¥{{ (summary.deliveryFen / 100).toFixed(2) }}<span v-if="shortText"> · 差 {{ shortText }} 元起送</span>
            </div>
          </div>
          <button class="btn btn-primary btn-lg" :class="{ 'is-disabled': !pass }" @click="checkout">去结算</button>
        </div>
      </template>

      <div v-else class="empty">
        <div class="ico">🛒</div>
        <div class="txt">购物车还是空的</div>
        <button class="btn btn-primary" @click="navigate('/category')">去逛逛</button>
      </div>
    </div>
  `
}
