const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { floyd, planRoute } = require('../lib/geo');

async function plan(ctx, data) {
  let nodes = [];
  if (data.orderNos && data.orderNos.length) {
    for (const no of data.orderNos) {
      const o = await db.one(COLL.orders, { orderNo: no });
      if (o && o.address && o.address.nodeId) nodes.push(o.address.nodeId);
    }
  }
  nodes = nodes.filter((v, i) => nodes.indexOf(v) === i);
  const start = Number(data.startNodeId) || 5;
  const D = floyd();
  const r = planRoute(start, nodes.length ? nodes : [start], D);
  return { nodeSeq: r.seq, distance: r.dist, targets: nodes };
}

module.exports = { plan };
