// Talks to our Worker (server/), which holds the CoinGecko key. Also builds the demo circle used in previews.
export const API = process.env.EXPO_PUBLIC_API ?? 'https://huddle-api.dollartoday.workers.dev'

export interface TokenInfo { address: string; symbol: string; name: string; image: string | null; priceUsd: number }
export interface Card extends TokenInfo { change: { h1: number | null; h24: number | null }; chart: number[]; volume24hUsd: number | null; liquidityUsd: number | null; marketCapUsd: number | null; launchedAt?: number | null }
export interface Member { wallet: string; name: string; avatar: string; photo?: number; seeker?: boolean; skr?: string | null; joinedAt: number }
export interface Moment {
  id: string; wallet: string; at: number; kind: 'buy' | 'sell' | 'gain' | 'hold'
  token: TokenInfo; usd: number | null; amount: number | null; priceUsd: number | null; tx: string | null; value?: number
  sincePct: number | null
  /** a sell: percent made or lost against the average buy */
  result?: number
  /** left out of your feed by your settings; still counted on the Week tab */
  hidden?: boolean
  reactions: Record<string, string[]>
  tips: { from: string; usd: number; tx: string; at: number }[]
}
export interface Gif { id?: string; title?: string; url: string; w: number; h: number }
export interface Message { id: string; wallet: string; at: number; kind: 'text' | 'ping' | 'moment' | 'tip' | 'join'; text: string; token?: string | null; momentId?: string; gif?: Gif; posted?: boolean }
export interface Circle { id: string; name: string; invite: string; members: Member[]; mutes: string[]; createdBy?: string; former?: Record<string, string> }

let token: string | null = null
export const setToken = (t: string | null) => { token = t }
/** a friend's photo; the version in the URL makes a new photo replace the cached one */
export const photoUrl = (wallet: string, v: number) => `${API}/v1/photos/${wallet}?v=${v}&token=${encodeURIComponent(token ?? '')}`

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(API + path, {
    method: init?.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j?.error ?? `Server error ${r.status}`)
  return j as T
}

export interface Profile { wallet: string; name: string; avatar: string; photo?: number; seeker?: boolean; skr?: string | null; autoShare?: boolean; loudPings?: boolean; mutedChats?: string[]; feedMin?: number; feedSells?: boolean; feedHide?: string[]; circles: string[]; showAmounts: boolean; createdAt: number }
/** one of your own recent trades, waiting for you to share it (or not) */
export interface InboxTrade { id: string; at: number; side: 'buy' | 'sell'; token: string; usd: number | null; amount: number | null; priceUsd: number | null; tx: string | null; tokenInfo: TokenInfo | null; sincePct: number | null }

