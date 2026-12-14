/**
 * 订阅消息（文档 §8.7 的 8 个节点）。
 * 有模板 ID 就真发；没有就只打日志——不新增集合、不阻塞主流程。
 */
const cfgLib = require('./config');

async function send(openid, tplKey, data) {
  try {
    const cfg = await cfgLib.load();
    const tplId = (cfg.subscribeTpl || {})[tplKey];
    if (!tplId || !openid) {
      console.log('[notify]', tplKey, openid, JSON.stringify(data));
      return { sent: false, reason: 'no-tpl' };
    }
    const wxServer = require('wx-server-sdk');
    await wxServer.openapi.subscribeMessage.send({
      touser: openid,
      templateId: tplId,
      page: 'pages/order-list/index',
      data: Object.keys(data).reduce((acc, k) => {
        acc[k] = { value: String(data[k]) };
        return acc;
      }, {})
    });
    return { sent: true };
  } catch (e) {
    console.log('[notify:fail]', tplKey, e.message);
    return { sent: false, reason: e.message };
  }
}

module.exports = { send };
