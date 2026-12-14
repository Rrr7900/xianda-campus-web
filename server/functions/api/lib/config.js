const { db, one } = require('./db');
const { COLL } = require('./const');

let cache = null;

/** 全局配置（config 集合 _id='global'），进程内缓存 5 分钟 */
async function load(force) {
  if (cache && !force && Date.now() - cache.at < 300000) return cache.data;
  const doc = await one(COLL.config, { _id: 'global' });
  const data = doc || {
    PAY_MODE: 'mock',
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
      maxDays: 7, overdueRate: 1.5, pickupTimeoutHours: 24,
      returnCodeHours: 24, inspectSlaHours: 2,
      gradeDeduction: { A: 0, B: 1000, C: 0.3, D: 1.0 },
      banAfterOverdueTimes: 3, banDays: 90
    },
    subscribeTpl: {}
  };
  cache = { at: Date.now(), data };
  return data;
}

module.exports = { load };
