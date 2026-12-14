import { computed } from 'vue'
import { route, navigate } from '../router.js'

const SETS = {
  rider: [
    { label: '接单大厅', to: '/rider' },
    { label: '我的任务', to: '/rider/tasks' },
    { label: '收益', to: '/rider/income' }
  ],
  admin: [
    { label: '商品', to: '/admin/products' },
    { label: '订单', to: '/admin/orders' },
    { label: '告警', to: '/admin/alarms' },
    { label: '租赁', to: '/admin/rentals' },
    { label: '设备', to: '/admin/equipment' }
  ]
}

export default {
  name: 'SegNav',
  props: { section: { type: String, required: true } },
  setup(props) {
    const items = computed(() => SETS[props.section] || [])
    const active = computed(() => {
      const p = route.path
      // 详情页归属到列表页，导航不闪
      if (p.startsWith('/rider/task') || p.startsWith('/rider/report')) return '/rider/tasks'
      return p
    })
    return { items, active, navigate }
  },
  template: `
    <nav class="segnav" aria-label="功能区导航">
      <button
        v-for="it in items" :key="it.to"
        class="sg" :class="{ 'is-on': active === it.to }"
        @click="navigate(it.to, { replace: true })">{{ it.label }}</button>
    </nav>
  `
}
