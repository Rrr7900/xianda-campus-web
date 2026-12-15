import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import { store, refreshCartBadge } from '../store.js'
import * as catalog from '../api/catalog.js'
import * as order from '../api/order.js'
import ProductCard from '../components/ProductCard.js'
import addressApi from '../api/address.js'
import { toast, pickAction } from '../ui.js'

export default {
  name: 'HomePage',
  components: { ProductCard },
  setup() {
    const loading = ref(true)
    const categories = ref([])
    const products = ref([])
    const building = ref('北区5栋')
    const addresses = ref([])

    async function load() {
      loading.value = true
      try {
        const [cats, prods] = await Promise.all([
          catalog.categories(),
          catalog.products({ sort: 'sales', pageSize: 8 })
        ])
        categories.value = (cats.list || []).map(c => ({ ...c, short: (c.name || '').slice(0, 4) }))
        products.value = (prods.list || []).map(p => ({ ...p, priceText: (p.priceFen / 100).toFixed(2) }))
      } catch (e) {
        toast(e.message || '加载失败')
      } finally {
        loading.value = false
      }
    }

    /** 一键加购：不进详情、不弹窗，只回一个轻提示 */
    async function quickAdd(p) {
      try {
        const r = await order.cart.add(p._id, 1)
        store.cartCount = r.count || 0
        toast('已加入购物车')
      } catch (e) {}
    }

    /** 顶部楼栋来自默认收货地址；点「切换」换默认地址 */
    async function loadAddress() {
      try {
        const r = await addressApi.list()
        addresses.value = r.list || []
        const def = addresses.value.filter(a => a.isDefault)[0] || addresses.value[0]
        if (def) building.value = def.buildingId
      } catch (e) {}
    }

    async function switchBuilding() {
      if (!addresses.value.length) {
        toast('先去添加一个收货地址')
        return navigate('/address-edit/new')
      }
      const idx = await pickAction('切换收货地址', addresses.value.map(a => ({
        label: a.buildingId + ' ' + a.room + (a.isDefault ? '（默认）' : '')
      })))
      if (idx < 0) return
      const a = addresses.value[idx]
      try {
        await addressApi.setDefault(a._id)
        building.value = a.buildingId
        toast('已切换到 ' + a.buildingId)
      } catch (e) {}
    }

    onMounted(() => { load(); loadAddress(); refreshCartBadge() })

    return { loading, categories, products, quickAdd, navigate, store, building, switchBuilding }
  },
  template: `
    <div class="page">
      <section class="hero">
        <div class="row-between">
          <div class="row gap-8">
            <span style="font-size:14px">❄</span>
            <strong style="font-size:16px">{{ building }}</strong>
            <button class="pill" style="margin:0;padding:3px 10px;font-size:11px;border:none;cursor:pointer"
                    @click="switchBuilding">切换</button>
          </div>
          <button class="hero-ico" @click="navigate('/cart')" aria-label="购物车">
            🧺<span v-if="store.cartCount > 0" class="hero-badge">{{ store.cartCount }}</span>
          </button>
        </div>

        <div class="hero-search" @click="navigate('/search')">
          <span>⌕</span><span>搜「鲜切水果」「速冻水饺」</span>
        </div>

        <h1 class="t1">全程冷链　送到楼下</h1>
        <p class="t2">2~6℃ 冷藏 · ≤-18℃ 冷冻 · 温度可回看</p>
      </section>

      <div class="quick">
        <button class="q" @click="navigate('/category')"><span class="qi">🧊</span><span>冷链专区</span></button>
        <button class="q" @click="navigate('/rental')"><span class="qi">📦</span><span>租保温箱</span></button>
        <button class="q" @click="navigate('/orders')"><span class="qi">🚚</span><span>我的订单</span></button>
        <button class="q" @click="navigate('/cart')"><span class="qi">🛒</span><span>购物车</span></button>
      </div>

      <div class="pad">
        <div class="cats">
          <button v-for="c in categories" :key="c._id" class="cat" @click="navigate('/category?cat=' + c._id)">
            <span class="ci">{{ c.icon }}</span><span class="cn">{{ c.short }}</span>
          </button>
        </div>
      </div>

      <div class="pad" style="margin-top:18px">
        <div class="row-between" style="margin-bottom:10px">
          <h2 class="t-h2">今日推荐</h2>
          <button class="btn btn-sm btn-ghost" @click="navigate('/category')">全部 ›</button>
        </div>

        <div v-if="loading" class="grid">
          <div v-for="i in 4" :key="i">
            <div class="sk" style="aspect-ratio:1/.78"></div>
            <div class="sk" style="height:14px;margin-top:10px"></div>
          </div>
        </div>

        <div v-else-if="products.length" class="grid">
          <ProductCard v-for="p in products" :key="p._id" :product="p"
                       @add="quickAdd" @detail="navigate('/product/' + p._id)" />
        </div>

        <div v-else class="empty"><div class="ico">🧊</div><div class="txt">今天的冷链还没上架</div></div>
      </div>

      <p class="foot-tip">点卡片右下角「+」直接加购，不用进详情</p>
    </div>
  `
}
