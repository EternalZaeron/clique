import { kv } from './store'
import { chainTrades } from './chain'
// Everything we read from CoinGecko: token cards, wallet trades turned into moments, wallet PnL.
import { cached, cg, type Env } from './lib'

export const SOL = 'So11111111111111111111111111111111111111112'
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
const QUOTES = new Set([SOL, USDC, USDT])

export interface Token { address: string; name: string; symbol: string; image: string | null; priceUsd: number; coinId: string | null; pool: string | null; marketCapUsd: number | null; dexVolumeUsd: number | null; dexLiquidityUsd: number | null }
interface CgToken { attributes: { address: string; name: string; symbol: string; image_url: string | null; price_usd: string | null; coingecko_coin_id: string | null; market_cap_usd: string | null; fdv_usd: string | null; volume_usd?: { h24?: string | null }; total_reserve_in_usd?: string | null }; relationships?: { top_pools?: { data: { id: string }[] } } }

const toToken = (t: CgToken): Token => ({
  address: t.attributes.address,
  name: t.attributes.name,
  symbol: t.attributes.symbol.replace(/^\$/, '').toUpperCase(),
  image: t.attributes.image_url && !t.attributes.image_url.includes('missing') ? t.attributes.image_url : null,
  priceUsd: Number(t.attributes.price_usd ?? 0),
  coinId: t.attributes.coingecko_coin_id,
  pool: t.relationships?.top_pools?.data[0]?.id.replace(/^solana_/, '') ?? null,
  marketCapUsd: Number(t.attributes.market_cap_usd ?? t.attributes.fdv_usd ?? 0) || null,
  // across every pool of the coin, not just one: a single pool can be a small corner of where it trades
  dexVolumeUsd: Number(t.attributes.volume_usd?.h24 ?? 0) || null,
  dexLiquidityUsd: Number(t.attributes.total_reserve_in_usd ?? 0) || null,
})

/** name, symbol, logo and live price for up to 30 Solana tokens at once, cached a minute */
export async function tokens(env: Env, addresses: string[]): Promise<Record<string, Token>> {
  const want = [...new Set(addresses)].filter(Boolean)
  const out: Record<string, Token> = {}
  const missing: string[] = []
  await Promise.all(want.map(async (a) => {
    const hit = await kv(env).get<Token | { unknown: true }>(`cache:tok2:${a}`, 'json')
    if (hit && 'unknown' in hit) return // asked recently, CoinGecko doesn't have it
    if (hit) out[a] = hit as Token
    else missing.push(a)
  }))
  for (let i = 0; i < missing.length; i += 30) {
    const part = missing.slice(i, i + 30)
    const j = await cg<{ data: CgToken[] }>(env, `/onchain/networks/solana/tokens/multi/${part.join(',')}`)
    await Promise.all(j.data.map(async (t) => {
      const tok = toToken(t)
      out[tok.address] = tok
      await kv(env).put(`cache:tok2:${tok.address}`, JSON.stringify(tok), { expirationTtl: 60 })
    }))
    // anything CoinGecko didn't return is remembered as unknown, so it can't be used to burn API calls
    await Promise.all(part.filter((a) => !out[a]).map((a) => kv(env).put(`cache:tok2:${a}`, JSON.stringify({ unknown: true }), { expirationTtl: 600 })))
  }
  return out
}

export interface Card extends Token { change: { h1: number | null; h24: number | null }; chart: number[]; volume24hUsd: number | null; liquidityUsd: number | null; launchedAt: number | null }