export const api = {
  authMessage: (wallet: string) => call<{ message: string }>('/v1/auth/message', { method: 'POST', body: { wallet } }),
  authVerify: (wallet: string, message: string, signature: string) => call<{ token: string; profile: Profile }>('/v1/auth/verify', { method: 'POST', body: { wallet, message, signature } }),
  me: () => call<Profile>('/v1/me'),
  testPush: (kind: 'ping' | 'chat') => call<{ ok: true }>('/v1/me/test-push', { method: 'POST', body: { kind } }),
  gifs: (q: string) => call<Gif[]>(`/v1/gifs?q=${encodeURIComponent(q)}`),
  setPhoto: (jpeg: string) => call<Profile>('/v1/me/photo', { method: 'PUT', body: { jpeg } }),
  removePhoto: () => call<Profile>('/v1/me/photo', { method: 'DELETE' }),
  updateMe: (patch: Partial<Pick<Profile, 'name' | 'avatar' | 'showAmounts' | 'autoShare' | 'loudPings' | 'feedMin' | 'feedSells'>> & { pushToken?: string; muteChat?: { circle: string; on: boolean }; feedHide?: { wallet: string; on: boolean } }) => call<Profile>('/v1/me', { method: 'PUT', body: patch }),
  postMoment: (circle: string, momentId: string, caption = '') => call<Message>(`/v1/circles/${circle}/post`, { method: 'POST', body: { momentId, caption } }),
  inbox: (fresh = false) => call<InboxTrade[]>(fresh ? '/v1/inbox?fresh=1' : '/v1/inbox'),
  positions: () => call<{ token: string; avgBuyUsd: number | null; upPct: number }[]>('/v1/positions'),
  share: (id: string, caption = '', circles?: string[]) => call<{ ok: true }>('/v1/inbox/share', { method: 'POST', body: { id, caption, ...(circles ? { circles } : {}) } }),
  dismiss: (id: string) => call<{ ok: true }>('/v1/inbox/dismiss', { method: 'POST', body: { id } }),
  createCircle: (name: string) => call<{ id: string; invite: string; name: string }>('/v1/circles', { method: 'POST', body: { name } }),
  joinCircle: (invite: string) => call<{ id: string; invite: string; name: string }>('/v1/circles/join', { method: 'POST', body: { invite } }),
  tip: (id: string, momentId: string, usd: number, tx: string) => call<Moment>(`/v1/circles/${id}/tip`, { method: 'POST', body: { momentId, usd, tx } }),
  mute: (id: string, wallet: string, on: boolean) => call<{ mutes: string[] }>(`/v1/circles/${id}/mute`, { method: 'POST', body: { wallet, on } }),
  socketUrl: (id: string) => `${API.replace(/^http/, 'ws')}/v1/circles/${id}/ws?token=${encodeURIComponent(token ?? '')}`,
  coin: (address: string) => call<Card>(`/v1/coin/${address}`),
  /** up to 30 cards in one request */
  coins: (addresses: string[]) => (addresses.length ? call<Card[]>(`/v1/coins?a=${addresses.slice(0, 30).join(',')}`) : Promise.resolve([] as Card[])),
  circles: () => call<Circle[]>('/v1/circles'),
  leaveCircle: (id: string) => call<{ ok: true }>(`/v1/circles/${id}/leave`, { method: 'POST', body: {} }),
  kick: (id: string, wallet: string) => call<{ ok: true }>(`/v1/circles/${id}/kick`, { method: 'POST', body: { wallet } }),
  feed: (id: string) => call<Moment[]>(`/v1/circles/${id}/feed`),
  chat: (id: string, after = 0) => call<Message[]>(`/v1/circles/${id}/chat?after=${after}`),
  say: (id: string, text: string, gif?: Gif) => call<Message>(`/v1/circles/${id}/chat`, { method: 'POST', body: { text, gif } }),
  react: (id: string, momentId: string, emoji: string) => call<Moment>(`/v1/circles/${id}/react`, { method: 'POST', body: { momentId, emoji } }),
}

// ---------------- demo circle (preview only) ----------------
export const DEMO_ME = 'DemoYouXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'
/** the signed-in wallet (the demo wallet until someone signs in). Screens read it to tell "you" apart */
export let ME = DEMO_ME
export const setMe = (w: string) => { ME = w }
export const DEMO_MEMBERS: Member[] = [
  { wallet: DEMO_ME, name: 'You', avatar: '🦊', joinedAt: 0 },
  { wallet: 'DemoMayaXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', name: 'Maya', avatar: '🐼', joinedAt: 0 },
  { wallet: 'DemoLeoXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', name: 'Leo', avatar: '🦁', joinedAt: 0 },
  { wallet: 'DemoPriyaXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', name: 'Priya', avatar: '🐙', joinedAt: 0 },
  { wallet: 'DemoDiegoXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', name: 'Diego', avatar: '🐯', joinedAt: 0 },
  { wallet: 'DemoSamXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', name: 'Sam', avatar: '🐸', joinedAt: 0 },
]
const W = Object.fromEntries(DEMO_MEMBERS.map((m) => [m.name, m.wallet]))
export const MINTS = {
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  POPCAT: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
  SOL: 'So11111111111111111111111111111111111111112',
}

