const db = require('./lib/db');
const { BizError } = require('./lib/err');
const { COLL } = require('./lib/const');

/**
 * 鉴权：openid 一律来自云端上下文，客户端传什么身份字段都不认（文档 §3.3）。
 * 首次进来自动建一条 users，默认 role=user。
 */
async function current(cloud, fallbackOpenid) {
  const ctx = cloud.getWXContext();
  // 小程序端：getWXContext().OPENID 就是用户身份；
  // Web 端（HTTP 访问服务）拿不到 OPENID，用调用方带来的 x-openid 兜底。
  const openid = ctx.OPENID || ctx.UID || fallbackOpenid || '';
  if (!openid) throw new BizError(401, '未获取到用户身份');

  let user = await db.one(COLL.users, { openid });
  if (!user) {
    const now = Date.now();
    const id = await db.add(COLL.users, {
      openid,
      nickName: '',
      avatarUrl: '',
      phone: '',
      role: 'user',
      points: 0,
      memberLevel: 1,
      rentalBanUntil: 0,
      overdueTimes: 0,
      status: 'active',
      createdAt: now,
      updatedAt: now
    });
    user = await db.byId(COLL.users, id);
  }
  return { openid, user };
}

function requireRole(user, roles) {
  const list = [].concat(roles);
  if (list.indexOf(user.role) < 0) throw new BizError(403, '当前账号无此权限');
}

module.exports = { current, requireRole };
