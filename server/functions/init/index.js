const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const DAY = 86400000;

/* ---------------------------------------------------------------- 种子数据 */

const CATEGORIES = [
  { _id: 'c1', name: '鲜果切', icon: '🍓', sort: 1, tempClass: 'COLD' },
  { _id: 'c2', name: '乳品蛋品', icon: '🥛', sort: 2, tempClass: 'COLD' },
  { _id: 'c3', name: '肉禽海鲜', icon: '🥩', sort: 3, tempClass: 'FROZEN' },
  { _id: 'c4', name: '预制速食', icon: '🥟', sort: 4, tempClass: 'FROZEN' },
  { _id: 'c5', name: '冷藏药品', icon: '💊', sort: 5, tempClass: 'AMBIENT' },
  { _id: 'c6', name: '保温包材', icon: '🧊', sort: 6, tempClass: 'AMBIENT' }
];

function product(id, title, categoryId, tempClass, origin, shelfLifeDays, storageTempText, priceFen, spec, unit, tone) {
  return {
    _id: id, title, subtitle: '', images: [], categoryId, tempClass,
    origin, shelfLifeDays, storageTempText,
    productionDate: Date.now() - DAY,
    expireAt: Date.now() + shelfLifeDays * DAY,
    batchNo: 'PB' + id.toUpperCase(),
    priceFen, memberPriceFen: priceFen,
    stock: 60, unit: unit || '份', spec,
    status: 'on', sales: Math.floor(Math.random() * 40) + 5,
    tags: [], tone: tone || '#DCEEFA',
    createdAt: Date.now(), updatedAt: Date.now()
  };
}

const PRODUCTS = [
  product('p01', '红心火龙果（鲜切）', 'c1', 'COLD', '海南三亚', 2, '0~4℃', 1280, '200g', '盒', '#FDECEC'),
  product('p02', '纯牛奶', 'c2', 'COLD', '内蒙古呼和浩特', 21, '2~6℃', 350, '250ml', '盒', '#EAF4FD'),
  product('p03', '原味酸奶', 'c2', 'COLD', '内蒙古呼和浩特', 21, '2~6℃', 450, '100g×4', '提', '#EFF6FB'),
  product('p04', '供港鲜鸡蛋', 'c2', 'COLD', '江西南昌', 30, '0~8℃', 990, '10 枚', '盒', '#FBF3E6'),
  product('p05', '黑椒牛柳（腌制）', 'c3', 'COLD', '江西南昌', 3, '0~4℃', 1990, '250g', '盒', '#F3E9EA'),
  product('p06', '车厘子', 'c1', 'COLD', '智利', 7, '0~4℃', 3990, '500g', '盒', '#F7E7EC'),
  product('p07', '黑虎虾', 'c3', 'FROZEN', '厄瓜多尔', 365, '≤-18℃', 4990, '300g', '袋', '#E6EEF7'),
  product('p08', '速冻水饺（三鲜）', 'c4', 'FROZEN', '山东青岛', 365, '≤-18℃', 1490, '500g', '袋', '#EAF1F8'),
  product('p09', '冰淇淋（香草）', 'c4', 'FROZEN', '上海', 540, '≤-18℃', 690, '90g', '支', '#EEF3FA'),
  product('p10', '冷鲜牛腩块', 'c3', 'FROZEN', '内蒙古', 365, '≤-18℃', 3280, '500g', '袋', '#E9EDF4'),
  product('p11', '黑巧克力', 'c5', 'AMBIENT', '比利时', 365, '15~22℃', 1890, '100g', '块', '#F1EDE6'),
  product('p12', '保冷冰袋（可循环）', 'c6', 'AMBIENT', '南昌', 3650, '常温', 200, '1 个', '个', '#E8F2F6')
];

const STATIONS = [
  { _id: 'S1', name: '北区驿站', type: 'station', nodeId: 5, tempZones: ['COLD', 'FROZEN'], open: '08:00-22:00' },
  { _id: 'S2', name: '1 栋自提柜', type: 'locker', nodeId: 1, tempZones: ['COLD', 'FROZEN'], slots: 4, open: '24h' },
  { _id: 'S3', name: '图书馆取还点', type: 'rental', nodeId: 10, tempZones: ['COLD'], open: '08:00-21:00' },
  { _id: 'S4', name: '4 栋取还点', type: 'rental', nodeId: 4, tempZones: ['COLD', 'FROZEN'], open: '08:00-21:00' }
];

const SENSORS = [
  { _id: 'S001', sensorNo: 'S001', mac: 'AA:BB:CC:00:01', boxNo: 'B001', battery: 92, calibAt: Date.now() },
  { _id: 'S002', sensorNo: 'S002', mac: 'AA:BB:CC:00:02', boxNo: 'B002', battery: 88, calibAt: Date.now() },
  { _id: 'S003', sensorNo: 'S003', mac: 'AA:BB:CC:00:03', boxNo: 'B003', battery: 95, calibAt: Date.now() },
  { _id: 'S004', sensorNo: 'S004', mac: 'AA:BB:CC:00:04', boxNo: 'B004', battery: 76, calibAt: Date.now() },
  { _id: 'S005', sensorNo: 'S005', mac: 'AA:BB:CC:00:05', boxNo: 'B005', battery: 81, calibAt: Date.now() },
  { _id: 'S006', sensorNo: 'S006', mac: 'AA:BB:CC:00:06', boxNo: 'B006', battery: 99, calibAt: Date.now() }
];

