import { ref, onMounted } from 'vue'
import * as admin from '../api/admin.js'
import { promptText, pickAction, toast } from '../ui.js'

export default {
  name: 'AdminProductsPage',
  setup() {
    const loading = ref(true)
    const list = ref([])

    async function load() {
      loading.value = true
      try {
        const r = await admin.products({ pageSize: 100 })
        list.value = (r.list || []).map(p => ({
          ...p,
          priceText: (p.priceFen / 100).toFixed(2),
          tempText: p.tempClass === 'FROZEN' ? '冷冻' : p.tempClass === 'AMBIENT' ? '恒温' : '冷藏'
        }))
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function toggle(p) {
      const next = p.status === 'on' ? 'off' : 'on'
      try {
        await admin.productSave({ _id: p._id, title: p.title, priceFen: p.priceFen, tempClass: p.tempClass, status: next })
        toast(next === 'on' ? '已上架' : '已下架')
        load()
      } catch (e) {}
    }

    async function stock(p) {
      const v = await promptText('调整「' + p.title + '」库存', '正数入库，负数出库', '当前库存 ' + p.stock)
      const delta = Number(v)
      if (!v || !delta) return
      try { await admin.stock(p._id, delta, '手动调整'); load() } catch (e) {}
    }

    async function more(p) {
      const i = await pickAction(p.title, [{ label: '改库存' }, { label: p.status === 'on' ? '下架' : '上架' }])
      if (i === 0) return stock(p)
      if (i === 1) return toggle(p)
    }

    onMounted(load)
    return { loading, list, load, toggle, stock, more }
  },
  template: `
    <div class="page">
      <div class="pad" style="padding-top:12px">
        <div class="row-between" style="margin-bottom:10px">
          <h2 class="t-h2">商品（{{ list.length }}）</h2>
          <button class="btn btn-sm btn-ghost" @click="load">刷新</button>
        </div>

        <div v-if="loading" class="sk" style="height:90px"></div>

        <div v-else class="admin-cards">
          <article v-for="p in list" :key="p._id" class="card">
            <div class="row-between">
              <div class="row gap-12">
                <div class="li-thumb">{{ p.title.slice(0, 1) }}</div>
                <div>
                  <div class="t-strong">{{ p.title }}</div>
                  <div class="t-xs t-muted">{{ p.spec }} · {{ p.tempText }} · 库存 {{ p.stock }}</div>
                </div>
              </div>
              <span class="price price-md">¥{{ p.priceText }}</span>
            </div>

            <div class="row-between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line-soft)">
              <span class="badge" :class="p.status === 'on' ? 'badge-ok' : 'badge-grey'">{{ p.status === 'on' ? '在售' : '已下架' }}</span>
              <div class="toolrow">
                <button class="btn btn-sm btn-ghost" @click="stock(p)">改库存</button>
                <button class="btn btn-sm" :class="p.status === 'on' ? 'btn-danger' : 'btn-primary'" @click="toggle(p)">
                  {{ p.status === 'on' ? '下架' : '上架' }}
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  `
}
