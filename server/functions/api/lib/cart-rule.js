/**
 * 温区与起送校验：与小程序 utils/validate.js 是同一份规则的两份实现。
 * 后端必须再跑一次——前端校验只是体验，不是安全边界。
 */
function validateCart(items, options) {
  const opt = options || {};
  const errs = [];
  const zones = [];
  (items || []).forEach(i => { if (zones.indexOf(i.tempClass) < 0) zones.push(i.tempClass); });

  if (zones.length > 2) errs.push({ code: 1002, level: 'error', msg: '一单最多 2 个温区，请拆单' });
  if (zones.indexOf('FROZEN') >= 0 && zones.indexOf('COLD') >= 0) {
    errs.push({ code: 'TEMP_SPLIT_BOX', level: 'warn', msg: '冷冻与冷藏会分 2 个保温箱配送' });
  }
  if (zones.indexOf('AMBIENT') >= 0 && zones.length > 1) {
    errs.push({ code: 1002, level: 'error', msg: '恒温商品不能与生鲜同单' });
  }

  const valid = (items || []).filter(i => !i.invalid);
  const total = valid.reduce((s, i) => s + i.priceFen * i.qty, 0);
  const min = opt.minOrderFen || 1500;
  if (total < min) errs.push({ code: 'MIN_ORDER', level: 'error', msg: '还差 ' + ((min - total) / 100).toFixed(2) + ' 元起送' });

  (items || []).forEach(i => {
    if (i.status && i.status !== 'on') errs.push({ code: 1001, level: 'error', msg: '「' + i.title + '」已下架' });
    else if ((i.stock || 0) < i.qty) errs.push({ code: 1001, level: 'error', msg: '「' + i.title + '」库存不足' });
  });

  return { pass: !errs.some(e => e.level === 'error'), errors: errs };
}
module.exports = { validateCart };
