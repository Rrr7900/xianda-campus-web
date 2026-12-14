import { call } from './index.js'
export const list = () => call('addr.list', {}, { silent: true })
export const save = (d) => call('addr.save', d, { loading: '保存中' })
export const remove = (id) => call('addr.remove', { _id: id }, { loading: true })
export const setDefault = (id) => call('addr.setDefault', { _id: id }, { loading: true })

export default { list, save, remove, setDefault }
