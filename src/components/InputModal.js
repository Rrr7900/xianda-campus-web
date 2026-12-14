import { inputModal, commitInput, cancelInput } from '../ui.js'

export default {
  name: 'InputModal',
  setup() { return { inputModal, commitInput, cancelInput } },
  template: `
    <div v-if="inputModal.open" class="sheet-mask" @click.self="cancelInput">
      <div class="sheet" role="dialog" aria-modal="true">
        <div class="st">{{ inputModal.title }}</div>
        <div style="padding:6px 20px 14px">
          <input
            class="modal-input"
            v-model="inputModal.value"
            :placeholder="inputModal.placeholder"
            @keyup.enter="commitInput()"
            autofocus />
          <p v-if="inputModal.hint" class="t-xs t-muted" style="margin-top:8px">{{ inputModal.hint }}</p>
        </div>
        <div class="si" style="color:var(--brick-600);font-weight:600" @click="commitInput()">确定</div>
        <div class="si cancel" @click="cancelInput">取消</div>
      </div>
    </div>
  `
}
