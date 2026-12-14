/** 集合名与状态码常量：全案一处定义，避免各处写字符串写错 */
const COLL = {
  users: 'users',
  addresses: 'addresses',
  categories: 'categories',
  products: 'products',
  carts: 'carts',
  orders: 'orders',
  orderEvents: 'order_events',
  batches: 'batches',
  deliveries: 'deliveries',
  boxes: 'boxes',
  sensors: 'sensors',
  tempReadings: 'temp_readings',
  tempAlarms: 'temp_alarms',
  reviews: 'reviews',
  stations: 'stations',
  equipments: 'equipments',
  rentals: 'rentals',
  rentalEvents: 'rental_events',
  config: 'config'
};

const ORDER_STATUS = {
  CREATED: 'CREATED',
  PENDING_PAY: 'PENDING_PAY',
  PENDING_ACCEPT: 'PENDING_ACCEPT',
  ACCEPTED: 'ACCEPTED',
  PICKING: 'PICKING',
  OUTBOUND: 'OUTBOUND',
  DELIVERING: 'DELIVERING',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELED: 'CANCELED',
  ABNORMAL: 'ABNORMAL',
  REFUNDED: 'REFUNDED',
  AFTERSALE: 'AFTERSALE'
};

const RENTAL_STATUS = {
  PENDING_PAY: 'PENDING_PAY',
  PENDING_PICKUP: 'PENDING_PICKUP',
  IN_USE: 'IN_USE',
  OVERDUE: 'OVERDUE',
  RETURNING: 'RETURNING',
  INSPECTING: 'INSPECTING',
  CLAIMING: 'CLAIMING',
  COMPLETED: 'COMPLETED',
  CANCELED: 'CANCELED'
};

const EQUIP_STATUS = {
  IDLE: 'IDLE',
  RESERVED: 'RESERVED',
  RENTED: 'RENTED',
  INSPECT: 'INSPECT',
  MAINT: 'MAINT',
  RETIRED: 'RETIRED',
  LOST: 'LOST'
};

/** 温区基线（0.1℃）：冷藏/冷冻/恒温 */
const TEMP_BASE = { COLD: [0, 80], FROZEN: [-300, -180], AMBIENT: [150, 250] };

const DAY = 86400000;

module.exports = { COLL, ORDER_STATUS, RENTAL_STATUS, EQUIP_STATUS, TEMP_BASE, DAY };
