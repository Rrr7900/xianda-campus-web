import { ref, computed, onMounted } from 'vue'
import { navigate } from '../router.js'
import { store, refreshSession, isRider, isAdmin } from '../store.js'
import { call } from '../api/index.js'
import { IN_BROWSER_BACKEND } from '../config.js'
import { toast, pickAction } from '../ui.js'

const ROLES = [
  { key: 'user', label: '学生用户', desc: '下单、取件、租设备' },
  { key: 'rider', label: '兼职骑手', desc: '接单、取货、报温度' },
  { key: 'admin', label: '运营 / 站点', desc: '商品、订单、告警、租赁、设备' }
]

export default {
  name: 'MinePage',
  setup() {
    const busy = ref(false)

    const roleText = computed(() => {
      const r = ROLES.filter(x => x.key === store.role)[0]
      return r ? r.label : '学生用户'
    })
    const points = computed(() => (store.profile && store.profile.points) || 0)

    async function switchRole() {
      if (busy.value) return
      const idx = await pickAction('切换身份（本地演示用）', ROLES.map(r => ({ label: r.label + '　' + r.desc })))
      if (idx < 0) return
      const role = ROLES[idx].key
      busy.value = true
      try {
        await call('demo.setRole', { role })
        await refreshSession()
        toast('已切换为' + ROLES[idx].label)
      } catch (e) {
        toast(e.code === 404 ? '演示接口已关闭' : e.message)
      } finally {
        busy.value = false
      }
    }

    async function applyRider() {
      if (isRider()) return navigate('/rider')
      const idx = await pickAction('想兼职送冷链？', [{ label: '去认证（填姓名与手机号）' }])
      if (idx !== 0) return
      const name = window.prompt('姓名')
      if (!name) return
      const phone = window.prompt('手机号（11 位）')
      if (!/^1\d{10}$/.test(phone || '')) return toast('手机号格式不对')
      try {
        await call('user.applyRider', { realName: name, phone }, { loading: true })
        await refreshSession()
        toast('认证成功，可以接单了')
        navigate('/rider')
      } catch (e) {}
    }

    /** 纯静态版的数据在本机浏览器里；测试完想从头再来就点这里 */
    async function resetDemo() {
      const i = await pickAction('重置演示数据？', [{ label: '清空本机数据并重新播种', danger: true }])
      if (i !== 0) return
      try { localStorage.removeItem('xd_backend_v1') } catch (e) {}
      location.reload()
    }

    onMounted(() => {})

    return { store, roleText, points, switchRole, applyRider, isRider, isAdmin, navigate, resetDemo, browserBackend: IN_BROWSER_BACKEND }
  },
  template: `
    <div class="page">
      <section class="hero">
        <div class="row gap-12">
          <div class="avatar">❄</div>
          <div class="grow">
            <div class="t1">{{ (store.profile && store.profile.nickName) || '校园用户' }}</div>
            <div class="t2">{{ roleText }} · 积分 {{ points }}</div>
          </div>
        </div>
        <button class="btn btn-sm" style="margin-top:12px;background:rgba(255,246,241,.16);color:#FFF6F1;border:1px solid rgba(255,246,241,.24)"
                @click="switchRole">切换身份</button>
      </section>

      <div class="pad" style="margin-top:-18px">
        <div class="card" style="display:flex;padding:16px 0">
          <button class="qc" @click="navigate('/orders')"><span class="qn">订单</span><span class="ql">全部</span></button>
          <button class="qc" @click="navigate('/rental/history')"><span class="qn">租赁</span><span class="ql">我的租借</span></button>
          <button class="qc" @click="navigate('/address')"><span class="qn">地址</span><span class="ql">收货地址</span></button>
        </div>

        <div class="cells" style="margin-top:12px">
          <div class="cell" @click="navigate('/address')"><span class="label">收货地址</span><span class="arrow">›</span></div>
          <div class="cell" @click="navigate('/rental/history')"><span class="label">我的租赁</span><span class="value t-muted">押金可退</span><span class="arrow">›</span></div>
          <div class="cell" @click="navigate('/orders')"><span class="label">冷链报告</span><span class="value t-muted">随订单查看</span><span class="arrow">›</span></div>
        </div>

        <div class="cells" style="margin-top:12px">
          <div class="cell" @click="applyRider">
            <span class="label">配送员工作台</span>
            <span class="badge" :class="isRider() ? 'badge-ok' : 'badge-grey'">{{ isRider() ? '可用' : '未认证' }}</span>
            <span class="arrow">›</span>
          </div>
          <div v-if="isAdmin()" class="cell" @click="navigate('/admin/orders')">
            <span class="label">运营 / 站点后台</span>
            <span class="badge badge-line">admin</span>
            <span class="arrow">›</span>
          </div>
        </div>

        <div v-if="browserBackend" class="cells" style="margin-top:12px">
          <div class="cell" @click="resetDemo">
            <span class="label">重置演示数据</span>
            <span class="value t-muted">仅本机浏览器</span>
            <span class="arrow">›</span>
          </div>
        </div>

        <p class="foot-tip" style="margin-top:24px">
          鲜达校园 · 网页版　|　温度数据 2~6℃ / ≤-18℃ 双基线监控
        </p>
      </div>
    </div>
  `
}
