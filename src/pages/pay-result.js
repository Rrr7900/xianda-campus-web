import { ref, onMounted } from 'vue'
import { route, navigate } from '../router.js'
import * as order from '../api/order.js'
import { toast } from '../ui.js'

export default {
  name: 'PayResultPage',
  setup() {
    const orderNo = route.params.orderNo
    const mock = route.query.mock === '1'
    const loading = ref(true)
    const amountText = ref('0.00')
    const slot = ref('')

    onMounted(async () => {
      try {
        const r = await order.detail(orderNo)
        amountText.value = (r.order.amount.payableFen / 100).toFixed(2)
        slot.value = r.order.expectSlot
      } catch (e) {
        toast(e.message)
      } finally {
        loading.value = false
      }
    })

    return { orderNo, mock, loading, amountText, slot, navigate }
  },
  template: `
    <div class="page">
      <div class="pay-box">
        <div class="ok-ring">✓</div>
        <h1 class="t-h2">支付成功</h1>
        <div class="pay-amt">¥{{ amountText }}</div>
        <div v-if="mock" class="badge badge-warn" style="display:inline-block">测试支付（PAY_MODE=mock），未产生真实扣款</div>

        <div class="card" style="margin-top:22px;text-align:left;padding:4px 16px">
          <div class="field"><span class="k">订单号</span><span class="v mono" style="text-align:right">{{ orderNo }}</span></div>
          <div class="field"><span class="k">送达时段</span><span class="v" style="text-align:right">{{ slot }}</span></div>
          <div class="field"><span class="k">预计送达</span><span class="v" style="text-align:right">{{ slot }} 到楼下</span></div>
        </div>

        <button class="btn btn-primary btn-lg btn-block" style="margin-top:20px" @click="navigate('/order/' + orderNo, { replace: true })">
          查看订单与温度
        </button>
        <button class="btn btn-ghost btn-block" style="margin-top:10px" @click="navigate('/home', { replace: true })">继续逛</button>
      </div>
    </div>
  `
}
