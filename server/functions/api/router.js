const user = require('./domains/user');
const catalog = require('./domains/catalog');
const cart = require('./domains/cart');
const order = require('./domains/order');
const pay = require('./domains/pay');
const delivery = require('./domains/delivery');
const temp = require('./domains/temp');
const rental = require('./domains/rental');
const admin = require('./domains/admin');
const route = require('./domains/route');

/** action → handler。与文档 §6.2 的清单一一对应。 */
const ROUTES = {
  'user.login': user.login,
  'user.updateProfile': user.updateProfile,
  'user.applyRider': user.applyRider,

  'addr.list': user.addrList,
  'addr.save': user.addrSave,
  'addr.remove': user.addrRemove,
  'addr.setDefault': user.addrSetDefault,

  'catalog.categories': catalog.categories,
  'catalog.products': catalog.products,
  'catalog.detail': catalog.detail,
  'catalog.search': catalog.search,

  'cart.get': cart.get,
  'cart.add': cart.add,
  'cart.update': cart.update,
  'cart.remove': cart.remove,
  'cart.validate': cart.validate,

  'order.preview': order.preview,
  'order.create': order.create,
  'order.list': order.list,
  'order.detail': order.detail,
  'order.cancel': order.cancel,
  'order.confirm': order.confirm,
  'order.aftersale': order.aftersale,

  'pay.create': pay.create,
  'pay.notify': pay.notify,

  'delivery.hall': delivery.hall,
  'delivery.accept': delivery.accept,
  'delivery.myTasks': delivery.myTasks,
  'delivery.taskDetail': delivery.taskDetail,
  'delivery.startPicking': delivery.startPicking,
  'delivery.outbound': delivery.outbound,
  'delivery.bindBox': delivery.bindBox,
  'delivery.pickup': delivery.pickup,
  'delivery.reportTemp': delivery.reportTemp,
  'delivery.deliver': delivery.deliver,
  'delivery.abnormal': delivery.abnormal,
  'delivery.income': delivery.income,

  'temp.curve': temp.curve,
  'temp.report': temp.report,

  'rental.plans': rental.plans,
  'rental.stock': rental.stock,
  'rental.preview': rental.preview,
  'rental.create': rental.create,
  'rental.list': rental.list,
  'rental.detail': rental.detail,
  'rental.renew': rental.renew,
  'rental.applyReturn': rental.applyReturn,
  'rental.cancel': rental.cancel,
  'rental.pickup': rental.pickup,
  'rental.confirmReturn': rental.confirmReturn,
  'rental.inspect': rental.inspect,

  'admin.products': admin.products,
  'admin.productSave': admin.productSave,
  'admin.stock': admin.stock,
  'admin.orders': admin.orders,
  'admin.alarms': admin.alarms,
  'admin.handleAlarm': admin.handleAlarm,
  'admin.dispatch': admin.dispatch,
  'admin.refund': admin.refund,
  'admin.redispatch': admin.redispatch,
  'admin.rentals': admin.rentals,
  'admin.claimReview': admin.claimReview,
  'admin.equipmentList': admin.equipmentList,
  'admin.equipmentSave': admin.equipmentSave,
  'admin.equipmentRetire': admin.equipmentRetire,

  'route.plan': route.plan
};

module.exports = { ROUTES };