const BOXES = [
  { _id: 'B001', boxNo: 'B001', tempClass: 'COLD', sensorNo: 'S001', status: '在库' },
  { _id: 'B002', boxNo: 'B002', tempClass: 'COLD', sensorNo: 'S002', status: '在库' },
  { _id: 'B003', boxNo: 'B003', tempClass: 'COLD', sensorNo: 'S003', status: '在库' },
  { _id: 'B004', boxNo: 'B004', tempClass: 'COLD', sensorNo: 'S004', status: '在库' },
  { _id: 'B005', boxNo: 'B005', tempClass: 'FROZEN', sensorNo: 'S005', status: '在库' },
  { _id: 'B006', boxNo: 'B006', tempClass: 'FROZEN', sensorNo: 'S006', status: '在库' }
];

/** 可租设备台账（文档 §11.4 的 7 条） */
const EQUIPMENTS = [
  { _id: 'EQ-B01', equipmentNo: 'EQ-B01', type: 'BOX_M', spec: '30L', tempClass: 'COLD', stationId: 'S1', depositFen: 4000, rentFenPerDay: 400, sensorNo: 'S007' },
  { _id: 'EQ-B02', equipmentNo: 'EQ-B02', type: 'BOX_L', spec: '45L', tempClass: 'FROZEN', stationId: 'S1', depositFen: 6000, rentFenPerDay: 600, sensorNo: 'S008' },
  { _id: 'EQ-B03', equipmentNo: 'EQ-B03', type: 'BOX_M', spec: '30L', tempClass: 'COLD', stationId: 'S2', depositFen: 4000, rentFenPerDay: 400, sensorNo: '' },
  { _id: 'EQ-B04', equipmentNo: 'EQ-B04', type: 'BOX_L', spec: '45L', tempClass: 'FROZEN', stationId: 'S3', depositFen: 6000, rentFenPerDay: 600, sensorNo: '' },
  { _id: 'EQ-I01', equipmentNo: 'EQ-I01', type: 'ICE', spec: '400g', tempClass: 'FROZEN', stationId: 'S1', depositFen: 500, rentFenPerDay: 100, sensorNo: '' },
  { _id: 'EQ-I02', equipmentNo: 'EQ-I02', type: 'ICE', spec: '400g', tempClass: 'FROZEN', stationId: 'S3', depositFen: 500, rentFenPerDay: 100, sensorNo: '' },
  { _id: 'EQ-G01', equipmentNo: 'EQ-G01', type: 'BAG', spec: '5L', tempClass: 'COLD', stationId: 'S4', depositFen: 1500, rentFenPerDay: 200, sensorNo: '' }
];

const GLOBAL = {
  _id: 'global',
  PAY_MODE: 'mock',
  demoSwitch: true,        // Web 演示用：允许「我的」里切换身份；上线前改成 false
  subMchId: '',
  minOrderFen: 1500,
  deliveryFen: 200,
  slots: ['10:30-11:00', '11:00-11:30', '11:30-12:00', '12:00-12:30',
          '16:30-17:00', '17:00-17:30', '17:30-18:00', '18:00-18:30'],
  tempBase: { COLD: [0, 80], FROZEN: [-300, -180], AMBIENT: [150, 250] },
  alarmRule: { l1Min: 5, l2Min: 10, brokenCumMin: 30, sampleSec: 60 },
  keepFee: { freeHours: 2, perHourFen: 100, capFen: 500 },
  batch: { maxOrdersPerRider: 8, minOrders: 3, acceptTimeoutSec: 30, maxInflight: 3 },
  rental: {
    types: {
      BOX_M: { depositFen: 4000, rentFenPerDay: 400, spec: '30L' },
      BOX_L: { depositFen: 6000, rentFenPerDay: 600, spec: '45L' },
      ICE: { depositFen: 500, rentFenPerDay: 100, spec: '400g' },
      BAG: { depositFen: 1500, rentFenPerDay: 200, spec: '5L' }
    },
    maxDays: 7, overdueRate: 1.5, pickupTimeoutHours: 24, returnCodeHours: 24, inspectSlaHours: 2,
    gradeDeduction: { A: 0, B: 1000, C: 0.3, D: 1.0 },
    banAfterOverdueTimes: 3, banDays: 90
  },
  buildings: [
    { id: 'b1', name: '北区1栋', nodeId: 1 }, { id: 'b2', name: '北区2栋', nodeId: 2 },
    { id: 'b3', name: '北区3栋', nodeId: 3 }, { id: 'b4', name: '北区4栋', nodeId: 4 },
    { id: 'b5', name: '北区5栋', nodeId: 5 }, { id: 'b6', name: '北区6栋', nodeId: 6 },
    { id: 'b7', name: '北区7栋', nodeId: 7 }, { id: 'b8', name: '北区8栋', nodeId: 8 },
    { id: 'b9', name: '北区9栋', nodeId: 9 }, { id: 'b12', name: '北区12栋', nodeId: 12 },
    { id: 'b13', name: '北区13栋', nodeId: 13 }, { id: 'b14', name: '北区14栋', nodeId: 14 },
    { id: 'lib', name: '图书馆', nodeId: 10 }, { id: 'lab', name: '实验楼', nodeId: 11 }
  ],
  subscribeTpl: { order_paid: '', order_accepted: '', order_picked: '', order_delivered: '', temp_alarm: '', review_invite: '', rental_due: '', rental_returned: '' }
};

