import { createApp, computed } from 'vue'
import { initRouter, route, view, navigate } from './router.js'
import { bootstrap, store, isAdmin, isRider } from './store.js'
import TabBar from './components/TabBar.js'
import SegNav from './components/SegNav.js'
import Toast from './components/Toast.js'
import Sheet from './components/Sheet.js'
import EmptyState from './components/EmptyState.js'
import InputModal from './components/InputModal.js'

const App = {
  components: { TabBar, SegNav, Toast, Sheet, EmptyState, InputModal },
  setup() {
    const appClass = computed(() => ({
      'no-tab': !route.meta.tab && !route.meta.seg,
      wide: !!route.meta.wide
    }))
    const denied = computed(() => {
      const need = route.meta.needRole
      if (!need || !store.booted) return false
      if (need === 'admin') return !isAdmin()
      if (need === 'rider') return !isRider()
      return false
    })
    return { route, view, store, appClass, denied, navigate }
  },
  template: `
    <div class="app" :class="appClass">
      <SegNav v-if="route.meta.seg && !denied" :section="route.meta.seg" />

      <EmptyState
        v-if="denied"
        icon="🔒"
        title="需要更高权限"
        text="到「我的」里切换身份后再进来">
        <button class="btn btn-primary" @click="navigate('/mine', { replace: true })">去切换身份</button>
      </EmptyState>

      <component v-else-if="view.component" :is="view.component" :key="route.fullPath" />

      <div v-else class="pad" style="padding-top:20px">
        <div class="sk" style="height:120px"></div>
        <div class="sk" style="height:120px;margin-top:12px"></div>
      </div>

      <TabBar v-if="route.meta.tab" />
      <Sheet />
      <InputModal />
      <Toast />
    </div>
  `
}

bootstrap()
initRouter()
createApp(App).mount('#app')
