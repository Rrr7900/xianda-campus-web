/** 与云端 lib/cart-rule.js 同一份规则的前端副本（只用于即时提示） */
export function validateCart(items, opts) {
  const o = opts || {}
  const errs = []
  const zones = []
  ;(items || []).forEach(i => { if (zones.indexOf(i.tempClass) < 0) zones.push(i.tempClass) })

  if (zones.length > 2) errs.push({ code: 1002, level: 'error', msg: '一单最多 2 个温区，请拆单' })
  if (zones.indexOf('FROZEN') >= 0 && zones.indexOf('COLD') >= 0) {
    errs.push({ code: 'TEMP_SPLIT_BOX', level: 'warn', msg: '冷冻与冷藏会分 2 个保温箱配送' })
  }
  if (zones.indexOf('AMBIENT') >= 0 && zones.length > 1) {
    errs.push({ code: 1002, level: 'error', msg: '恒温商品不能与生鲜同单' })
  }

  const total = (items || []).filter(i => !i.invalid).reduce((s, i) => s + i.priceFen * i.qty, 0)
  const min = o.minOrderFen || 1500
  if (total > 0 && total < min) {
    errs.push({ code: 'MIN_ORDER', level: 'error', msg: '还差 ' + ((min - total) / 100).toFixed(2) + ' 元起送' })
  }
  ;(items || []).forEach(i => {
    if (i.stock !== undefined && i.stock < i.qty) {
      errs.push({ code: 1001, level: 'error', msg: '「' + i.title + '」库存不足' })
    }
  })

  return { pass: !errs.some(e => e.level === 'error'), errors: errs }
}

export const BUILDINGS = [
  { id: 'b1', name: '北区1栋', nodeId: 1 }, { id: 'b2', name: '北区2栋', nodeId: 2 },
  { id: 'b3', name: '北区3栋', nodeId: 3 }, { id: 'b4', name: '北区4栋', nodeId: 4 },
  { id: 'b5', name: '北区5栋', nodeId: 5 }, { id: 'b6', name: '北区6栋', nodeId: 6 },
  { id: 'b7', name: '北区7栋', nodeId: 7 }, { id: 'b8', name: '北区8栋', nodeId: 8 },
  { id: 'b9', name: '北区9栋', nodeId: 9 }, { id: 'b12', name: '北区12栋', nodeId: 12 },
  { id: 'b13', name: '北区13栋', nodeId: 13 }, { id: 'b14', name: '北区14栋', nodeId: 14 },
  { id: 'lib', name: '图书馆', nodeId: 10 }, { id: 'lab', name: '实验楼', nodeId: 11 }
]

export const STATIONS = [
  { id: 'S1', name: '北区驿站' },
  { id: 'S2', name: '1 栋自提柜' },
  { id: 'S3', name: '图书馆取还点' },
  { id: 'S4', name: '4 栋取还点' }
]

export const SLOTS = [
  '10:30-11:00', '11:00-11:30', '11:30-12:00', '12:00-12:30',
  '16:30-17:00', '17:00-17:30', '17:30-18:00', '18:00-18:30'
]
