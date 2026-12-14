const { one } = require('./db');

/**
 * 幂等查询：同一个 idemKey 已经在某张事件表里出现过，就把它上次的结果还回去。
 * 用于「创建类」动作（order.create / rental.create）：避免弱网双击出两单。
 */
async function findExisting(eventColl, idemKey) {
  if (!idemKey) return null;
  return one(eventColl, { idemKey });
}

module.exports = { findExisting };
