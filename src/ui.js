import { reactive } from 'vue'

/** 全局轻量 UI 状态：toast 与 loading，不走组件层层传参 */
export const ui = reactive({ toastText: '', loading: false })

let toastTimer = null

export function toast(msg, ms = 1900) {
  ui.toastText = String(msg || '')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { ui.toastText = '' }, ms)
}

export function showLoading(v) { ui.loading = !!v }

/** 底部动作面板：一次点击完成选择，比二级页面少一步 */
export const sheet = reactive({ open: false, title: '', items: [], resolve: null })

export function pickAction(title, items) {
  return new Promise(resolve => {
    sheet.title = title
    sheet.items = items
    sheet.open = true
    sheet.resolve = resolve
  })
}

export function chooseSheet(index) {
  const r = sheet.resolve
  sheet.open = false
  sheet.resolve = null
  if (r) r(index)
}

/** 文本输入弹层：比 window.prompt 好看，也比二级页面少一步 */
export const inputModal = reactive({ open: false, title: '', value: '', placeholder: '', hint: '', resolve: null })

export function promptText(title, placeholder, hint) {
  return new Promise(resolve => {
    inputModal.title = title
    inputModal.value = ''
    inputModal.placeholder = placeholder || ''
    inputModal.hint = hint || ''
    inputModal.open = true
    inputModal.resolve = resolve
  })
}

export function commitInput(v) {
  const r = inputModal.resolve
  inputModal.open = false
  inputModal.resolve = null
  if (r) r(v === undefined ? inputModal.value : v)
}

export function cancelInput() {
  chatClose()
}

function chatClose() {
  const r = inputModal.resolve
  inputModal.open = false
  inputModal.resolve = null
  if (r) r(null)
}

export function closeSheet() {
  const r = sheet.resolve
  sheet.open = false
  sheet.resolve = null
  if (r) r(-1)
}
