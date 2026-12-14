const db = require('../lib/db');
const { COLL } = require('../lib/const');
const { BizError } = require('../lib/err');

/** 登录：返回身份与是否需要补地址 */
async function login(ctx) {
  const u = ctx.user;
  const addrs = await db.all(COLL.addresses, { openid: ctx.openid }, { limit: 50 });
  const hasDefault = addrs.some(a => a.isDefault);
  return {
    openid: ctx.openid,
    role: u.role || 'user',
    profile: {
      nickName: u.nickName || '',
      avatarUrl: u.avatarUrl || '',
      phone: u.phone || '',
      memberLevel: u.memberLevel || 1,
      points: u.points || 0,
      rentalBanUntil: u.rentalBanUntil || 0
    },
    needAddress: addrs.length === 0,
    addressId: hasDefault ? addrs.filter(a => a.isDefault)[0]._id : (addrs[0] ? addrs[0]._id : '')
  };
}

async function updateProfile(ctx, data) {
  const patch = { updatedAt: Date.now() };
  ['nickName', 'avatarUrl', 'phone'].forEach(k => {
    if (data[k] !== undefined) patch[k] = data[k];
  });
  await db.updateById(COLL.users, ctx.user._id, patch);
  return { ok: true };
}

/** 学生申请成为兼职配送员 */
async function applyRider(ctx, data) {
  if (!data.realName || !data.phone) throw new BizError(1003, '请填写姓名与手机号');
  await db.updateById(COLL.users, ctx.user._id, {
    role: 'rider',
    realName: data.realName,
    phone: data.phone,
    studentNo: data.studentNo || '',
    riderStatus: 'active',
    updatedAt: Date.now()
  });
  return { ok: true, role: 'rider' };
}

async function addrList(ctx) {
  const list = await db.all(COLL.addresses, { openid: ctx.openid }, { limit: 50 });
  list.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  return { list };
}

async function addrSave(ctx, data) {
  if (!data.buildingId || !data.room || !data.contact || !data.phone) {
    throw new BizError(1003, '楼栋、房间、联系人和手机号都要填');
  }
  const now = Date.now();
  const patch = {
    campusId: data.campusId || 'C1',
    areaId: data.areaId || 'A1',
    buildingId: data.buildingId,
    room: data.room,
    contact: data.contact,
    phone: data.phone,
    tag: data.tag || '宿舍',
    isDefault: !!data.isDefault,
    updatedAt: now
  };

  let id = data._id;
  if (id) {
    await db.updateById(COLL.addresses, id, patch);
  } else {
    patch.openid = ctx.openid;
    patch.createdAt = now;
    id = await db.add(COLL.addresses, patch);
    // 第一条地址自动设为默认
    const count = await db.count(COLL.addresses, { openid: ctx.openid });
    if (count === 1) {
      await db.updateById(COLL.addresses, id, { isDefault: true });
      patch.isDefault = true;
    }
  }
  if (patch.isDefault) {
    const all = await db.all(COLL.addresses, { openid: ctx.openid }, { limit: 50 });
    for (const a of all) {
      if (a._id !== id && a.isDefault) await db.updateById(COLL.addresses, a._id, { isDefault: false });
    }
  }
  return { _id: id };
}

async function addrRemove(ctx, data) {
  const doc = await db.byId(COLL.addresses, data._id);
  if (!doc || doc.openid !== ctx.openid) throw new BizError(404, '地址不存在');
  await db.db.collection(COLL.addresses).doc(data._id).remove();
  return { ok: true };
}

async function addrSetDefault(ctx, data) {
  const all = await db.all(COLL.addresses, { openid: ctx.openid }, { limit: 50 });
  for (const a of all) {
    await db.updateById(COLL.addresses, a._id, { isDefault: a._id === data._id });
  }
  return { ok: true };
}

module.exports = { login, updateProfile, applyRider, addrList, addrSave, addrRemove, addrSetDefault };