/** a coin card: price, 1h and 24h change, last 48 hours as a line, from the token's main pool */
export async function card(env: Env, address: string): Promise<Card> {
  const tok = (await tokens(env, [address]))[address]
  if (!tok) throw new Error('Token not found on CoinGecko')
  return cached(env, `card3:${address}`, 120, async () => {
    let change = { h1: null as number | null, h24: null as number | null }, chart: number[] = [], volume24hUsd = null, liquidityUsd = null, launchedAt: number | null = null
    if (tok.pool) {
      const [pool, ohlcv] = await Promise.all([
        cg<{ data: { attributes: { price_change_percentage: Record<string, string>; volume_usd: Record<string, string>; reserve_in_usd: string; base_token_price_usd: string; pool_created_at?: string | null } ; relationships: { base_token: { data: { id: string } } } } }>(env, `/onchain/networks/solana/pools/${tok.pool}`),
        cg<{ data: { attributes: { ohlcv_list: [number, number, number, number, number, number][] } } }>(env, `/onchain/networks/solana/pools/${tok.pool}/ohlcv/hour?limit=48&currency=usd&token=${address}`).catch(() => null),
      ])
      const a = pool.data.attributes
      // pool changes are for the pool's base token; only use them when that is our token
      if (pool.data.relationships.base_token.data.id === `solana_${address}`) change = { h1: Number(a.price_change_percentage.h1), h24: Number(a.price_change_percentage.h24) }
      volume24hUsd = Number(a.volume_usd.h24) || null
      liquidityUsd = Number(a.reserve_in_usd) || null
      // when the coin's main pool opened, so a friend's buy in its first hours can be marked as early
      launchedAt = a.pool_created_at ? Date.parse(a.pool_created_at) || null : null
      chart = (ohlcv?.data.attributes.ohlcv_list ?? []).map((c) => c[4]).reverse()
      // the hourly closes are the most reliable source for the token's own move
      if (chart.length > 24) change = { h1: (chart[chart.length - 1] / chart[chart.length - 2] - 1) * 100, h24: (chart[chart.length - 1] / chart[chart.length - 25] - 1) * 100 }
    }
    return { ...tok, change, chart, volume24hUsd: tok.dexVolumeUsd ?? volume24hUsd, liquidityUsd: tok.dexLiquidityUsd ?? liquidityUsd, launchedAt }
  })
}

/** a trade by the wallet, reduced to what a friend would care about */
export interface Trade { id: string; at: number; side: 'buy' | 'sell'; token: string; amount: number; usd: number; priceUsd: number; tx: string }
interface CgTrade { attributes: { tx_hash: string; block_timestamp: string; tx_from_address: string; from_token_address: string; to_token_address: string; from_token_amount: string; to_token_amount: string; price_from_in_usd: string; price_to_in_usd: string } }

/** CoinGecko's trades merged with the ones read from the chain: the chain sees every hop of a swap at once */
export async function walletTrades(env: Env, wallet: string, fresh = false): Promise<Trade[]> {
  const [fromCg, sol] = await Promise.all([cgTrades(env, wallet).catch(() => [] as Trade[]), tokens(env, [SOL]).then((t) => t[SOL]?.priceUsd ?? 0).catch(() => 0)])
  const fromChain = await chainTrades(env, wallet, sol, fresh).catch(() => [] as Trade[])
  const byTx = new Map<string, Trade>()
  // CoinGecko's reading has the price at the time; the chain fills in swaps CoinGecko misread or hasn't indexed yet
  for (const t of fromChain) byTx.set(t.tx, t)
  for (const t of fromCg) { const c = byTx.get(t.tx); if (!c || (c.token === t.token && c.side === t.side)) byTx.set(t.tx, t) }
  return [...byTx.values()].sort((a, b) => b.at - a.at)
}

