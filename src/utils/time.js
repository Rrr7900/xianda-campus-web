const pad = n => (n < 10 ? '0' + n : '' + n)

export function fmt(ts, pattern) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = pattern || 'MM-DD HH:mm'
  return p.replace('YYYY', d.getFullYear())
    .replace('MM', pad(d.getMonth() + 1))
    .replace('DD', pad(d.getDate()))
    .replace('HH', pad(d.getHours()))
    .replace('mm', pad(d.getMinutes()))
    .replace('ss', pad(d.getSeconds()))
}

export function countdown(endAt) {
  const diff = endAt - Date.now()
  const abs = Math.abs(diff)
  const h = Math.floor(abs / 3600000)
  const m = Math.floor((abs % 3600000) / 60000)
  const txt = h > 0 ? h + ' 小时 ' + m + ' 分' : m + ' 分钟'
  return diff >= 0 ? txt : '已超时 ' + txt
}

export function fromNow(ts) {
  const diff = Date.now() - ts
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前'
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前'
  return fmt(ts, 'MM-DD')
}

export function addDays(ts, n) { return ts + n * 86400000 }
