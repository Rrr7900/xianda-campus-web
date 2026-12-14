export default {
  name: 'EmptyState',
  props: {
    icon: { type: String, default: '🧊' },
    text: { type: String, default: '这里还是空的' },
    title: { type: String, default: '' }
  },
  template: `
    <div class="empty">
      <div class="ico">{{ icon }}</div>
      <div v-if="title" class="t-h3" style="margin-bottom:6px">{{ title }}</div>
      <div class="txt">{{ text }}</div>
      <slot></slot>
    </div>
  `
}
