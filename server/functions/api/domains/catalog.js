const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');
const { slice } = require('../lib/page');

async function categories() {
  const list = await db.all(COLL.categories, {}, { limit: 50, orderBy: { field: 'sort', desc: false } });
  return { list };
}

/** 列表：状态上架 + 分类 + 关键词，排序在内存里做（商品量级小，换来可读的排序规则） */
async function products(ctx, data) {
  const where = { status: 'on' };
  if (data.categoryId) where.categoryId = data.categoryId;

  let list = await db.all(COLL.products, where, { limit: 100 });
  const kw = (data.keyword || '').trim();
  if (kw) {
    list = list.filter(p => (p.title + ' ' + (p.subtitle || '') + ' ' + (p.origin || '')).indexOf(kw) >= 0);
  }

  const sort = data.sort || 'sales';
  list.sort((a, b) => {
    if (sort === 'price') return a.priceFen - b.priceFen;
    if (sort === 'expire') return (a.expireAt || 0) - (b.expireAt || 0);
    return (b.sales || 0) - (a.sales || 0);
  });

  const page = slice(list, data.pageSize || 20, data.cursor);
  page.list = page.list.map(p => Object.assign({}, p, { stockShort: (p.stock || 0) <= 0 }));
  return page;
}

async function detail(ctx, data) {
  const p = await db.byId(COLL.products, data.productId);
  if (!p) throw new BizError(404, '商品不存在');

  // 当前温度：取最近一条同温区的读数（有探针时是真实的，没有就是 null）
  const reading = await db.one(COLL.tempReadings, { tempClass: p.tempClass }, { field: 'at', desc: true });
  const trace = {
    batchNo: p.batchNo || '',
    origin: p.origin || '',
    productionDate: p.productionDate || null,
    expireAt: p.expireAt || null,
    shelfLifeDays: p.shelfLifeDays || 0,
    storageTempText: p.storageTempText || ''
  };
  return { product: p, tempNow: reading ? reading.temp : null, trace };
}

async function search(ctx, data) {
  return products(ctx, { keyword: data.keyword, pageSize: 20 });
}

module.exports = { categories, products, detail, search };
