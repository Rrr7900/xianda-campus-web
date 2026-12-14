import { ref, onMounted, computed } from 'vue'
import { route, navigate, back } from '../router.js'
import addressApi from '../api/address.js'
import { BUILDINGS } from '../utils/validate.js'
import { toast } from '../ui.js'

const TAGS = ['宿舍', '教学楼', '办公', '其他']

export default {
  name: 'AddressEditPage',
  setup() {
    const id = route.params.id && route.params.id !== 'new' ? route.params.id : ''
    const buildings = BUILDINGS
    const form = ref({ buildingId: buildings[0].name, room: '', contact: '', phone: '', tag: '宿舍' })
    const saving = ref(false)
    const nodeId = ref(buildings[0].nodeId)

    function onBuilding(e) {
      const i = Number(e.target.value)
      form.value.buildingId = buildings[i].name
      nodeId.value = buildings[i].nodeId
    }

    async function save() {
      const f = form.value
      if (!f.room) return toast('填一下房间号')
      if (!f.contact) return toast('填一下联系人')
      if (!/^1\d{10}$/.test(f.phone)) return toast('手机号格式不对')
      saving.value = true
      try {
        await addressApi.save({
          _id: id || undefined,
          buildingId: f.buildingId, room: f.room, contact: f.contact, phone: f.phone,
          tag: f.tag, isDefault: true, nodeId: nodeId.value
        })
        toast('已保存')
        setTimeout(() => back('/address'), 400)
      } catch (e) {
        saving.value = false
      }
    }

    onMounted(async () => {
      if (!id) return
      const r = await addressApi.list()
      const a = (r.list || []).filter(x => x._id === id)[0]
      if (!a) return
      form.value = { buildingId: a.buildingId, room: a.room, contact: a.contact, phone: a.phone, tag: a.tag || '宿舍' }
      const b = buildings.filter(x => x.name === a.buildingId)[0]
      if (b) nodeId.value = b.nodeId
    })

    return { form, buildings, tags: TAGS, saving, save, onBuilding, back, navigate, id }
  },
  template: `
    <div class="page has-actionbar">
      <header class="topbar">
        <button class="back" aria-label="返回" @click="back('/address')">‹</button>
        <span class="title">{{ id ? '编辑地址' : '新增地址' }}</span>
      </header>

      <div class="pad" style="padding-top:10px">
        <div class="card">
          <div class="field field-select">
            <span class="k">楼栋</span>
            <select :value="buildings.findIndex(b => b.name === form.buildingId)" @change="onBuilding">
              <option v-for="(b, i) in buildings" :key="b.id" :value="i">{{ b.name }}</option>
            </select>
          </div>
          <div class="field"><span class="k">房间号</span><input class="v" v-model="form.room" placeholder="如 302 或 5-302" maxlength="12" /></div>
          <div class="field"><span class="k">联系人</span><input class="v" v-model="form.contact" placeholder="姓名" maxlength="10" /></div>
          <div class="field"><span class="k">手机号</span>
            <input class="v" v-model="form.phone" type="tel" inputmode="numeric" placeholder="11 位手机号" maxlength="11" />
          </div>
        </div>

        <div class="card" style="margin-top:12px">
          <div class="card-head"><span class="t">标签</span></div>
          <div class="row wrap gap-8">
            <button v-for="t in tags" :key="t" class="chip" :class="{ 'is-on': form.tag === t }" @click="form.tag = t">{{ t }}</button>
          </div>
        </div>

        <p class="t-xs t-muted" style="margin-top:14px;line-height:1.7">
          楼栋是下拉选的，不用手打；保存后自动设为默认地址。
        </p>
      </div>

      <div class="actionbar">
        <button class="btn btn-primary btn-lg btn-block" :class="{ 'is-disabled': saving }" @click="save">保存地址</button>
      </div>
    </div>
  `
}
