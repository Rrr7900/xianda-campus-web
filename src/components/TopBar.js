import { back, navigate } from '../router.js'

export default {
  name: 'TopBar',
  props: {
    title: { type: String, default: '' },
    backTo: { type: String, default: '/home' },
    showBack: { type: Boolean, default: true }
  },
  setup() { return { goBack: () => back('/home'), navigate } },
  template: `
    <header class="topbar">
      <button v-if="showBack" class="back" aria-label="返回" @click="goBack">‹</button>
      <span class="title">{{ title }}</span>
      <div class="right"><slot name="right"></slot></div>
    </header>
  `
}
