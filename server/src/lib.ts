// Small helpers shared by the Worker and the circle Durable Object.
import { kv } from './store'

export interface Env {
  STORE: DurableObjectNamespace<import('./store').Store>
  CIRCLE: DurableObjectNamespace
  CG_KEY: string
  CG_PLAN?: string
  SESSION_SECRET: string
  /** Firebase service-account JSON, a secret: enables push */
  FCM_SA?: string
  /** GIPHY API key, a secret: enables GIF search */
  GIPHY_KEY?: string
  /** Solana RPC for reading transactions; the public endpoint when unset */
  SOLANA_RPC?: string
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' },
  })
export const fail = (status: number, error: string) => json({ error }, status)

// ---- base58 (wallet addresses and signatures) ----
const ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function b58decode(s: string): Uint8Array<ArrayBuffer> {
  let n = 0n
  for (const ch of s) {
    const i = ALPHA.indexOf(ch)
    if (i < 0) throw new Error('bad base58')
    n = n * 58n + BigInt(i)
  }
  const bytes: number[] = []
  while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n }
  for (const ch of s) { if (ch === '1') bytes.unshift(0); else break }
  return new Uint8Array(bytes)
}
export const isWallet = (s: unknown): s is string => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && (() => { try { return b58decode(s).length === 32 } catch { return false } })()

const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const b64decode = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** checks an ed25519 signature made by the wallet over the message */
export async function verifyWallet(wallet: string, message: string, signature: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', b58decode(wallet) as Uint8Array<ArrayBuffer>, { name: 'Ed25519' }, false, ['verify'])
  return crypto.subtle.verify('Ed25519', key, signature, new TextEncoder().encode(message))
}

// ---- sessions: "wallet.expiry.hmac" ----
async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))
}
export async function makeSession(env: Env, wallet: string) {
  const exp = Date.now() + 30 * 86400_000
  return `${wallet}.${exp}.${await hmac(env.SESSION_SECRET, `${wallet}.${exp}`)}`
}
export async function readSession(env: Env, req: Request): Promise<string | null> {
  const raw = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? new URL(req.url).searchParams.get('token')
  if (!raw) return null
  const [wallet, exp, sig] = raw.split('.')
  if (!wallet || !exp || !sig || Number(exp) < Date.now()) return null
  return (await hmac(env.SESSION_SECRET, `${wallet}.${exp}`)) === sig ? wallet : null
}

export const randomId = (n = 10) => b64url(crypto.getRandomValues(new Uint8Array(n))).replace(/[-_]/g, 'x').slice(0, n)
/**
 * A per-minute request cap, kept in this Worker instance's memory. Not exact across Cloudflare's machines,
 * but enough to stop one client from burning the CoinGecko, GIPHY and push quotas in a loop.
 */
const hits = new Map<string, { n: number; t: number }>()
export function limit(key: string, perMinute: number): boolean {
  const now = Date.now(), h = hits.get(key)
  if (!h || now - h.t > 60_000) { hits.set(key, { n: 1, t: now }); if (hits.size > 5000) hits.clear(); return true }
  return ++h.n <= perMinute
}

export const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10)

// ---- CoinGecko ----
export async function cg<T>(env: Env, path: string): Promise<T> {
  const pro = env.CG_PLAN === 'pro'
  const base = pro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3'
  const headers: Record<string, string> = { 'user-agent': 'huddle/0.1', accept: 'application/json' }
  if (env.CG_KEY) headers[pro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = env.CG_KEY
  for (let i = 0; i < 3; i++) {
    const r = await fetch(base + path, { headers })
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 1200 * (i + 1))); continue }
    if (!r.ok) throw new Error(`CoinGecko ${r.status} on ${path.split('?')[0]}`)
    return r.json() as Promise<T>
  }
  throw new Error('CoinGecko rate limit')
}

/** cached read-through for CoinGecko answers that may be a little stale */
export async function cached<T>(env: Env, key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await kv(env).get(`cache:${key}`, 'json')
  if (hit) return hit as T
  const v = await load()
  await kv(env).put(`cache:${key}`, JSON.stringify(v), { expirationTtl: Math.max(60, ttl) })
  return v
}
