const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

/** 取一条（没有就返回 null） */
async function one(coll, query, orderBy) {
  let q = db.collection(coll).where(query);
  if (orderBy) q = q.orderBy(orderBy.field, orderBy.desc ? 'desc' : 'asc');
  const r = await q.limit(1).get();
  return r.data[0] || null;
}

async function byId(coll, id) {
  try {
    const r = await db.collection(coll).doc(id).get();
    return r.data || null;
  } catch (e) {
    return null;
  }
}

async function all(coll, query, opt) {
  const o = opt || {};
  let q = db.collection(coll).where(query || {});
  if (o.orderBy) q = q.orderBy(o.orderBy.field, o.orderBy.desc ? 'desc' : 'asc');
  q = q.skip(o.skip || 0).limit(o.limit || 20);
  const r = await q.get();
  return r.data || [];
}

async function count(coll, query) {
  const r = await db.collection(coll).where(query || {}).count();
  return r.total || 0;
}

async function add(coll, data) {
  const r = await db.collection(coll).add({ data });
  return r._id;
}

async function updateById(coll, id, data) {
  await db.collection(coll).doc(id).update({ data });
}

async function updateWhere(coll, query, data) {
  const r = await db.collection(coll).where(query).update({ data });
  return r.stats ? r.stats.updated : 0;
}

/** 事务包装：没有 runTransaction 时退化为顺序执行（便于本地跑验收脚本） */
async function tx(fn) {
  if (typeof db.runTransaction === 'function') {
    return db.runTransaction(inner => fn(inner));
  }
  return fn(db);
}

module.exports = { cloud, db, _, one, byId, all, count, add, updateById, updateWhere, tx };
