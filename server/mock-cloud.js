/**
 * 内存版 wx-server-sdk：让同一份云函数代码在 Node 里跑起来。
 * 与小程序工程 tools/mock-cloud.js 同源，额外加了：
 *   - AsyncLocalStorage 隔离每次请求的 openid（并发安全）
 *   - JSON 文件持久化（重启不丢数据）
 */

import fs from 'node:fs'
import path from 'node:path'
import { AsyncLocalStorage } from 'node:async_hooks'

const als = new AsyncLocalStorage()

let store = {}
let seq = 1
let saveTimer = null
let dataFile = ''

/* ---------------------------------------------------------------- 持久化 */

export function attachPersistence(file) {
  dataFile = file
  try {
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
      store = raw.store || {}
      seq = raw.seq || 1
    }
  } catch (e) {
    console.warn('[db] 读取本地数据失败，从空白开始:', e.message)
  }
}

function persist() {
  if (!dataFile) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true })
      fs.writeFileSync(dataFile, JSON.stringify({ store, seq }), 'utf8')
    } catch (e) {
      console.warn('[db] 落盘失败:', e.message)
    }
  }, 200)
}

/* ---------------------------------------------------------------- 基础工具 */

const clone = o => JSON.parse(JSON.stringify(o))

function getPath(obj, key) {
  if (key.indexOf('.') < 0) return obj[key]
  return key.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), obj)
}

function setPath(obj, key, val) {
  if (key.indexOf('.') < 0) { obj[key] = val; return }
  const parts = key.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {}
    cur = cur[parts[i]]
  }
  cur[parts[parts.length - 1]] = val
}

/* ---------------------------------------------------------------- 指令 */

class Cmd {
  constructor(op, val) { this._op = op; this._val = val }
}

const command = {
  inc: v => new Cmd('inc', v),
  push: v => new Cmd('push', v),
  in: v => new Cmd('in', v),
  gte: v => new Cmd('gte', v),
  lt: v => new Cmd('lt', v)
}

function matchOne(docVal, cond) {
  if (cond instanceof Cmd) {
    if (cond._op === 'in') return (cond._val || []).indexOf(docVal) >= 0
    if (cond._op === 'gte') return docVal >= cond._val
    if (cond._op === 'lt') return docVal < cond._val
    return true
  }
  return docVal === cond
}

function matchDoc(doc, query) {
  for (const k of Object.keys(query)) {
    if (!matchOne(getPath(doc, k), query[k])) return false
  }
  return true
}

function applyUpdate(doc, data) {
  for (const k of Object.keys(data)) {
    const v = data[k]
    if (v instanceof Cmd) {
      const cur = getPath(doc, k)
      if (v._op === 'inc') setPath(doc, k, (Number(cur) || 0) + v._val)
      else if (v._op === 'push') {
        const arr = Array.isArray(cur) ? cur.slice() : []
        arr.push(v._val)
        setPath(doc, k, arr)
      }
    } else {
      setPath(doc, k, v)
    }
  }
}

/* ---------------------------------------------------------------- 查询 */

class Query {
  constructor(coll, query) {
    this.coll = coll
    this.query = query || {}
    this._order = null
    this._skip = 0
    this._limit = 100
  }
  where(q) { this.query = Object.assign({}, this.query, q); return this }
  orderBy(field, dir) { this._order = { field, desc: dir === 'desc' }; return this }
  skip(n) { this._skip = n; return this }
  limit(n) { this._limit = n; return this }

  _rows() {
    const bag = store[this.coll] || {}
    let rows = Object.keys(bag).map(id => bag[id]).filter(d => matchDoc(d, this.query))
    if (this._order) {
      const { field, desc } = this._order
      rows.sort((a, b) => {
        const va = getPath(a, field)
        const vb = getPath(b, field)
        if (va === vb) return 0
        return (desc ? -1 : 1) * (va > vb ? 1 : -1)
      })
    } else {
      rows.sort((a, b) => (a.__seq || 0) - (b.__seq || 0))
    }
    return rows
  }

