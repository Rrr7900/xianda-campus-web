/** 统一分页：cursor 是不透明偏移量，客户端原样回传即可 */
function slice(list, pageSize, cursor) {
  const off = Number(cursor || 0) || 0;
  const size = pageSize || 20;
  const items = list.slice(off, off + size);
  const next = off + size < list.length ? String(off + size) : '';
  return { list: items, nextCursor: next };
}
module.exports = { slice };
