export function fen2yuan(fen) {
  const n = Number(fen || 0)
  return (n / 100).toFixed(2)
}
export function yuanText(fen) { return '¥' + fen2yuan(fen) }
export function yuan2fen(yuan) { return Math.round(Number(yuan || 0) * 100) }
