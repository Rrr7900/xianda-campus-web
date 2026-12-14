export default {
  name: 'PillTabs',
  props: {
    tabs: { type: Array, required: true },
    modelValue: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  template: `
    <div class="hscroll" style="padding:10px 16px">
      <button
        v-for="t in tabs" :key="t.key"
        class="chip" :class="{ 'is-on': modelValue === t.key }"
        @click="$emit('update:modelValue', t.key)">{{ t.label }}</button>
    </div>
  `
}