  async get() {
    persist()
    return { data: clone(this._rows().slice(this._skip, this._skip + this._limit)) }
  }
  async count() { return { total: this._rows().length } }
  async update({ data }) {
    const rows = this._rows()
    rows.forEach(r => applyUpdate(r, data))
    persist()
    return { stats: { updated: rows.length } }
  }
  async remove() {
    const rows = this._rows()
    rows.forEach(r => { delete store[this.coll][r._id] })
    persist()
    return { stats: { removed: rows.length } }
  }
}

class Collection {
  constructor(name) { this.name = name }
  where(q) { return new Query(this.name, q) }
  orderBy(f, d) { return new Query(this.name, {}).orderBy(f, d) }
  limit(n) { return new Query(this.name, {}).limit(n) }
  doc(id) {
    const self = this
    return {
      async get() {
        const d = (store[self.name] || {})[id]
        if (!d) { const e = new Error('document not found: ' + id); e.errCode = -1; throw e }
        return { data: clone(d) }
      },
      async update({ data }) {
        const d = (store[self.name] || {})[id]
        if (!d) return { stats: { updated: 0 } }
        applyUpdate(d, data)
        persist()
        return { stats: { updated: 1 } }
      },
      async set({ data }) {
        store[self.name] = store[self.name] || {}
        store[self.name][id] = Object.assign({ _id: id, __seq: seq++ }, data)
        persist()
        return { _id: id }
      },
      async remove() {
        delete (store[self.name] || {})[id]
        persist()
        return { stats: { removed: 1 } }
      }
    }
  }
  async add({ data }) {
    store[this.name] = store[this.name] || {}
    const id = data._id || ('id_' + (seq++))
    store[this.name][id] = Object.assign({}, data, { _id: id, __seq: seq++ })
    persist()
    return { _id: id }
  }
  async get() { return new Query(this.name, {}).get() }
}

/* ---------------------------------------------------------------- 事务 */

let txQueue = Promise.resolve()

async function runTransaction(fn) {
  const run = async () => {
    const snapshot = clone(store)
    const tx = { collection: name => new Collection(name) }
    try {
      const r = await fn(tx)
      persist()
      return r
    } catch (e) {
      store = snapshot
      throw e
    }
  }
  txQueue = txQueue.then(run, run)
  return txQueue
}

/* ---------------------------------------------------------------- SDK */

const database = () => ({
  collection: name => new Collection(name),
  command,
  runTransaction,
  serverDate: () => new Date()
})

export const sdk = {
  init() {},
  DYNAMIC_CURRENT_ENV: 'local',
  database,
  getWXContext: () => ({ OPENID: als.getStore() || '', APPID: 'local', UNIONID: '' }),
  openapi: { subscribeMessage: { send: async () => ({ errCode: 0 }) } },
  cloudPay: { unifiedOrder: async () => ({ returnCode: 'SUCCESS', resultCode: 'SUCCESS', payment: {} }) }
}

/** 在指定 openid 的上下文里执行（并发安全） */
export function runAs(openid, fn) { return als.run(openid, fn) }

/* ---------------------------------------------------------------- 直连工具（仅供 demo 接口用） */

export function rawFind(coll, query) {
  const bag = store[coll] || {}
  return Object.keys(bag).map(id => bag[id]).filter(d => matchDoc(d, query || {}))
}

export function rawInsert(coll, doc) {
  store[coll] = store[coll] || {}
  const id = doc._id || ('id_' + (seq++))
  store[coll][id] = Object.assign({}, doc, { _id: id, __seq: seq++ })
  persist()
  return id
}

export function rawUpdate(coll, id, data) {
  const d = (store[coll] || {})[id]
  if (d) { applyUpdate(d, data); persist() }
}

export function resetAll() {
  store = {}
  seq = 1
  persist()
}

export function stats() {
  return Object.keys(store).reduce((acc, k) => {
    acc[k] = Object.keys(store[k] || {}).length
    return acc
  }, {})
}
