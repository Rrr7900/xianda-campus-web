const { COLL, ORDER_STATUS, RENTAL_STATUS, EQUIP_STATUS } = require('./const');
const { BizError } = require('./err');
const db = require('./db');
const notify = require('./notify');
const { DAY } = require('./const');

/* ============================================================
 * 订单流转表（文档 §5.2 的代码化）
 * ============================================================ */
const ORDER_TRANSITIONS = [
  {
    from: ORDER_STATUS.PENDING_PAY, to: ORDER_STATUS.PENDING_ACCEPT, event: 'pay.notify',
    guard: async (o) => {
      if (!o.amount || o.amount.payableFen <= 0) throw new BizError(1003, '订单金额异常');
    },
    stamp: 'paidAt',
    effect: async (tx, o, payload, at) => {
      // 进调度池：按「时段 + 楼栋」聚成配送任务（波次）
      const taskNo = await assignTask(o, at);
      await notify.send(o.openid, 'order_paid', { orderNo: o.orderNo, slot: o.expectSlot });
      return { ok: true, taskNo };
    }
  },
  {
    from: ORDER_STATUS.PENDING_PAY, to: ORDER_STATUS.CANCELED, event: 'closeOrder',
    guard: async (o) => {
      if (o.status !== ORDER_STATUS.PENDING_PAY) throw new BizError(1003, '当前状态不可关闭');
    },
    stamp: 'canceledAt',
    patch: () => ({ cancelReason: '超时未支付' }),
    effect: async (tx, o) => {
      // 回补库存
      for (const it of o.items || []) {
        await tx.collection(COLL.products).doc(it.productId).update({
          data: { stock: db._.inc(it.qty), sales: db._.inc(-it.qty) }
        });
      }
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.PENDING_PAY, to: ORDER_STATUS.CANCELED, event: 'order.cancel',
    guard: async () => true,
    stamp: 'canceledAt',
    patch: (o, payload) => ({ cancelReason: payload.reason || '用户取消' }),
    effect: async (tx, o) => {
      for (const it of o.items || []) {
        await tx.collection(COLL.products).doc(it.productId).update({
          data: { stock: db._.inc(it.qty), sales: db._.inc(-it.qty) }
        });
      }
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.PENDING_ACCEPT, to: ORDER_STATUS.ACCEPTED, event: 'delivery.accept',
    guard: async (o, payload, role) => {
      if (role !== 'rider') throw new BizError(403, '只有骑手能接单');
      if (o.delivery && o.delivery.riderId) throw new BizError(1003, '这一单已被接走');
    },
    stamp: 'acceptedAt',
    effect: async (tx, o, payload) => {
      await tx.collection(COLL.orders).doc(o._id).update({
        data: { 'delivery.riderId': payload.riderId }
      });
      await tx.collection(COLL.deliveries).where({ taskNo: o.delivery.taskNo }).update({
        data: { riderId: payload.riderId, status: 'ACCEPTED', acceptedAt: Date.now() }
      });
      await notify.send(o.openid, 'order_accepted', { orderNo: o.orderNo });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.ACCEPTED, to: ORDER_STATUS.PICKING, event: 'delivery.startPicking',
    guard: async () => true,
    effect: async () => ({ ok: true })
  },
  {
    from: ORDER_STATUS.PICKING, to: ORDER_STATUS.OUTBOUND, event: 'delivery.outbound',
    guard: async (o) => {
      if (!o.delivery || !o.delivery.boxId) throw new BizError(1003, '还没绑定保温箱与探针');
    },
    effect: async (tx, o) => {
      await tx.collection(COLL.deliveries).where({ taskNo: o.delivery.taskNo }).update({
        data: { boxId: o.delivery.boxId, sensorNo: o.delivery.sensorNo, status: 'OUTBOUND' }
      });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.OUTBOUND, to: ORDER_STATUS.DELIVERING, event: 'delivery.pickup',
    guard: async (o) => {
      if (!o.delivery || !o.delivery.sensorNo) throw new BizError(1003, '未绑定探针，无法开始配送');
    },
    stamp: 'pickedAt',
    effect: async (tx, o) => {
      await tx.collection(COLL.deliveries).where({ taskNo: o.delivery.taskNo }).update({
        data: { status: 'PICKED', pickedAt: Date.now() }
      });
      if (o.delivery.boxId) {
        await tx.collection(COLL.boxes).where({ boxNo: o.delivery.boxId }).update({ data: { status: '在途' } });
      }
      await notify.send(o.openid, 'order_picked', { orderNo: o.orderNo });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.DELIVERING, to: ORDER_STATUS.DELIVERED, event: 'delivery.deliver',
    guard: async (o, payload) => {
      if (!payload || (!payload.photo && !payload.lockerSlot && payload.mode !== 'face')) {
        throw new BizError(1003, '缺少送达凭证');
      }
    },
    stamp: 'deliveredAt',
    patch: (o, payload) => ({
      'delivery.deliveredMode': payload.mode || 'face',
      'delivery.proof': payload.photo || ''
    }),
    effect: async (tx, o) => {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await tx.collection(COLL.orders).doc(o._id).update({
        data: { 'delivery.pickupCode': code, 'delivery.pickupDeadline': Date.now() + 2 * 3600000 }
      });
      await tx.collection(COLL.deliveries).where({ taskNo: o.delivery.taskNo }).update({
        data: { status: 'DELIVERED', deliveredAt: Date.now() }
      });
      if (o.delivery.boxId) {
        await tx.collection(COLL.boxes).where({ boxNo: o.delivery.boxId }).update({ data: { status: '在库' } });
      }
      // 结算温度摘要：这条单到底有没有断链，落库供列表与报告复用
      const { judge } = require('./temperature');
      const tempClass = (o.items[0] && o.items[0].snapshot.tempClass) || 'COLD';
      const rs = await db.all(COLL.tempReadings, { orderNo: o.orderNo }, { limit: 400, orderBy: { field: 'at', desc: false } });
      const j = judge(rs, tempClass);
      await tx.collection(COLL.orders).doc(o._id).update({
        data: {
          temp: {
            min: j.min, max: j.max, avg: j.avg,
            maxDeviation: j.maxDeviation, alarmCount: j.alarmCount,
            brokenChain: j.brokenChain, conclusion: j.conclusion
          }
        }
      });
      await notify.send(o.openid, 'order_delivered', { orderNo: o.orderNo, code });
      return { ok: true, pickupCode: code };
    }
  },
  {
    from: ORDER_STATUS.DELIVERING, to: ORDER_STATUS.ABNORMAL, event: 'delivery.abnormal',
    guard: async () => true,
    effect: async (tx, o, payload) => {
      await tx.collection(COLL.orders).doc(o._id).update({
        data: { abnormal: { type: payload.type, desc: payload.desc, at: Date.now() } }
      });
      await notify.send(o.openid, 'temp_alarm', { orderNo: o.orderNo, desc: payload.desc });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.DELIVERED, to: ORDER_STATUS.COMPLETED, event: 'order.confirm',
    guard: async () => true,
    stamp: 'completedAt',
    effect: async (tx, o) => {
      await notify.send(o.openid, 'review_invite', { orderNo: o.orderNo });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.DELIVERED, to: ORDER_STATUS.COMPLETED, event: 'autoConfirm',
    guard: async () => true,
    stamp: 'completedAt',
    effect: async () => ({ ok: true })
  },
  {
    from: ORDER_STATUS.DELIVERED, to: ORDER_STATUS.AFTERSALE, event: 'order.aftersale',
    guard: async (o) => {
      if (Date.now() - (o.deliveredAt || 0) > 48 * 3600000) throw new BizError(1003, '已超过 48 小时售后窗口');
    },
    effect: async () => ({ ok: true })
  },
  {
    from: ORDER_STATUS.ABNORMAL, to: ORDER_STATUS.REFUNDED, event: 'admin.refund',
    guard: async (o, payload, role) => {
      if (role !== 'admin') throw new BizError(403, '只有管理员能退款');
    },
    effect: async (tx, o, payload) => {
      await tx.collection(COLL.orders).doc(o._id).update({
        data: { refund: { fen: o.amount.paidFen, at: Date.now(), reason: payload.reason || '' } }
      });
      return { ok: true };
    }
  },
  {
    from: ORDER_STATUS.ABNORMAL, to: ORDER_STATUS.ACCEPTED, event: 'admin.redispatch',
    guard: async (o, payload, role) => {
      if (role !== 'admin') throw new BizError(403, '只有管理员能改派');
    },
    effect: async (tx, o, payload) => {
      await tx.collection(COLL.deliveries).where({ taskNo: o.delivery.taskNo }).update({
        data: { riderId: payload.riderId || '', status: 'PENDING' }
      });
      return { ok: true };
    }
  }
];

/* ============================================================
 * 租赁流转表（文档 §5.6 的代码化）
 * ============================================================ */
const RENTAL_TRANSITIONS = [
  {
    from: RENTAL_STATUS.PENDING_PAY, to: RENTAL_STATUS.PENDING_PICKUP, event: 'rental.pay',
    guard: async () => true,
    stamp: 'paidAt',
    effect: async (tx, r) => {
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.RESERVED, currentRentalNo: r.rentalNo }
        });
      }
      await notify.send(r.openid, 'rental_paid', { rentalNo: r.rentalNo });
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.PENDING_PAY, to: RENTAL_STATUS.CANCELED, event: 'rental.cancel',
    guard: async () => true,
    stamp: 'canceledAt',
    patch: () => ({ cancelReason: '用户取消' }),
    effect: async (tx, r) => {
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.IDLE, currentRentalNo: '' }
        });
      }
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.PENDING_PAY, to: RENTAL_STATUS.CANCELED, event: 'closeRental',
    guard: async () => true,
    stamp: 'canceledAt',
    patch: () => ({ cancelReason: '超时未支付' }),
    effect: async () => ({ ok: true })
  },
  {
    from: RENTAL_STATUS.PENDING_PICKUP, to: RENTAL_STATUS.IN_USE, event: 'rental.pickup',
    guard: async (r, payload) => {
      if (r.pickup && r.pickup.at) throw new BizError(1003, '已经取过货了');
    },
    effect: async (tx, r, payload) => {
      const now = Date.now();
      const endAt = now + (r.days || 1) * DAY;
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: { 'pickup.at': now, 'pickup.by': payload.operatorName || 'station', startAt: now, endAt }
      });
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.RENTED }
        });
      }
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.PENDING_PICKUP, to: RENTAL_STATUS.CANCELED, event: 'rental.cancel',
    guard: async () => true,
    stamp: 'canceledAt',
    effect: async (tx, r) => {
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.IDLE, currentRentalNo: '' }
        });
      }
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.PENDING_PICKUP, to: RENTAL_STATUS.CANCELED, event: 'rentalPickupTimeout',
    guard: async () => true,
    stamp: 'canceledAt',
    patch: () => ({ cancelReason: '超 24 小时未取货' }),
    effect: async (tx, r) => {
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.IDLE, currentRentalNo: '' }
        });
      }
      // 全额退押金
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: { 'amount.refundFen': (r.amount.depositFen || 0) + (r.amount.rentFen || 0),
                'depositRefund.state': 'PENDING', 'depositRefund.amountFen': r.amount.depositFen || 0 }
      });
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.IN_USE, to: RENTAL_STATUS.OVERDUE, event: 'rentalDue',
    guard: async () => true,
    effect: async (tx, r) => {
      await notify.send(r.openid, 'rental_due', { rentalNo: r.rentalNo });
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.OVERDUE, to: RENTAL_STATUS.IN_USE, event: 'rental.renew',
    guard: async (r, payload) => {
      if (!payload.days || payload.days <= 0) throw new BizError(1003, '续租天数不合法');
    },
    effect: async (tx, r, payload) => {
      const add = payload.days * 86400000;
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: { endAt: (r.endAt || Date.now()) + add, 'amount.overdueFen': 0, days: (r.days || 0) + payload.days }
      });
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.IN_USE, to: RENTAL_STATUS.IN_USE, event: 'rental.renew',
    guard: async () => true,
    effect: async (tx, r, payload) => {
      const add = payload.days * 86400000;
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: { endAt: (r.endAt || Date.now()) + add, days: (r.days || 0) + payload.days }
      });
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.IN_USE, to: RENTAL_STATUS.RETURNING, event: 'rental.applyReturn',
    guard: async () => true,
    effect: async (tx, r) => ({ ok: true })
  },
  {
    from: RENTAL_STATUS.OVERDUE, to: RENTAL_STATUS.RETURNING, event: 'rental.applyReturn',
    guard: async () => true,
    effect: async (tx, r) => ({ ok: true })
  },
  {
    from: RENTAL_STATUS.RETURNING, to: RENTAL_STATUS.INSPECTING, event: 'rental.confirmReturn',
    guard: async () => true,
    effect: async (tx, r, payload) => {
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: { 'return.at': Date.now(), 'return.stationId': payload.stationId || r.stationId }
      });
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.INSPECT }
        });
      }
      return { ok: true };
    }
  },
  {
    from: RENTAL_STATUS.INSPECTING, to: RENTAL_STATUS.COMPLETED, event: 'rental.inspect',
    guard: async (r, payload) => {
      if (['A', 'B'].indexOf(payload.grade) < 0) throw new BizError(1003, '该等级应走赔付流程');
      if (payload.grade === 'B' && !(payload.photos && payload.photos.length)) {
        throw new BizError(1003, 'B 级质检必须上传照片');
      }
    },
    effect: async (tx, r, payload) => {
      const now = Date.now();
      const cfgGrade = { A: 0, B: 1000 };
      const clean = cfgGrade[payload.grade] || 0;
      const overdue = r.amount.overdueFen || 0;
      const refund = Math.max(0, (r.amount.depositFen || 0) - clean - overdue);
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: {
          'inspect.grade': payload.grade,
          'inspect.photos': payload.photos || [],
          'inspect.note': payload.note || '',
          'inspect.at': now,
          'amount.cleanFen': clean,
          'amount.refundFen': refund,
          'depositRefund.state': 'DONE',
          'depositRefund.amountFen': refund,
          'depositRefund.at': now
        }
      });
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: EQUIP_STATUS.IDLE, currentRentalNo: '', rentCount: db._.inc(1) }
        });
      }
      await notify.send(r.openid, 'rental_returned', { rentalNo: r.rentalNo, grade: payload.grade, refundFen: refund });
      return { ok: true, refundFen: refund, claimFen: 0 };
    }
  },
  {
    from: RENTAL_STATUS.INSPECTING, to: RENTAL_STATUS.CLAIMING, event: 'rental.inspect',
    guard: async (r, payload) => {
      if (['C', 'D'].indexOf(payload.grade) < 0) throw new BizError(1003, '该等级应直接结算');
      if (!(payload.photos && payload.photos.length)) throw new BizError(1003, 'C/D 级质检必须上传照片');
    },
    effect: async (tx, r, payload) => {
      const rate = payload.grade === 'D' ? 1 : 0.3;
      const claim = Math.round((r.amount.depositFen || 0) * rate);
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: {
          'inspect.grade': payload.grade,
          'inspect.photos': payload.photos || [],
          'inspect.note': payload.note || '',
          'inspect.at': Date.now(),
          'amount.claimFen': claim
        }
      });
      for (const it of r.items) {
        await tx.collection(COLL.equipments).where({ equipmentNo: it.equipmentNo }).update({
          data: { status: payload.grade === 'D' ? EQUIP_STATUS.LOST : EQUIP_STATUS.MAINT, currentRentalNo: '' }
        });
      }
      return { ok: true, refundFen: 0, claimFen: claim };
    }
  },
  {
    from: RENTAL_STATUS.CLAIMING, to: RENTAL_STATUS.COMPLETED, event: 'admin.claimReview',
    guard: async (r, payload, role) => {
      if (role !== 'admin') throw new BizError(403, '只有管理员能复核赔付');
      if (payload.amountFen > (r.amount.depositFen || 0)) throw new BizError(1003, '扣款不得超过押金');
    },
    effect: async (tx, r, payload) => {
      const claim = payload.amountFen === undefined ? r.amount.claimFen : payload.amountFen;
      const refund = Math.max(0, (r.amount.depositFen || 0) - claim - (r.amount.overdueFen || 0));
      await tx.collection(COLL.rentals).doc(r._id).update({
        data: {
          'amount.claimFen': claim,
          'amount.refundFen': refund,
          'depositRefund.state': 'DONE',
          'depositRefund.amountFen': refund,
          'depositRefund.at': Date.now()
        }
      });
      return { ok: true, refundFen: refund, claimFen: claim };
    }
  }
];

