const { TEMP_BASE } = require('./const');

const BASE = TEMP_BASE;

/**
 * 断链判定（文档 §10.2）：连续越界分级、累计越界判断链。
 * readings: [{temp(0.1℃), at(ms)}] 升序
 */
function judge(readings, tempClass) {
  if (!readings || !readings.length) {
    return { min: null, max: null, avg: null, maxDeviation: 0, alarmCount: 0, level: 0, brokenChain: false, conclusion: 'PASS', cumMin: 0 };
  }
  const base = BASE[tempClass] || BASE.COLD;
  const lo = base[0];
  const hi = base[1];

  let maxDev = 0;
  let runStart = null;
  let runMin = 0;
  let cumMin = 0;
  let level = 0;
  let alarms = 0;

  readings.forEach(r => {
    const dev = r.temp < lo ? lo - r.temp : r.temp > hi ? r.temp - hi : 0;
    if (dev > maxDev) maxDev = dev;
    if (dev > 0) {
      if (runStart === null) runStart = r.at;
      runMin = (r.at - runStart) / 60000;
      cumMin += 1;
      if (runMin >= 5 && level < 1) { level = 1; alarms++; }
      if (runMin >= 10 && level < 2) { level = 2; alarms++; }
    } else {
      runStart = null;
      runMin = 0;
    }
  });

  const temps = readings.map(r => r.temp);
  const broken = cumMin > 30;
  const min = Math.min.apply(null, temps);
  const max = Math.max.apply(null, temps);
  const avg = Math.round(temps.reduce((s, v) => s + v, 0) / temps.length);

  return {
    min, max, avg,
    maxDeviation: maxDev,
    alarmCount: alarms,
    level,
    cumMin,
    brokenChain: broken,
    conclusion: broken ? 'BROKEN' : level >= 2 ? 'RISK' : 'PASS'
  };
}

/** 单个读数是否在基线内（发货拦截用） */
function inBase(temp, tempClass) {
  const base = BASE[tempClass] || BASE.COLD;
  return temp >= base[0] && temp <= base[1];
}

module.exports = { judge, inBase, BASE };
