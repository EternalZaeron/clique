// Trades read straight from the chain: what the wallet paid and what it got in each of its recent transactions.
// CoinGecko's per-pool trade feed can miss a leg of a multi-hop swap (or index it minutes late),
// so this is the first word on "you just bought X"; CoinGecko still supplies every price.
import type { Env } from './lib'
import { kv } from './store'
import type { Trade } from './coins'

const SOL = 'So11111111111111111111111111111111111111112'
const STABLE = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'])
const RENT = 2_039_280 // lamports a new token account locks up; not part of the price paid

async function rpc<T>(env: Env, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
  const j = (await r.json()) as { result?: T; error?: { message: string } }
  if (j.error || j.result === undefined) throw new Error(j.error?.message ?? 'rpc failed')
  return j.result
}

type Bal = { owner?: string; mint: string; uiTokenAmount: { uiAmount: number | null } }
type Parsed = { side: 'buy' | 'sell'; token: string; amount: number; sol: number; stable: number; at: number; solUsd?: number } | null

/** what one transaction did to the wallet, or null when it wasn't a swap of one coin against SOL or a stablecoin */
async function parse(env: Env, wallet: string, sig: string): Promise<Parsed> {
  const t = await rpc<{ blockTime: number; meta: { err: unknown; fee: number; preBalances: number[]; postBalances: number[]; preTokenBalances: Bal[]; postTokenBalances: Bal[] }; transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[] } } } | null>(
    env, 'getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }])
  // not found yet (an RPC node that hasn't caught up): throw, so it is tried again rather than remembered as "not a swap"
  if (!t) throw new Error('not indexed yet')
  if (t.meta.err) return null
  const keys = t.transaction.message.accountKeys
  const i = keys.findIndex((k) => k.pubkey === wallet)
  if (i < 0 || !keys[i].signer) return null // only trades the wallet itself made
  const delta = new Map<string, number>()
  const pre = t.meta.preTokenBalances.filter((b) => b.owner === wallet), post = t.meta.postTokenBalances.filter((b) => b.owner === wallet)
  for (const b of pre) delta.set(b.mint, (delta.get(b.mint) ?? 0) - (b.uiTokenAmount.uiAmount ?? 0))
  for (const b of post) delta.set(b.mint, (delta.get(b.mint) ?? 0) + (b.uiTokenAmount.uiAmount ?? 0))
  const opened = post.filter((b) => !pre.some((p) => p.mint === b.mint)).length
  const closed = pre.filter((b) => !post.some((p) => p.mint === b.mint)).length
  // SOL spent or received, leaving out the network fee and token-account rent
  let sol = (t.meta.postBalances[i] - t.meta.preBalances[i] + (i === 0 ? t.meta.fee : 0) + (opened - closed) * RENT) / 1e9
  sol += delta.get(SOL) ?? 0
  delta.delete(SOL)
  let stable = 0
  for (const m of STABLE) { stable += delta.get(m) ?? 0; delta.delete(m) }
  const coins = [...delta].filter(([, d]) => Math.abs(d) > 1e-9)
  if (coins.length !== 1) return null
  const [token, d] = coins[0]
  if (d > 0 && (sol < -1e-6 || stable < -1e-6)) return { side: 'buy', token, amount: d, sol, stable, at: t.blockTime * 1000 }
  if (d < 0 && (sol > 1e-6 || stable > 1e-6)) return { side: 'sell', token, amount: -d, sol, stable, at: t.blockTime * 1000 }
  return null
}

// both never change once read, so each Worker keeps them in memory too (fewer Store reads and writes)
const txMemo = new Map<string, Parsed | 'none'>()
type Sig = { signature: string; err: unknown; blockTime: number | null }
const sigMemo = new Map<string, { at: number; list: Sig[] }>()

/** the wallet's swaps in roughly the last day, newest first, priced in dollars with CoinGecko's SOL price at the time */
export async function chainTrades(env: Env, wallet: string, solPrice: number, fresh = false): Promise<Trade[]> {
  if (!solPrice) return []
  // the wallet's latest transactions, re-read at most every 10 s (or right away just after a trade in the app)
  let memo = sigMemo.get(wallet) ?? (await kv(env).get<{ at: number; list: Sig[] }>(`sigs2:${wallet}`, 'json')) ?? undefined
  if (fresh || !memo || Date.now() - memo.at > 10_000) {
    const list = await rpc<Sig[]>(env, 'getSignaturesForAddress', [wallet, { limit: 30, commitment: 'confirmed' }]).catch(() => null)
    if (list) {
      const changed = list[0]?.signature !== memo?.list[0]?.signature
      memo = { at: Date.now(), list }
      sigMemo.set(wallet, memo)
      if (changed) await kv(env).put(`sigs2:${wallet}`, JSON.stringify(memo), { expirationTtl: 3600 }) // the Store is written only when something new happened
    }
  }
  const sigs = memo?.list ?? []
  const day = Date.now() - 36 * 3600_000
  const out: Trade[] = []
  for (const s of sigs) {
    if (s.err || !s.blockTime || s.blockTime * 1000 < day) continue
    // a confirmed transaction never changes: parse it once
    const key = `tx:${s.signature}`
    let p = txMemo.get(key) ?? (await kv(env).get<Parsed | 'none'>(key, 'json'))
    if (p === null) {
      try { p = await parse(env, wallet, s.signature) } catch { continue } // RPC hiccup or not indexed yet: try again next time
      if (p) p.solUsd = solPrice // the SOL price when it was first seen, so the dollar value doesn't drift later
      await kv(env).put(key, JSON.stringify(p ?? 'none'), { expirationTtl: 3 * 86400 })
    }
    txMemo.set(key, p)
    if (!p || p === 'none') continue
    const usd = Math.abs(p.sol) * (p.solUsd ?? solPrice) + Math.abs(p.stable)
    if (!(usd > 0.1)) continue
    out.push({ id: `${s.signature.slice(0, 16)}:${p.token.slice(0, 6)}`, at: p.at, side: p.side, token: p.token, amount: p.amount, usd, priceUsd: usd / p.amount, tx: s.signature })
  }
  return out
}
