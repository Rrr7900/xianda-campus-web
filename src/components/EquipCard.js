export default {
  name: 'EquipCard',
  props: { plan: { type: Object, required: true }, stock: { type: Number, default: 0 } },
  emits: ['choose'],
  computed: {
    icon() {
      const t = this.plan.type
      return t === 'ICE' ? '❄' : t === 'BAG' ? '👜' : '🧊'
    },
    deposit() { return (this.plan.depositFen / 100).toFixed(0) },
    rent() { return (this.plan.rentFenPerDay / 100).toFixed(0) }
  },
  template: `
    <article class="ecard" @click="$emit('choose', plan)">
      <div class="eico" :class="'eico-' + plan.tempClass">{{ icon }}</div>
      <div class="einfo">
        <div class="row gap-8">
          <span class="ename">{{ plan.name }}</span>
          <span class="badge" :class="'badge-' + (plan.tempClass === 'FROZEN' ? 'frozen' : plan.tempClass === 'AMBIENT' ? 'ambient' : 'cold')">
            {{ plan.tempClass === 'FROZEN' ? '冷冻' : plan.tempClass === 'AMBIENT' ? '恒温' : '冷藏' }}
          </span>
        </div>
        <p class="espec">{{ plan.spec }} · 押金 ¥{{ deposit }}</p>
      </div>
      <div class="eright">
        <div class="erent"><span class="price">¥{{ rent }}</span><span class="eper">/天</span></div>
        <div class="estock" :class="{ out: stock <= 0 }">{{ stock > 0 ? '可租 ' + stock : '已租完' }}</div>
      </div>
    </article>
  `
}
