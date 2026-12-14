import { ref, onMounted } from 'vue'
import { navigate, back } from '../router.js'
import { store } from '../store.js'
import * as catalog from '../api/catalog.js'
import * as order from '../api/order.js'
import ProductCard from '../components/ProductCard.js'
import { toast } from '../ui.js'

const HOT = ['鲜切水果', '车厘子', '酸奶', '速冻水饺', '黑虎虾', '冰淇淋']
const HKEY = 'xd_search_history'

export default {
  name: 'SearchPage',
  components: { ProductCard },
  setup() {
    const kw = ref('')
    const history = ref([])
    const list = ref([])
    const searched = ref(false)
    const loading = ref(false)

    async function run(keyword) {
      const k = (keyword !== undefined ? keyword : kw.value).trim()
      if (!k) return
      kw.value = k
      loading.value = true
      try {
        const r = await catalog.search(k)
        list.value = (r.list || []).map(p => ({ ...p, priceText: (p.priceFen / 100).toFixed(2) }))
        searched.value = true
        const next = [k].concat(history.value.filter(h => h !== k)).slice(0, 8)
        history.value = next
        try { localStorage.setItem(HKEY, JSON.stringify(next)) } catch (e) {}
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function quickAdd(p) {
      try {
        const r = await order.cart.add(p._id, 1)
        store.cartCount = r.count || 0
        toast('已加入')
      } catch (e) {}
    }

    function clearHistory() {
      history.value = []
      try { localStorage.removeItem(HKEY) } catch (e) {}
    }

    onMounted(() => {
      try { history.value = JSON.parse(localStorage.getItem(HKEY) || '[]') } catch (e) {}
      setTimeout(() => { const el = document.getElementById('searchInput'); if (el) el.focus() }, 120)
    })

    return { kw, history, hot: HOT, list, searched, loading, run, quickAdd, clearHistory, navigate, back }
  },
  template: `
    <div class="page">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/home')">‹</button>
        <input id="searchInput" v-model="kw" class="search-inp" placeholder="搜冷链食品"
               @keyup.enter="run()" enterkeyhint="search" />
        <button class="btn btn-sm btn-primary" @click="run()">搜索</button>
      </header>

      <div v-if="!searched" class="pad" style="padding-top:16px">
        <div v-if="history.length" style="margin-bottom:20px">
          <div class="row-between" style="margin-bottom:10px">
            <span class="t-h3">最近搜索</span>
            <button class="btn btn-sm btn-ghost" @click="clearHistory">清空</button>
          </div>
          <div class="row wrap gap-8">
            <button v-for="h in history" :key="h" class="chip" @click="run(h)">{{ h }}</button>
          </div>
        </div>

        <div>
          <div class="t-h3" style="margin-bottom:10px">大家在搜</div>
          <div class="row wrap gap-8">
            <button v-for="h in hot" :key="h" class="chip" @click="run(h)">{{ h }}</button>
          </div>
        </div>
      </div>

      <div v-else-if="loading" class="pad"><div class="sk" style="height:140px"></div></div>

      <div v-else-if="list.length" class="pad grid" style="padding-top:12px;padding-bottom:20px">
        <ProductCard v-for="p in list" :key="p._id" :product="p"
                     @add="quickAdd" @detail="navigate('/product/' + p._id)" />
      </div>

      <div v-else class="empty">
        <div class="ico">🔍</div>
        <div class="txt">没搜到「{{ kw }}」</div>
      </div>
    </div>
  `
}
