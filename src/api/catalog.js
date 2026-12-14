import { call } from './index.js'
export const categories = () => call('catalog.categories', {}, { silent: true })
export const products = (q) => call('catalog.products', q || {}, { silent: true })
export const detail = (id) => call('catalog.detail', { productId: id })
export const search = (kw) => call('catalog.search', { keyword: kw })
