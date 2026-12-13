// Key-value storage in a single Durable Object, used instead of Workers KV: the free KV plan allows only
// 1,000 writes a day per account, while Durable Object storage allows 100,000.
import { DurableObject } from 'cloudflare:workers'
import type { Env } from './lib'

interface Row { v: string; exp: number | null }

export class Store extends DurableObject<Env> {
  async read(key: string): Promise<string | null> {
    const r = await this.ctx.storage.get<Row>(key)
    if (!r) return null
    if (r.exp && r.exp < Date.now()) { await this.ctx.storage.delete(key); return null }
    return r.v
  }
  async write(key: string, v: string, ttlSec?: number) {
    await this.ctx.storage.put<Row>(key, { v, exp: ttlSec ? Date.now() + ttlSec * 1000 : null })
  }
  async remove(key: string) { await this.ctx.storage.delete(key) }
  /**
   * Change a JSON record in one step, so two requests editing the same record at once can't undo each other.
   * set: fields to write; unset: fields to drop; unsetIf: drop a field only while it still has that value;
   * add/del: put an item into, or take it out of, a list field. Returns the record, or null if it doesn't exist.
   */
  async edit(key: string, op: Edit): Promise<string | null> {
    const r = await this.ctx.storage.get<Row>(key)
    const o = r ? (JSON.parse(r.v) as Record<string, unknown>) : op.init ? { ...op.init } : null
    if (!o) return null
    Object.assign(o, op.set ?? {})
    for (const f of op.unset ?? []) delete o[f]
    for (const [f, v] of Object.entries(op.unsetIf ?? {})) if (o[f] === v) delete o[f]
    for (const [f, v] of Object.entries(op.add ?? {})) { const l = Array.isArray(o[f]) ? (o[f] as unknown[]) : []; if (!l.includes(v)) l.push(v); o[f] = l }
    for (const [f, v] of Object.entries(op.del ?? {})) if (Array.isArray(o[f])) o[f] = (o[f] as unknown[]).filter((x) => x !== v)
    const v = JSON.stringify(o)
    await this.ctx.storage.put<Row>(key, { v, exp: r?.exp ?? null })
    return v
  }
  /** write `key` only if it is not there yet: true for whoever claims it first */
  async claim(key: string, v: string, ttlSec?: number): Promise<boolean> {
    if (await this.read(key) !== null) return false
    await this.ctx.storage.put<Row>(key, { v, exp: ttlSec ? Date.now() + ttlSec * 1000 : null })
    return true
  }
  /** a plain list stored as JSON, changed in one step */
  async listEdit(key: string, item: string, on: boolean) {
    const r = await this.ctx.storage.get<Row>(key)
    const l = new Set<string>(r ? JSON.parse(r.v) : [])
    if (on) l.add(item); else l.delete(item)
    await this.ctx.storage.put<Row>(key, { v: JSON.stringify([...l]), exp: null })
  }
}

export interface Edit { set?: Record<string, unknown>; unset?: string[]; unsetIf?: Record<string, unknown>; add?: Record<string, unknown>; del?: Record<string, unknown>; init?: Record<string, unknown> }

// a little memory in front of the store, so hot cache keys are not read or written on every request
const memory = new Map<string, { v: string; exp: number }>()

/** the same small surface we used from KV: get (text or json), put with an optional TTL, delete */
export function kv(env: Env) {
  const stub = env.STORE.get(env.STORE.idFromName('main'))
  return {
    async get<T = string>(key: string, type?: 'json'): Promise<T | null> {
      const m = memory.get(key)
      let raw: string | null
      if (m && m.exp > Date.now()) raw = m.v
      else raw = await stub.read(key)
      if (raw === null) return null
      return (type === 'json' ? JSON.parse(raw) : raw) as T
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number }) {
      if (key.startsWith('cache:')) memory.set(key, { v: value, exp: Date.now() + (opts?.expirationTtl ?? 60) * 1000 })
      await stub.write(key, value, opts?.expirationTtl)
    },
    async delete(key: string) { memory.delete(key); await stub.remove(key) },
    async edit<T>(key: string, op: Edit): Promise<T | null> { const v = await stub.edit(key, op); return v === null ? null : (JSON.parse(v) as T) },
    listEdit: (key: string, item: string, on: boolean) => stub.listEdit(key, item, on),
    claim: (key: string, v: string, ttlSec?: number) => stub.claim(key, v, ttlSec),
  }
}
