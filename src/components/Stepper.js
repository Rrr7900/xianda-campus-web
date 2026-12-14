export default {
  name: 'Stepper',
  props: {
    modelValue: { type: Number, default: 1 },
    min: { type: Number, default: 1 },
    max: { type: Number, default: 99 }
  },
  emits: ['update:modelValue'],
  methods: {
    step(d) {
      const next = Math.min(this.max, Math.max(this.min, this.modelValue + d))
      if (next !== this.modelValue) this.$emit('update:modelValue', next)
    }
  },
  template: `
    <div class="stepper">
      <button type="button" :disabled="modelValue <= min" @click="step(-1)" aria-label="减">−</button>
      <span class="num">{{ modelValue }}</span>
      <button type="button" :disabled="modelValue >= max" @click="step(1)" aria-label="加">+</button>
    </div>
  `
}
