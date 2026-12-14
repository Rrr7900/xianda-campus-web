import { ref, onMounted } from 'vue'
import { navigate } from '../router.js'
import * as rental from '../api/rental.js'
import EquipCard from '../components/EquipCard.js'
import { STATIONS } from '../utils/validate.js'
import { toast } from '../ui.js'

export default {
  name: 'RentalHomePage',
  components: { EquipCard },
  setup() {
    const loading = ref(true)
    const plans = ref([])
    const stockMap = ref({})
    const stationId = ref(STATIONS[0].id)

    async function loadStock() {
      try {
        const s = await rental.stock(stationId.value)
        const map = {}
        ;(s.list || []).forEach(e => { map[e.type] = (map[e.type] || 0) + 1 })
        stockMap.value = map
      } catch (e) {}
    }

    async function load() {
      try {
        const r = await rental.plans()
        plans.value = r.list || []
        await loadStock()
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    function pickStation(id) { stationId.value = id; loadStock() }
    function choose(plan) {
      navigate('/rental/detail/' + plan.type + '?stationId=' + stationId.value)
    }

    onMounted(load)
    return { loading, plans, stockMap, stationId, stations: STATIONS, pickStation, choose, navigate }
  },
  template: `
    <div class="page">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="navigate('/home')">‹</button>
        <span class="title">租保温箱</span>
        <div class="right"><button class="btn btn-sm btn-ghost" @click="navigate('/rental/history')">我的租借</button></div>
      </header>

      <section class="hero" style="border-radius:0 0 16px 16px">
        <div class="t1">冷链保温设备租赁</div>
        <div class="t2">按天租 · 用完还 · 押金原路退</div>
        <div class="pill">买一只箱三十元起，租一次两三元</div>
      </section>

      <div class="pad" style="margin-top:-14px;position:relative">
        <div class="card">
          <div class="card-head">
            <span class="t">取还点</span>
            <span class="t-xs t-muted">就近选，归还也可以换点</span>
          </div>
          <div class="row wrap gap-8">
            <button v-for="s in stations" :key="s.id" class="chip" :class="{ 'is-on': stationId === s.id }"
                    @click="pickStation(s.id)">{{ s.name }}</button>
          </div>
        </div>

        <div v-if="loading" style="margin-top:12px">
          <div class="sk" style="height:72px"></div>
          <div class="sk" style="height:72px;margin-top:10px"></div>
        </div>

        <div v-else style="margin-top:12px">
          <EquipCard v-for="p in plans" :key="p.type" :plan="p" :stock="stockMap[p.type] || 0" @choose="choose" />
        </div>

        <div class="card" style="margin-top:14px">
          <div class="card-head"><span class="t">怎么租、怎么还</span></div>
          <ol class="rulelist">
            <li><span class="n">1</span><span>选设备与天数，付押金 + 租金，拿到取货码</span></li>
            <li><span class="n">2</span><span>到取还点报取货码领箱；用完点「归还」拿到归还码</span></li>
            <li><span class="n">3</span><span>送到任一取还点，站点验箱后押金原路退回（2 小时内出结果）</span></li>
            <li><span class="n">4</span><span>逾期按日租 1.5 倍计费，封顶等于押金；有损伤按等级扣减</span></li>
          </ol>
        </div>
      </div>
    </div>
  `
}