/** 配送任务：按「时段 + 楼栋」把订单聚成一趟（波次） */
async function assignTask(order, at) {
  const { one, add } = db;
  const { floyd, planRoute } = require('./geo');
  const slot = order.expectSlot || 'default';
  const building = (order.address && order.address.buildingId) || 'default';
  const stationId = order.delivery && order.delivery.stationId ? order.delivery.stationId : 'S1';

  let task = await one(COLL.deliveries, { slot, building, status: 'PENDING' });
  if (task) {
    await db.db.collection(COLL.deliveries).doc(task._id).update({
      data: { orderNos: db._.push(order.orderNo) }
    });
  } else {
    const D = floyd();
    const nodeId = (order.address && order.address.nodeId) || 5;
    const plan = planRoute(5, [nodeId], D);
    const taskNo = 'TK' + String(at).slice(-9);
    await add(COLL.deliveries, {
      taskNo, batchNo: 'B' + slot + building, slot, building,
      orderNos: [order.orderNo], status: 'PENDING',
      nodeSeq: plan.seq, plannedDistance: plan.dist,
      stationId, riderId: '', boxId: '', sensorNo: '',
      createdAt: at
    });
    task = { taskNo };
  }
  await db.db.collection(COLL.orders).doc(order._id).update({
    data: { 'delivery.taskNo': task.taskNo, 'delivery.stationId': stationId }
  });
  return task.taskNo;
}

module.exports = { ORDER_TRANSITIONS, RENTAL_TRANSITIONS, assignTask };
