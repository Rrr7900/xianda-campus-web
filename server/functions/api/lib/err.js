/** 业务异常：抛出去会被 index.js 统一转成 {code,msg}，不会 500 */
class BizError extends Error {
  constructor(code, msg) {
    super(msg || '业务异常');
    this.code = code || 1000;
  }
}

module.exports = { BizError };
