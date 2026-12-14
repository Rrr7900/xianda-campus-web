const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const { ROUTES } = require('./router');
const auth = require('./auth');
const { BizError } = require('./lib/err');
const cfgLib = require('./lib/config');
const { COLL } = require('./lib/const');

const CORS = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type,x-openid,x-demo-openid',
  'access-control-allow-methods': 'POST,OPTIONS'
};

/**
 * 唯一业务云函数。兼容两种调用方式：
 *   1) 小程序 / 云开发 SDK：event = { action, data }
 *   2) 云开发「HTTP 访问服务」：event = { httpMethod, headers, body, ... }
 *
 * 返回体固定 { code, data, msg }；HTTP 方式再包一层 { statusCode, headers, body }。
 */
exports.main = async (event) => {
  if (event && event.httpMethod) return handleHttp(event);
  return handleAction(event, '');
};

/* ---------------------------------------------------------------- 业务核心 */

async function handleAction(event, fallbackOpenid) {
  const action = event && event.action;
  const data = (event && event.data) || {};

  try {
    // 身份：小程序走 getWXContext；Web 走调用方带来的 x-openid（没有真实微信身份时）
    const { openid, user } = await auth.current(cloud, fallbackOpenid);

    // 演示用：切换当前用户的角色（config.demoSwitch === false 时关闭）
    if (action === 'demo.setRole') {
      const cfg = await cfgLib.load();
      if (cfg.demoSwitch === false) return { code: 404, msg: '演示接口已关闭', data: null };
      const role = data.role;
      if (['user', 'rider', 'admin'].indexOf(role) < 0) {
        return { code: 1003, msg: '角色只能是 user / rider / admin', data: null };
      }
      await require('./lib/db').updateById(COLL.users, user._id, { role, updatedAt: Date.now() });
      return { code: 0, msg: 'ok', data: { ok: true, openid, role } };
    }

    const handler = ROUTES[action];
    if (!handler) return { code: 404, msg: '未知接口 ' + action, data: null };

    const ctx = { openid, user, action, data, cloud };
    const result = await handler(ctx, data);
    return { code: 0, data: result === undefined ? null : result, msg: 'ok' };
  } catch (e) {
    if (e instanceof BizError || e.code) {
      return { code: e.code || 1000, msg: e.message, data: null };
    }
    console.error('[api]', action, e);
    return { code: 500, msg: '服务开小差了，请稍后重试', data: null };
  }
}

/* ---------------------------------------------------------------- HTTP 入口 */

async function handleHttp(event) {
  const method = String(event.httpMethod || 'POST').toUpperCase();
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS, body: '', isBase64Encoded: false };
  }

  try {
    let body = event.body || '{}';
    if (event.isBase64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
    const payload = typeof body === 'string' ? JSON.parse(body || '{}') : body;

    const headers = event.headers || {};
    const headerOpenid = headers['x-openid'] || headers['X-Openid'] || '';
    const result = await handleAction(payload, headerOpenid);

    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify(result),
      isBase64Encoded: false
    };
  } catch (e) {
    return {
      statusCode: 400,
      headers: CORS,
      body: JSON.stringify({ code: 400, msg: '请求体不是合法 JSON', data: null }),
      isBase64Encoded: false
    };
  }
}
