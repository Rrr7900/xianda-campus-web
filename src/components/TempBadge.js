import { label, badgeCls } from '../utils/temp.js'

export default {
  name: 'TempBadge',
  props: { tempClass: { type: String, default: 'COLD' }, text: { type: String, default: '' } },
  computed: {
    cls() { return 'badge ' + badgeCls(this.tempClass) },
    txt() { return this.text || label(this.tempClass) }
  },
  template: `<span :class="cls">{{ txt }}</span>`
}