// one wallet's CoinGecko trades, kept for 15 s: the app's poll and the auto-share pass often ask twice in a row
const cgMemo = new Map<string, { at: number; list: Trade[] }>()
async function cgTrades(env: Env, wallet: string): Promise<Trade[]> {
  const hit = cgMemo.get(wallet)
  if (hit && Date.now() - hit.at < 15_000) return hit.list
  const list = await cgTradesNow(env, wallet)
  cgMemo.set(wallet, { at: Date.now(), list })
  return list
}
async function cgTradesNow(env: Env, wallet: string): Promise<Trade[]> {
  const j = await cg<{ data: CgTrade[] }>(env, `/onchain/networks/solana/wallets/${wallet}/trades`)
  // one swap routed through several pools comes as several legs: join them by transaction,
  // so the coins in the middle of a route cancel out and only what was paid and what came back remain
  const legs = new Map<string, CgTrade['attributes'][]>()
  for (const { attributes: a } of j.data) if (a.tx_from_address === wallet) legs.set(a.tx_hash, [...(legs.get(a.tx_hash) ?? []), a])
  const out: Trade[] = []
  for (const [tx, ls] of legs) {
    const ins = new Set(ls.map((l) => l.to_token_address)), outs = new Set(ls.map((l) => l.from_token_address))
    const paid = ls.filter((l) => !ins.has(l.from_token_address)), got = ls.filter((l) => !outs.has(l.to_token_address))
    if (paid.length !== 1 || got.length !== 1) continue
    const p = paid[0], g = got[0]
    const fromQuote = QUOTES.has(p.from_token_address), toQuote = QUOTES.has(g.to_token_address)
    if (fromQuote === toQuote) continue // SOL↔USDC shuffles, and coin-for-coin swaps, are not moments
    const side = fromQuote ? 'buy' : 'sell'
    const token = side === 'buy' ? g.to_token_address : p.from_token_address
    const amount = Number(side === 'buy' ? g.to_token_amount : p.from_token_amount)
    const usd = Number(p.from_token_amount) * Number(p.price_from_in_usd)
    if (!(usd > 0.1) || !(amount > 0)) continue // dust and spam airdrops
    out.push({ id: `${tx.slice(0, 16)}:${token.slice(0, 6)}`, at: Date.parse(p.block_timestamp), side, token, amount, usd, priceUsd: usd / amount, tx })
  }
  return out
}

export interface TokenPnl { token: string; realizedUsd: number; unrealizedUsd: number | null; avgBuyUsd: number | null; boughtUsd: number }
export async function walletPnl(env: Env, wallet: string): Promise<TokenPnl[]> {
  return cached(env, `pnl:${wallet}`, 300, async () => {
    const j = await cg<{ data: { attributes: { token_stats: { address: string; realized_pnl_usd: string | null; unrealized_pnl_usd: string | null; average_buy_price_usd: string | null; total_buy_usd: string | null }[] } } }>(env, `/onchain/wallets/${wallet}/pnl?networks=solana`)
    return j.data.attributes.token_stats
      .filter((s) => !QUOTES.has(s.address))
      .map((s) => ({ token: s.address, realizedUsd: Number(s.realized_pnl_usd ?? 0), unrealizedUsd: s.unrealized_pnl_usd === null ? null : Number(s.unrealized_pnl_usd), avgBuyUsd: s.average_buy_price_usd === null ? null : Number(s.average_buy_price_usd), boughtUsd: Number(s.total_buy_usd ?? 0) }))
  })
}

/** finds $TICKER or a mint address in a chat line and resolves it to a token address */
export async function resolveMention(env: Env, text: string): Promise<string | null> {
  const mint = text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0]
  if (mint) return mint
  const sym = text.match(/\$([A-Za-z][A-Za-z0-9]{1,11})\b/)?.[1]
  if (!sym) return null
  const r = await cached(env, `sym:${sym.toLowerCase()}`, 3600, async (): Promise<string> => {
    const j = await cg<{ coins: { id: string; symbol: string; market_cap_rank: number | null }[] }>(env, `/search?query=${encodeURIComponent(sym)}`)
    for (const c of j.coins.filter((c) => c.symbol.toLowerCase() === sym.toLowerCase()).slice(0, 3)) {
      const coin = await cg<{ platforms?: Record<string, string> }>(env, `/coins/${c.id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`)
      if (c.id === 'solana') return SOL
      const addr = coin.platforms?.solana
      if (addr) return addr
    }
    return '' // no Solana coin by that name; '' is cached too, so it isn't looked up on every message
  })
  return r || null
}
