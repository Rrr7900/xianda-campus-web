import { sheet, chooseSheet, closeSheet } from '../ui.js'

export default {
  name: 'Sheet',
  setup() { return { sheet, chooseSheet, closeSheet } },
  template: `
    <div v-if="sheet.open" class="sheet-mask" @click.self="closeSheet">
      <div class="sheet" role="dialog" aria-modal="true">
        <div v-if="sheet.title" class="st">{{ sheet.title }}</div>
        <div
          v-for="(it, i) in sheet.items" :key="i"
          class="si" :class="{ danger: it.danger }"
          @click="chooseSheet(i)">{{ it.label || it }}</div>
        <div class="si cancel" @click="closeSheet">取消</div>
      </div>
    </div>
  `
}
