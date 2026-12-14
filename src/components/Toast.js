import { ui } from '../ui.js'

export default {
  name: 'Toast',
  setup() { return { ui } },
  template: `
    <div v-if="ui.toastText" class="toast" role="status" aria-live="polite">{{ ui.toastText }}</div>
    <div v-if="ui.loading" class="loading-mask"><div class="spinner"></div></div>
  `
}
