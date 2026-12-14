import { ref, onMounted } from 'vue'
import { route, navigate, back } from '../router.js'
import addressApi from '../api/address.js'
import EmptyState from '../components/EmptyState.js'
import { toast, pickAction } from '../ui.js'

export default {
  name: 'AddressPage',
  components: { EmptyState },
  setup() {
    const selectMode = route.query.select === '1'
    const loading = ref(true)
    const list = ref([])

    async function load() {
      try {
        const r = await addressApi.list()
        list.value = r.list || []
      } catch (e) { toast(e.message) } finally { loading.value = false }
    }

    function pick(a) {
      if (selectMode) {
        sessionStorage.setItem('pickedAddressId', a._id)
        history.back()
        return
      }
      navigate('/address-edit/' + a._id)
    }

    async function more(a) {
      const idx = await pickAction(a.buildingId + ' ' + a.room, [
        { label: '编辑' },
        { label: a.isDefault ? '默认地址' : '设为默认' },
        { label: '删除', danger: true }
      ])
      if (idx === 0) return navigate('/address-edit/' + a._id)
      if (idx === 1) { await addressApi.setDefault(a._id); toast('已设为默认'); load(); return }
      if (idx === 2) { await addressApi.remove(a._id); load() }
    }

    onMounted(load)
    return { loading, list, selectMode, pick, more, navigate, back }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/mine')">‹</button>
        <span class="title">{{ selectMode ? '选择地址' : '收货地址' }}</span>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:90px;margin-top:8px"></div></div>

      <div v-else-if="list.length" class="pad stack" style="padding-top:10px">
        <article v-for="a in list" :key="a._id" class="card" style="cursor:pointer" @click="pick(a)">
          <div class="row-between">
            <div class="row gap-8">
              <strong style="font-size:16px">{{ a.buildingId }} · {{ a.room }}</strong>
              <span class="badge badge-cold">{{ a.tag }}</span>
              <span v-if="a.isDefault" class="badge badge-ok">默认</span>
            </div>
            <button class="btn btn-sm btn-ghost" @click.stop="more(a)">⋯</button>
          </div>
          <div class="t-xs t-muted" style="margin-top:4px">{{ a.contact }} {{ a.phone }}</div>
        </article>
      </div>

      <EmptyState v-else icon="📍" text="还没有收货地址" />

      <div class="actionbar">
        <button class="btn btn-primary btn-block" @click="navigate('/address-edit/new')">+ 新增地址</button>
      </div>
    </div>
  `
}