/** a believable circle built on live CoinGecko cards; the friends and their moves are made up */
export async function demo(): Promise<{ circle: Circle; moments: (Moment & { card: Card })[]; chat: Message[]; cards: Record<string, Card> }> {
  const entries = await Promise.all(Object.entries(MINTS).map(async ([k, a]) => [k, await api.coin(a).catch(() => api.coin(a))] as const))
  const cards = Object.fromEntries(entries) as Record<keyof typeof MINTS, Card>
  const now = Date.now(), H = 3600_000
  // demo trades sit on real prices: each buy lands on a real low of the last two days, and the % is what the chart says since then
  const lowAt = (chart: number[], from = 40, to = 3) => { const n = chart.length; let bi = Math.max(0, n - 1 - from); for (let i = bi; i <= n - 1 - to; i++) if (chart[i] < chart[bi]) bi = i; return n - 1 - bi }
  const sinceAt = (chart: number[], h: number) => chart.length > h ? (chart[chart.length - 1] / chart[chart.length - 1 - h] - 1) * 100 : 0
  const mk = (id: string, who: string, kind: Moment['kind'], sym: keyof typeof MINTS, hours: number | 'low', _since: number, extra: Partial<Moment> = {}): Moment & { card: Card } => {
    const c = cards[sym]
    const hoursAgo = hours === 'low' ? lowAt(c.chart) : hours
    const since = sinceAt(c.chart, hoursAgo)
    return {
      id, wallet: W[who], at: now - hoursAgo * H, kind, token: c, usd: null, amount: null, priceUsd: c.priceUsd / (1 + since / 100), tx: null, sincePct: since,
      reactions: {}, tips: [], card: c, ...extra,
    }
  }
  const moments = ([
    mk('m1', 'Maya', 'buy', 'JUP', 'low', 0, { reactions: { '🔥': [W.Leo, W.Sam], '👀': [W.Priya] }, tips: [{ from: W.Leo, usd: 1, tx: 'x', at: now }] }),
    mk('m2', 'Leo', 'buy', 'BONK', 'low', 0, { reactions: { '🚀': [W.Maya, W.Diego, W.Priya, DEMO_ME], '😂': [W.Sam] }, tips: [{ from: W.Maya, usd: 2, tx: 'y', at: now }, { from: W.Sam, usd: 1, tx: 'z', at: now }] }),
    mk('m3', 'Priya', 'buy', 'SOL', 'low', 0, { reactions: { '❤️': [W.Maya, W.Leo] } }),
    mk('m4', 'Diego', 'sell', 'WIF', 20, 0, { reactions: { '💀': [W.Leo, W.Sam, W.Maya] } }),
    mk('m5', 'Sam', 'buy', 'POPCAT', 30, 0, { reactions: { '👀': [W.Diego] } }),
  ]).sort((a, b) => b.at - a.at)
  const chat: Message[] = [
    { id: 'c1', wallet: W.Maya, at: now - 2.1 * H, kind: 'moment', text: 'finally got in', token: MINTS.JUP, momentId: 'm1' },
    { id: 'c2', wallet: W.Leo, at: now - 2 * H, kind: 'text', text: 'nice entry, $JUP looks strong', token: MINTS.JUP },
    { id: 'c3', wallet: W.Leo, at: now - 1.9 * H, kind: 'tip', text: 'Leo tipped Maya $1', momentId: 'm1' },
    { id: 'c4', wallet: W.Diego, at: now - 0.4 * H, kind: 'ping', text: '$BONK squeeze, shorts getting wiped', token: MINTS.BONK },
    { id: 'c5', wallet: W.Priya, at: now - 0.3 * H, kind: 'text', text: 'on it 👀' },
    { id: 'c6', wallet: W.Sam, at: now - 0.1 * H, kind: 'text', text: 'who is watching the market open tonight?' },
  ]
  // the move alert the server sends when a coin the clique holds swings: here the demo coin that really moved most today
  const held = moments.filter((m) => m.kind !== 'sell')
  const mover = held.map((m) => m.card).filter((k) => k.change.h24 !== null).sort((a, b) => Math.abs(b.change.h24!) - Math.abs(a.change.h24!))[0]
  if (mover) {
    const names = [...new Set(held.filter((m) => m.card.address === mover.address).map((m) => DEMO_MEMBERS.find((x) => x.wallet === m.wallet)?.name ?? ''))].filter(Boolean)
    const p = mover.change.h24!
    chat.push({ id: 'c7', wallet: '', at: now - 0.05 * H, kind: 'join', text: `$${mover.symbol} is ${p >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(p))}% today. ${names.join(' and ')} ${names.length === 1 ? 'holds' : 'hold'} it`, token: mover.address })
  }
  return { circle: { id: 'demo', name: 'Moon Squad', invite: 'demo', members: DEMO_MEMBERS, mutes: [], createdBy: DEMO_ME }, moments, chat, cards }
}
