import { ref, onMounted, onUnmounted, watch } from 'vue'

export default {
  name: 'TempCurve',
  props: {
    points: { type: Array, default: () => [] },
    base: { type: Array, default: () => [0, 80] },
    height: { type: Number, default: 190 }
  },
  setup(props) {
    const cv = ref(null)
    let raf = 0

    function draw() {
      const el = cv.value
      const pts = props.points || []
      if (!el || !pts.length) return

      const rect = el.getBoundingClientRect()
      const w = Math.max(120, rect.width)
      const h = props.height
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      el.width = w * dpr
      el.height = h * dpr
      const ctx = el.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const base = props.base || [0, 80]
      const temps = pts.map(p => p.temp)
      const min = Math.min(...temps, base[0])
      const max = Math.max(...temps, base[1])
      const padL = 4, padR = 4, padT = 12, padB = 16
      const iw = w - padL - padR
      const ih = h - padT - padB
      const lo = min - 30, hi = max + 30
      const t0 = pts[0].at, t1 = pts[pts.length - 1].at || t0 + 1
      const sx = t => padL + ((t - t0) / Math.max(1, t1 - t0)) * iw
      const sy = v => padT + ih - ((v - lo) / Math.max(1, hi - lo)) * ih

      // 安全基线带
      const y1 = sy(base[1]), y2 = sy(base[0])
      ctx.fillStyle = 'rgba(228,163,58,.14)'
      ctx.fillRect(padL, y1, iw, Math.max(1, y2 - y1))
      ctx.strokeStyle = 'rgba(201,135,31,.45)'
      ctx.lineWidth = 1
      ;[y1, y2].forEach(y => {
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + iw, y); ctx.stroke()
      })

      // 折线
      ctx.beginPath()
      pts.forEach((p, i) => {
        const x = sx(p.at), y = sy(p.temp)
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      })
      ctx.strokeStyle = '#8C4632'
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()

      // 面积
      ctx.lineTo(sx(pts[pts.length - 1].at), padT + ih)
      ctx.lineTo(sx(pts[0].at), padT + ih)
      ctx.closePath()
      const g = ctx.createLinearGradient(0, padT, 0, padT + ih)
      g.addColorStop(0, 'rgba(140,70,50,.16)')
      g.addColorStop(1, 'rgba(140,70,50,0)')
      ctx.fillStyle = g
      ctx.fill()

      // 越界点
      pts.forEach(p => {
        if (p.temp < base[0] || p.temp > base[1]) {
          ctx.beginPath()
          ctx.arc(sx(p.at), sy(p.temp), 3, 0, Math.PI * 2)
          ctx.fillStyle = '#8C4632'
          ctx.fill()
        }
      })
    }

    function schedule() {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(draw)
    }

    onMounted(() => { schedule(); window.addEventListener('resize', schedule) })
    onUnmounted(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', schedule) })
    watch(() => props.points, schedule, { deep: true })
    watch(() => props.base, schedule, { deep: true })

    return { cv, schedule }
  },
  template: `
    <div class="curve">
      <canvas v-show="points && points.length" ref="cv" :style="{ height: height + 'px' }"></canvas>
      <div v-if="!points || !points.length" class="curve-empty">
        <div class="ce-ico">❄</div>
        <div class="ce-t">这条订单还没有温度记录</div>
        <div class="ce-s">骑手上报或绑定探针后自动生成</div>
      </div>
      <div v-if="points && points.length" class="curve-legend">
        <span>安全基线 {{ (base[0] / 10).toFixed(0) }} ~ {{ (base[1] / 10).toFixed(0) }}℃</span>
        <span class="curve-dot">●</span>
        <span>越界点</span>
      </div>
    </div>
  `
}
