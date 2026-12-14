import { ref, onMounted } from 'vue'
import { route, navigate } from '../router.js'
import { store } from '../store.js'
import * as catalog from '../api/catalog.js'
import * as order from '../api/order.js'
import ProductCard from '../components/ProductCard.js'
import { toast } from '../ui.js'

const SORTS = [
  { key: 'sales', label: '销量' },
  { key: 'price', label: '价格' },
  { key: 'expire', label: '临期优先' }
]

export default {
  name: 'CategoryPage',
  components: { ProductCard },
  setup() {
    const loading = ref(true)
    const categories = ref([])
    const activeId = ref(route.query.cat || '')
    const sort = ref('sales')
    const products = ref([])

    async function loadCats() {
      const r = await catalog.categories()
      categories.value = r.list || []
      if (!activeId.value && categories.value.length) activeId.value = categories.value[0]._id
      await loadProducts()
    }

    async function loadProducts() {
      loading.value = true
      try {
        const r = await catalog.products({ categoryId: activeId.value, sort: sort.value, pageSize: 60 })
        products.value = (r.list || []).map(p => ({ ...p, priceText: (p.priceFen / 100).toFixed(2) }))
      } finally {
        loading.value = false
      }
    }

    function pickCat(id) { activeId.value = id; loadProducts() }
    function pickSort(k) { sort.value = k; loadProducts() }

    async function quickAdd(p) {
      try {
        const r = await order.cart.add(p._id, 1)
        store.cartCount = r.count || 0
        toast('已加入')
      } catch (e) {}
    }

    onMounted(() => { loadCats().catch(e => { loading.value = false; toast(e.message) }) })

    return { loading, categories, activeId, sort, sorts: SORTS, products, pickCat, pickSort, quickAdd, navigate }
  },
  template: `
    <div class="cat-page">
      <aside class="rail">
        <button v-for="c in categories" :key="c._id" class="rail-item" :class="{ on: activeId === c._id }" @click="pickCat(c._id)">
          <span class="ri">{{ c.icon }}</span><span class="rn">{{ c.name }}</span>
        </button>
      </aside>

      <main class="cat-main">
        <div class="hscroll" style="padding:10px 12px">
          <button v-for="s in sorts" :key="s.key" class="chip" :class="{ 'is-on': sort === s.key }" @click="pickSort(s.key)">{{ s.label }}</button>
        </div>

        <div v-if="loading" class="pad"><div class="sk" style="height:140px"></div></div>

        <div v-else-if="products.length" class="grid pad" style="padding-bottom:20px">
          <ProductCard v-for="p in products" :key="p._id" :product="p"
                       @add="quickAdd" @detail="navigate('/product/' + p._id)" />
        </div>

        <div v-else class="empty"><div class="ico">🧺</div><div class="txt">这个分类暂时没货</div></div>
      </main>
    </div>
  `
}
