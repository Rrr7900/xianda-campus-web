import { ref, onMounted, onUnmounted, computed } from 'vue'

export default {
  name: 'PickupCode',
  props: {
    code: { type: String, default: '' },
    deadline: { type: Number, default: 0 },
    title: { type: String, default: '取件码' },
    tip: { type: String, default: '' }
  },
  setup(props) {
    const left = ref('')
    const expired = ref(false)
    let timer = null

    function tick() {
      if (!props.deadline) return
      const diff = props.deadline - Date.now()
      if (diff <= 0) { expired.value = true; left.value = '已超时'; return }
      const h = Math.floor(diff / 3600000)
      const m = Math.floor((diff % 3600000) / 60000)
      expired.value = false
      left.value = (h > 0 ? h + ' 小时 ' : '') + m + ' 分'
    }

    onMounted(() => { tick(); timer = setInterval(tick, 30000) })
    onUnmounted(() => clearInterval(timer))

    const tipText = computed(() => props.tip || '到取件点报数字，或扫码取件')
    return { left, expired, tipText }
  },
  template: `
    <div class="pickup">
      <div class="pk-head">
        <span class="pk-t">{{ title }}</span>
        <span v-if="left" class="pk-left" :class="{ exp: expired }">{{ expired ? left : '还剩 ' + left }}</span>
      </div>
      <div class="pk-code" @click="navigator.clipboard && navigator.clipboard.writeText(code)">{{ code }}</div>
      <div class="pk-tip">{{ tipText }}</div>
    </div>
  `
}
