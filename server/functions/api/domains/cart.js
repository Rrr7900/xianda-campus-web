const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');
const { validateCart } = require('../lib/cart-rule');

async function cartDoc(openid) {
  return db.one(COLL.carts, { openid });
}

/** 购物车 + 商品详情合并成「可展示、可算价」的条目 */
async function hydrate(items) {
  const out = [];
  for (const it of items || []) {
    const p = await db.byId(COLL.products, it.productId);
    if (!p) continue;
    out.push({
      productId: p._id,
      title: p.title,
      subtitle: p.subtitle || '',
      image: (p.images && p.images[0]) || '',
      priceFen: p.priceFen,
      tempClass: p.tempClass,
      spec: p.spec || '',
      origin: p.origin || '',
      unit: p.unit || '份',
      stock: p.stock || 0,
      status: p.status,
      qty: it.qty,
      amountFen: p.priceFen * it.qty,
      invalid: p.status !== 'on' || (p.stock || 0) < it.qty
    });
  }
  return out;
}

function summaryOf(rows) {
  const goodsFen = rows.filter(r => !r.invalid).reduce((s, r) => s + r.amountFen, 0);
  const count = rows.reduce((s, r) => s + r.qty, 0);
  return {
    goodsFen,
    count,
    deliveryFen: goodsFen > 0 ? 200 : 0,
    payableFen: goodsFen > 0 ? goodsFen + 200 : 0
  };
}

async function get(ctx) {
  const doc = await cartDoc(ctx.openid);
  const rows = await hydrate(doc ? doc.items : []);
  return { items: rows, summary: summaryOf(rows) };
}

async function add(ctx, data) {
  if (!data.productId) throw new BizError(1003, '缺少商品');
  const qty = Math.max(1, Number(data.qty) || 1);
  const p = await db.byId(COLL.products, data.productId);
  if (!p || p.status !== 'on') throw new BizError(404, '商品已下架');

  const doc = await cartDoc(ctx.openid);
  if (!doc) {
    await db.add(COLL.carts, {
      openid: ctx.openid,
      items: [{ productId: data.productId, qty: Math.min(qty, p.stock || 1), at: Date.now() }],
      updatedAt: Date.now()
    });
  } else {
    const items = (doc.items || []).slice();
    const hit = items.filter(i => i.productId === data.productId)[0];
    if (hit) hit.qty = Math.min(hit.qty + qty, p.stock || hit.qty);
    else items.push({ productId: data.productId, qty: Math.min(qty, p.stock || 1), at: Date.now() });
    await db.updateById(COLL.carts, doc._id, { items, updatedAt: Date.now() });
  }
  const next = await get(ctx);
  return { count: next.summary.count };
}

async function update(ctx, data) {
  const doc = await cartDoc(ctx.openid);
  if (!doc) return { count: 0 };
  const qty = Math.max(0, Number(data.qty) || 0);
  let items = (doc.items || []).slice();
  if (qty === 0) items = items.filter(i => i.productId !== data.productId);
  else items = items.map(i => (i.productId === data.productId ? Object.assign({}, i, { qty }) : i));
  await db.updateById(COLL.carts, doc._id, { items, updatedAt: Date.now() });
  const next = await get(ctx);
  return { count: next.summary.count };
}

async function remove(ctx, data) {
  return update(ctx, { productId: data.productId, qty: 0 });
}

async function validate(ctx) {
  const doc = await cartDoc(ctx.openid);
  const rows = await hydrate(doc ? doc.items : []);
  const cfg = await require('../lib/config').load();
  const r = validateCart(rows, { minOrderFen: cfg.minOrderFen });
  return { pass: r.pass, errors: r.errors };
}

module.exports = { get, add, update, remove, validate, hydrate, summaryOf };