const ROUTE = {
  _id: 'route',
  warehouseNodeId: 5,
  stationNodeIds: [10],
  nodes: [
    { id: 1, name: '北区1栋' }, { id: 2, name: '北区2栋' }, { id: 3, name: '北区3栋' },
    { id: 4, name: '北区4栋' }, { id: 5, name: '北区驿站' }, { id: 6, name: '北区6栋' },
    { id: 7, name: '北区7栋' }, { id: 8, name: '北区8栋' }, { id: 9, name: '北区9栋' },
    { id: 10, name: '图书馆' }, { id: 11, name: '实验楼' }, { id: 12, name: '北区12栋' },
    { id: 13, name: '北区13栋' }, { id: 14, name: '北区14栋' }
  ],
  edges: [
    { u: 1, v: 2, w: 2.5 }, { u: 2, v: 3, w: 7.5 }, { u: 2, v: 5, w: 4.0 }, { u: 2, v: 9, w: 6.5 },
    { u: 3, v: 4, w: 4.0 }, { u: 4, v: 5, w: 6.5 }, { u: 4, v: 11, w: 3.0 }, { u: 5, v: 8, w: 7.0 },
    { u: 5, v: 10, w: 1.5 }, { u: 6, v: 7, w: 4.0 }, { u: 6, v: 10, w: 3.0 }, { u: 7, v: 8, w: 2.5 },
    { u: 10, v: 12, w: 3.5 }, { u: 11, v: 12, w: 5.5 }, { u: 11, v: 14, w: 5.0 },
    { u: 12, v: 13, w: 4.5 }, { u: 13, v: 14, w: 7.0 }
  ]
};

const DATASETS = [
  ['categories', CATEGORIES],
  ['products', PRODUCTS],
  ['stations', STATIONS],
  ['sensors', SENSORS],
  ['boxes', BOXES],
  ['equipments', EQUIPMENTS]
];

/* ---------------------------------------------------------------- 主入口 */

exports.main = async (event) => {
  const action = event.action || 'seed';

  if (action === 'promote') {
    // 把当前调用者提升为 rider / admin，用于验收时切角色
    const ctx = cloud.getWXContext();
    const role = event.role || 'admin';
    const r = await db.collection('users').where({ openid: ctx.OPENID }).get();
    if (!r.data.length) {
      await db.collection('users').add({
        data: { openid: ctx.OPENID, nickName: '', role, points: 0, memberLevel: 1, status: 'active', createdAt: Date.now() }
      });
    } else {
      await db.collection('users').doc(r.data[0]._id).update({ data: { role } });
    }
    return { ok: true, openid: ctx.OPENID, role };
  }

  if (action === 'resetUser') {
    const ctx = cloud.getWXContext();
    const r = await db.collection('users').where({ openid: ctx.OPENID }).get();
    if (r.data.length) await db.collection('users').doc(r.data[0]._id).update({ data: { role: 'user' } });
    return { ok: true, role: 'user' };
  }

  // 默认：写种子（已存在的跳过，可重复执行）
  const report = {};
  for (const [coll, rows] of DATASETS) {
    report[coll] = { inserted: 0, skipped: 0 };
    for (const row of rows) {
      if (coll === 'equipments') {
        row.status = row.status || 'IDLE';
        row.currentRentalNo = '';
        row.rentCount = 0;
        row.createdAt = row.createdAt || Date.now();
      }
      const exist = await db.collection(coll).doc(row._id).get().catch(() => null);
      if (exist && exist.data) { report[coll].skipped++; continue; }
      await db.collection(coll).add({ data: row });
      report[coll].inserted++;
    }
  }

  for (const doc of [GLOBAL, ROUTE]) {
    const coll = 'config';
    const exist = await db.collection(coll).doc(doc._id).get().catch(() => null);
    if (exist && exist.data) {
      await db.collection(coll).doc(doc._id).update({ data: doc });
      report[coll] = report[coll] || {};
      report[coll][doc._id] = 'updated';
    } else {
      await db.collection(coll).add({ data: doc });
      report[coll] = report[coll] || {};
      report[coll][doc._id] = 'inserted';
    }
  }

  return { ok: true, report };
};
