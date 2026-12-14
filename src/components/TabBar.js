import { computed } from 'vue'
import { route, navigate } from '../router.js'
import { store } from '../store.js'

const I = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/>',
  category: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  cart: '<path d="M3 4h2.2l2.3 11h10.2l2.3-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17.5" cy="19" r="1.4"/>',
  orders: '<path d="M7 3.5h10a2 2 0 0 1 2 2V21l-7-3.4L5 21V5.5a2 2 0 0 1 2-2Z"/><path d="M8.5 8.5h7"/><path d="M8.5 12h5"/>',
  mine: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"/>'
}

const TABS = [
  { key: 'home', label: '首页', to: '/home' },
  { key: 'category', label: '分类', to: '/category' },
  { key: 'cart', label: '购物车', to: '/cart' },
  { key: 'orders', label: '订单', to: '/orders' },
  { key: 'mine', label: '我的', to: '/mine' }
]

export default {
  name: 'TabBar',
  setup() {
    const active = computed(() => route.meta.tab || '')
    const badge = computed(() => store.cartCount)
    return { tabs: TABS, icons: I, active, badge, navigate }
  },
  template: `
    <nav class="tabbar" aria-label="主导航">
      <div
        v-for="t in tabs" :key="t.key"
        class="tab" :class="{ 'is-on': active === t.key }"
        @click="navigate(t.to, { replace: true })"
        role="link" :aria-current="active === t.key ? 'page' : null">
        <svg class="ico" viewBox="0 0 24 24" width="22" height="22" fill="none"
             stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
             v-html="icons[t.key]"></svg>
        <span>{{ t.label }}</span>
        <span v-if="t.key === 'cart' && badge > 0" class="dot-badge">{{ badge > 99 ? '99+' : badge }}</span>
      </div>
    </nav>
  `
}
