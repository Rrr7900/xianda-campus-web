import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import * as order from '../api/order.js'
import addressApi from '../api/address.js'
import TempBadge from '../components/TempBadge.js'
import { toast, pickAction } from '../ui.js'

export default {
  name: 'OrderConfirmPage',
  components: { TempBadge },
  setup() {
    const loading = ref(true)
    const items = ref([])
    const amount = ref({ goodsFen: 0, deliveryFen: 0, payableFen: 0 })
    const slots = ref([])
    const slot = ref('')
    const address = ref(null)
    const errors = ref([])
    const pass = ref(true)
    const remark = ref('')
    const submitting = ref(false)

    const buy = route.query.buy || ''
    const buyQty = Number(route.query.qty) || 1

    const payable = computed(() => (amount.value.payableFen / 100).toFixed(2))

    async function load() {
      const picked = sessionStorage.getItem('pickedAddressId')
      if (picked) { sessionStorage.removeItem('pickedAddressId') }

      const payload = {}
      if (picked) payload.addressId = picked
      if (buy) payload.items = [{ productId: buy, qty: buyQty }]

      try {
        const r = await order.preview(payload)
        items.value = (r.items || []).map(i => ({ ...i, amountText: (i.amountFen / 100).toFixed(2) }))
        amount.value = r.amount
        slots.value = r.slots || []
        if (!slot.value) slot.value = slots.value[0] || ''
        address.value = r.address || null
        errors.value = r.errors || []
        pass.value = r.pass
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    }

    async function pickAddress() {
      if (!address.value) return navigate('/address-edit/new')
      const list = await addressApi.list()
      const rows = list.list || []
      if (!rows.length) return navigate('/address-edit/new')
      const idx = await pickAction('选择收货地址', rows.map(a => ({
        label: a.buildingId + ' ' + a.room + '　' + a.contact
      })))
      if (idx < 0) return
      sessionStorage.setItem('pickedAddressId', rows[idx]._id)
      address.value = rows[idx]
      load()
    }

    async function submit() {
      if (submitting.value) return
      if (!address.value) return toast('先选收货地址')
      if (!pass.value) {
        const e = errors.value.filter(x => x.level === 'error')[0]
        return toast(e ? e.msg : '还不能提交')
      }
      submitting.value = true
      try {
        const payload = { addressId: address.value._id, expectSlot: slot.value, remark: remark.value }
        if (buy) payload.items = [{ productId: buy, qty: buyQty }]
        const created = await order.create(payload)
        const paid = await order.pay.create(created.orderNo)
        navigate('/pay-result/' + created.orderNo + (paid && paid.paid ? '?mock=1' : ''), { replace: true })
      } catch (e) {
        submitting.value = false
      }
    }

    onMounted(load)
    return { loading, items, amount, slots, slot, address, errors, pass, remark, submitting, payable, pickAddress, submit, navigate, back }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/cart')">‹</button>
        <span class="title">确认订单</span>
      </header>

      <div v-if="loading" class="pad"><div class="sk" style="height:120px;margin-top:8px"></div></div>

      <div v-else class="pad" style="padding-top:10px">
        <button class="card addr" style="width:100%;text-align:left;border:1px solid var(--line-soft);cursor:pointer" @click="pickAddress">
          <div class="row-between">
            <div class="grow">
              <template v-if="address">
                <div class="row gap-8">
                  <strong style="font-size:16px">{{ address.buildingId }} · {{ address.room }}</strong>
                  <span class="badge badge-cold">{{ address.tag }}</span>
                </div>
                <div class="t-xs t-muted" style="margin-top:4px">{{ address.contact }} {{ address.phone }}</div>
              </template>
              <template v-else>
                <strong style="font-size:16px">添加收货地址</strong>
                <div class="t-xs t-muted" style="margin-top:4px">楼栋下拉选、房间号才手打，十秒填完</div>
              </template>
            </div>
            <span class="arrow">›</span>
          </div>
        </button>

        <div class="card" style="margin-top:12px">
          <div class="card-head"><span class="t">送达时段</span><span class="t-xs t-muted">按楼栋拼单</span></div>
          <div class="row wrap gap-8">
            <button v-for="s in slots" :key="s" class="chip" :class="{ 'is-on': slot === s }" @click="slot = s">{{ s }}</button>
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="card-head"><span class="t">商品 {{ items.length }} 件</span></div>
          <div v-for="it in items" :key="it.productId" class="li" style="padding:8px 0">
            <div class="li-thumb">{{ it.title.slice(0, 1) }}</div>
            <div class="info">
              <div class="t ellipsis">{{ it.title }}</div>
              <div class="row gap-8" style="margin-top:2px">
                <TempBadge :temp-class="it.tempClass" />
                <span class="t-xs t-muted">{{ it.spec }}</span>
              </div>
            </div>
            <div class="r"><div class="t-strong">¥{{ it.amountText }}</div><div class="t-xs t-muted">×{{ it.qty }}</div></div>
          </div>

          <div v-if="errors.length" style="margin-top:10px">
            <div v-for="e in errors" :key="e.code + e.msg" class="notice" :class="e.level">
              <span class="ni">{{ e.level === 'error' ? '!' : 'i' }}</span><span>{{ e.msg }}</span>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="field"><span class="k">备注</span>
            <input class="v" v-model="remark" placeholder="选填，如「放门口」" maxlength="60" />
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="field"><span class="k">商品金额</span><span class="v" style="text-align:right">¥{{ (amount.goodsFen / 100).toFixed(2) }}</span></div>
          <div class="field"><span class="k">配送费</span><span class="v" style="text-align:right">¥{{ (amount.deliveryFen / 100).toFixed(2) }}</span></div>
          <div class="field"><span class="k">合计</span>
            <span class="v price" style="text-align:right;font-size:18px">¥{{ payable }}</span>
          </div>
        </div>
      </div>

      <div class="actionbar">
        <div class="sum">
          <div class="t-xs t-muted">应付</div>
          <div class="price price-lg"><span class="sym">¥</span>{{ payable }}</div>
        </div>
        <button class="btn btn-primary btn-lg" :class="{ 'is-disabled': !pass || submitting }" @click="submit">
          {{ submitting ? '提交中…' : '提交订单' }}
        </button>
      </div>
    </div>
  `
}
