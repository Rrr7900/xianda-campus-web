/** 温区基线（0.1℃），与云端 config.tempBase 一致 */
export const TEMP_BASE = { COLD: [0, 80], FROZEN: [-300, -180], AMBIENT: [150, 250] }
export const TEMP_LABEL = { COLD: '冷藏', FROZEN: '冷冻', AMBIENT: '恒温' }
export const TEMP_RANGE = { COLD: '0 ~ 8℃', FROZEN: '≤ -18℃', AMBIENT: '15 ~ 25℃' }
export const TEMP_CLS = { COLD: 'badge-cold', FROZEN: 'badge-frozen', AMBIENT: 'badge-ambient' }

export function text(v) {
  if (v === null || v === undefined || v === '') return '--'
  return (Number(v) / 10).toFixed(1) + '℃'
}

export function label(c) { return TEMP_LABEL[c] || '冷藏' }
export function rangeText(c) { return TEMP_RANGE[c] || '' }
export function badgeCls(c) { return TEMP_CLS[c] || 'badge-cold' }

export function level(temp, tempClass) {
  const b = TEMP_BASE[tempClass] || TEMP_BASE.COLD
  if (temp < b[0]) return 'low'
  if (temp > b[1]) return 'high'
  return 'ok'
}
