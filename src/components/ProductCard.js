import { computed } from 'vue'
import TempBadge from './TempBadge.js'

export default {
  name: 'ProductCard',
  components: { TempBadge },
  props: { product: { type: Object, required: true } },
  emits: ['add', 'detail'],
  computed: {
    price() {
      const p = this.product
      return p.priceText || (p.priceFen / 100).toFixed(2)
    },
    tone() {
      const c = this.product.tempClass
      if (c === 'FROZEN') return 'var(--brick-100)'
      if (c === 'AMBIENT') return 'var(--cream-300)'
      return 'var(--amber-100)'
    },
    soldOut() { return (this.product.stock || 0) <= 0 },
    initial() { return (this.product.title || '?').slice(0, 1) }
  },
  template: `
    <article class="pcard" @click="$emit('detail', product)">
      <div class="thumb" :style="{ background: tone }">
        <img v-if="product.images && product.images.length" :src="product.images[0]" :alt="product.title" loading="lazy" />
        <span v-else class="ph">{{ initial }}</span>
        <span class="badge-wrap"><TempBadge :temp-class="product.tempClass" /></span>
      </div>
      <div class="body">
        <h3 class="ttl ellipsis-2">{{ product.title }}</h3>
        <p class="meta ellipsis">{{ product.spec }}<span v-if="product.origin"> · {{ product.origin }}</span></p>
        <div class="foot">
          <span class="price"><span class="sym">¥</span>{{ price }}</span>
          <button class="add" :class="{ 'is-off': soldOut }" @click.stop="$emit('add', product)" :aria-label="'加入购物车'">
            {{ soldOut ? '无货' : '+' }}
          </button>
        </div>
      </div>
    </article>
  `
}
