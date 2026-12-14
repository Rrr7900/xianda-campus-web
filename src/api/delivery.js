import { call } from './index.js'
export const hall = () => call('delivery.hall', {}, { silent: true })
export const accept = (taskNo) => call('delivery.accept', { taskNo }, { loading: '接单中', idem: true })
export const myTasks = (status) => call('delivery.myTasks', { status }, { silent: true })
export const taskDetail = (taskNo) => call('delivery.taskDetail', { taskNo })
export const startPicking = (taskNo) => call('delivery.startPicking', { taskNo }, { loading: true })
export const outbound = (taskNo) => call('delivery.outbound', { taskNo }, { loading: true })
export const bindBox = (taskNo, boxNo, sensorNo) => call('delivery.bindBox', { taskNo, boxNo, sensorNo }, { loading: true })
export const pickup = (taskNo, scanCode) => call('delivery.pickup', { taskNo, scanCode }, { loading: '核销中', idem: true })
export const reportTemp = (taskNo, temp, source, sensorNo) =>
  call('delivery.reportTemp', { taskNo, temp, source, sensorNo }, { silent: true })
export const deliver = (taskNo, mode, photo) => call('delivery.deliver', { taskNo, mode, photo }, { loading: '确认送达', idem: true })
export const abnormal = (taskNo, type, desc) => call('delivery.abnormal', { taskNo, type, desc }, { loading: true })
export const income = (month) => call('delivery.income', { month }, { silent: true })
