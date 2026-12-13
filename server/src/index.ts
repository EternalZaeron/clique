import { kv, type Edit } from './store'
// Huddle API: sign in with a wallet, circles of friends, moments found in CoinGecko wallet data, coin cards.
import { seekerInfo } from './seeker'
import { card, tokens, walletPnl, walletTrades, type Trade } from './coins'
import { wants, type Moment } from './circle'
import { b58decode, b64decode, cached, cg, limit, fail, isWallet, json, makeSession, randomId, readSession, verifyWallet, type Env } from './lib'

import { ICON_PNG_B64 } from './brand'
import { send } from './push'
import { usdcTransfer } from './solana'
export { Circle } from './circle'
export { Store } from './store'

export interface Profile { wallet: string; name: string; avatar: string; photo?: number; seeker?: boolean; skr?: string | null; autoShare?: boolean; autoShareSince?: number; loudPings?: boolean; mutedChats?: string[]; feedMin?: number; feedSells?: boolean; feedHide?: string[]; circles: string[]; showAmounts: boolean; pushToken?: string; createdAt: number }
const AVATARS = ['🦊', '🐸', '🐼', '🐯', '🦁', '🐙', '🦄', '🐵', '🐧', '🐨', '🐻', '🐰']

async function profile(env: Env, wallet: string): Promise<Profile> {
  const p = await kv(env).get<Profile>(`user:${wallet}`, 'json')
  if (p) return p
  const fresh: Profile = { wallet, name: `${wallet.slice(0, 4)}…${wallet.slice(-4)}`, avatar: AVATARS[b58decode(wallet)[0] % AVATARS.length], circles: [], showAmounts: false, createdAt: Date.now() }
  await kv(env).put(`user:${wallet}`, JSON.stringify(fresh))
  return fresh
}
/** the page an invite link opens. The code goes into the app through its huddle:// link; nothing here reads the clique */
function invitePage(code: string, apk?: string) {
  const app = `intent://join/${code}#Intent;scheme=huddle;package=app.clique.mobile;${apk ? `S.browser_fallback_url=${encodeURIComponent(apk)};` : ''}end`
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Join a clique</title><meta name="robots" content="noindex"><style>
:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f0d14;color:#f6f3fa;font:16px/1.45 system-ui,-apple-system,Roboto,sans-serif}
main{width:min(420px,100% - 32px);text-align:center}h1{font-size:30px;line-height:1.1;margin:0 0 8px;letter-spacing:-.02em}p{color:#a49eb3;margin:0 0 24px}
a.b{display:block;padding:16px;border-radius:28px;background:#f6f3fa;color:#0f0d14;font-weight:800;text-decoration:none;font-size:17px}
.code{margin-top:28px;padding:16px;border-radius:20px;background:#1d1a24}.code b{display:block;font-size:26px;letter-spacing:3px;margin-top:4px;user-select:all}
.q{margin-top:18px;font-size:14px}.q a{color:#f6f3fa}</style></head><body><main>
<h1>You're invited to a clique</h1><p>A few close friends who see each other's Solana trades and can ping each other loudly.</p>
<a class="b" href="${app}">Open in Clique</a>
<div class="code">Or enter this invite code in the app<b>${code}</b></div>
${apk ? `<p class="q">No app yet? <a href="${apk}">Download Clique for Android</a></p>` : ''}
</main></body></html>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } })
}

/** every clique the server knows of, so the timer can check them. Noted once per running copy of the Worker */
const noted = new Set<string>()
const note = async (env: Env, id: string) => { if (!noted.has(id)) { noted.add(id); await kv(env).listEdit('cliques', id, true) } }

const MOVE_PCT = 20
async function movers(env: Env) {
  const all = (await kv(env).get<string[]>('cliques', 'json')) ?? []
  const from = Number((await kv(env).get('cliques:cursor')) ?? 0) % Math.max(1, all.length)
  await kv(env).put('cliques:cursor', String(from + 20 >= all.length ? 0 : from + 20))
  for (const id of all.slice(from, from + 20)) {
    try {
      const r = await circle(env, id, '~cron', '/held')
      if (r.status === 404) { await kv(env).listEdit('cliques', id, false); continue }
      if (!r.ok) continue
      const { held } = (await r.json()) as { held: Record<string, string[]> }
      // the coins the most people hold, at most five per clique per check
      for (const [token, holders] of Object.entries(held).sort((a, b) => b[1].length - a[1].length).slice(0, 5)) {
        const k = await card(env, token).catch(() => null)
        const pct = k?.change.h24
        if (!k || pct == null || !isFinite(pct) || Math.abs(pct) < MOVE_PCT) continue
        // once per coin and direction every 12 hours, so a coin hovering around +20% doesn't buzz all day
        if (!(await kv(env).claim(`move:${id}:${token}:${pct > 0 ? 'up' : 'down'}`, '1', 12 * 3600))) continue
        await circle(env, id, '~cron', '/move', post({ token, symbol: k.symbol, pct, holders }))
      }
    } catch { /* next round */ }
  }
}

const circle = (env: Env, id: string, wallet: string, path: string, init?: RequestInit) =>
  env.CIRCLE.get(env.CIRCLE.idFromName(id)).fetch(`https://circle${path}`, { ...init, headers: { ...(init?.headers ?? {}), 'x-wallet': wallet, 'content-type': 'application/json' } })
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

/** the wallet's recent trades that are not yet shared or dismissed: the "share this?" inbox */
async function inbox(env: Env, wallet: string, fresh = false): Promise<Trade[]> {
  const done = new Set(await kv(env).get<string[]>(`done:${wallet}`, 'json') ?? [])
  const trades = await walletTrades(env, wallet, fresh)
  return trades.filter((t) => !done.has(t.id)).slice(0, 20)
}
async function markDone(env: Env, wallet: string, id: string) {
  const done = await kv(env).get<string[]>(`done:${wallet}`, 'json') ?? []
  if (!done.includes(id)) done.push(id)
  await kv(env).put(`done:${wallet}`, JSON.stringify(done.slice(-500)))
}

/** moments with live token data and what the move is worth now */
async function enrich(env: Env, moments: Moment[], viewer: string, showAmounts: Map<string, boolean>) {
  const toks = await tokens(env, moments.map((m) => m.token)).catch(() => ({} as Awaited<ReturnType<typeof tokens>>))
  return moments.map((m) => {
    const t = toks[m.token]
    const sinceUsd = t && m.priceUsd ? (t.priceUsd / m.priceUsd - 1) * 100 : null
    const hide = m.wallet !== viewer && !showAmounts.get(m.wallet)
    return { ...m, usd: hide ? null : m.usd, amount: hide ? null : m.amount, tx: hide ? null : m.tx, token: t ?? { address: m.token, symbol: '?', name: 'Unknown token', image: null, priceUsd: 0 }, sincePct: sinceUsd }
  })
}

/** posts one of your trades into your cliques as a moment */
async function shareTrade(env: Env, p: Profile, t: Trade, circles?: string[], caption = '') {
  const tok = (await tokens(env, [t.token]))[t.token]
  // a sell carries its result: the sale price against what the coins cost on average
  const avg = t.side === 'sell' && t.priceUsd ? (await walletPnl(env, p.wallet).catch(() => [])).find((x) => x.token === t.token)?.avgBuyUsd : null
  const result = avg ? (t.priceUsd! / avg - 1) * 100 : undefined
  const moment = { id: t.id, at: t.at, kind: t.side, token: t.token, usd: t.usd, amount: t.amount, priceUsd: t.priceUsd, tx: t.tx, ...(result !== undefined && isFinite(result) ? { result } : {}) }
  const targets = (circles ?? p.circles).filter((c) => p.circles.includes(c))
  await Promise.all(targets.map((c) => circle(env, c, p.wallet, '/moment', post({ moment, open: p.showAmounts, caption: caption.slice(0, 140), summary: `${t.side === 'buy' ? 'bought' : 'sold'} ${tok?.symbol ?? 'a token'}` }))))
  await markDone(env, p.wallet, t.id)
  return targets
}

/** with "ask before sharing" off: post every new trade made since it was switched off */
async function autoShare(env: Env, p: Profile, fresh = false) {
  if (!p.autoShare || !p.circles.length) return 0
  const list = (await inbox(env, p.wallet, fresh)).filter((t) => t.at >= (p.autoShareSince ?? Date.now()))
  for (const t of list) await shareTrade(env, p, t)
  return list.length
}

export default {
  // every minute: post new trades for everyone who switched "ask before sharing" off
  async scheduled(c: ScheduledController, env: Env): Promise<void> {
    // every 15 minutes: did a coin some clique holds move 20% or more today?
    if (new Date(c.scheduledTime).getUTCMinutes() % 15 === 0) await movers(env).catch(() => {})
    // a slice per run, rotating, so a long list never runs past the Worker's limits
    const all = (await kv(env).get<string[]>('autoshare', 'json')) ?? []
    const from = Number((await kv(env).get('autoshare:cursor')) ?? 0) % Math.max(1, all.length)
    const list = all.slice(from, from + 25)
    await kv(env).put('autoshare:cursor', String(from + 25 >= all.length ? 0 : from + 25))
    for (const w of list) {
      try { const p = await kv(env).get<Profile>(`user:${w}`, 'json'); if (p) await autoShare(env, p) } catch { /* try again next run */ }
    }
  },
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === 'OPTIONS') return json({})
    const url = new URL(req.url)
    const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
    const path = url.pathname
    const body = req.method === 'POST' || req.method === 'PUT' ? ((await req.json().catch(() => ({}))) as Record<string, any>) : {}
    try {
      // local testing only: started with `wrangler dev --var DEV_TOOLS:1`, never set on the live Worker
      if ((env as unknown as { DEV_TOOLS?: string }).DEV_TOOLS === '1' && path.startsWith('/dev/')) {
        if (path === '/dev/move') return circle(env, String(body.id), '~cron', '/move', post(body))
        if (path === '/dev/trades') return json(await walletTrades(env, String(url.searchParams.get('w'))))
        if (path === '/dev/held') return circle(env, String(url.searchParams.get('id')), '~cron', '/held')
      }
      // ---- an invite link: opens the app on Android, which joins in one tap; otherwise shows the code ----
      const inv = path.match(/^\/join\/([A-Za-z0-9]{4,20})$/)
      if (inv && req.method === 'GET') return invitePage(inv[1], (env as unknown as { APK_URL?: string }).APK_URL)
      // ---- the app's Solana reads go through here, so the RPC key stays on the server. Only what the app uses ----
      if (path === '/v1/rpc' && req.method === 'POST') {
        const ok = new Set(['getBalance', 'getTokenAccountsByOwner', 'getLatestBlockhash', 'getSignatureStatuses', 'getAccountInfo', 'getMultipleAccounts', 'getMinimumBalanceForRentExemption', 'getFeeForMessage', 'sendTransaction', 'simulateTransaction', 'getEpochInfo', 'getSlot', 'getBlockHeight'])
        const calls = Array.isArray(body) ? body : [body]
        if (!calls.length || calls.length > 10 || calls.some((c) => !c || !ok.has(c.method))) return fail(400, 'That call is not allowed')
        if (!limit(`rpc:${ip}`, 120)) return fail(429, 'Slow down a little and try again')
        const r = await fetch(env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } })
      }
      // ---- sign in: the app asks for a message, the wallet signs it, we hand back a session ----
      if (path === '/v1/auth/message' && req.method === 'POST') {
        if (!isWallet(body.wallet)) return fail(400, 'Bad wallet address')
        if (!limit(`auth:${ip}`, 20)) return fail(429, 'Too many tries. Wait a minute')
        // the exact text is kept server-side under its own nonce: a signature over anything else,
        // say a look-alike message from another site, never signs you in here
        const nonce = randomId(16)
        const message = `Sign in to Clique\n\nThis only proves you own this wallet. It costs nothing and moves no funds.\n\nWallet: ${body.wallet}\nApp: ${url.host}\nNonce: ${nonce}\nIssued: ${new Date().toISOString()}`
        await kv(env).put(`authmsg:${nonce}`, JSON.stringify({ wallet: body.wallet, message }), { expirationTtl: 600 })
        return json({ message })
      }
      if (path === '/v1/auth/verify' && req.method === 'POST') {
        if (!isWallet(body.wallet)) return fail(400, 'Bad wallet address')
        if (typeof body.signature !== 'string' || typeof body.message !== 'string') return fail(400, 'Missing signature')
        const nonce = body.message.match(/\nNonce: ([A-Za-z0-9]+)\n/)?.[1]
        const issued = nonce ? await kv(env).get<{ wallet: string; message: string }>(`authmsg:${nonce}`, 'json') : null
        if (!issued || issued.wallet !== body.wallet || issued.message !== body.message) return fail(401, 'Sign-in expired, try again')
        const sig = /^[A-Za-z0-9+/_-]+=*$/.test(body.signature) && body.signature.length > 80 && !/^[1-9A-HJ-NP-Za-km-z]+$/.test(body.signature) ? b64decode(body.signature) : b58decode(body.signature)
        if (!(await verifyWallet(body.wallet, body.message, sig))) return fail(401, 'Signature does not match the wallet')
        await kv(env).delete(`authmsg:${nonce}`)
        return json({ token: await makeSession(env, body.wallet), profile: await profile(env, body.wallet) })
      }
      if (path === '/v1/health') return json({ ok: true })
      // what a wallet shows while Clique asks to connect: the icon and a one-line page
      if (path === '/icon.png' || path === '/favicon.ico') {
        return new Response(Uint8Array.from(atob(ICON_PNG_B64), (ch) => ch.charCodeAt(0)), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } })
      }
      if (path === '/') {
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Clique</title><link rel="icon" href="/icon.png"><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#6B54E1;color:#fff;font:600 18px system-ui"><div style="text-align:center"><img src="/icon.png" width="96" height="96" style="border-radius:22px"><p>Clique: your friends\' trades on Solana</p></div>', { headers: { 'content-type': 'text/html; charset=utf-8' } })
      }

      // ---- Digital Asset Links: tells wallets that the Clique app (this package, signed with our release key) owns this domain,
      // so Phantom and others can verify the app instead of warning that it may be impersonating someone ----
      if (path === '/.well-known/assetlinks.json') return new Response(JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'], target: { namespace: 'android_app', package_name: 'app.clique.mobile', sha256_cert_fingerprints: ['6C:5C:0D:04:29:04:45:68:5D:B7:8C:E2:4B:4A:E4:3A:2C:4B:0A:0D:E3:DE:F0:45:A2:51:F9:E9:95:9D:F8:99'] } }]), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } })

      // ---- coin card, public ----
      const coin = path.match(/^\/v1\/coin\/([1-9A-HJ-NP-Za-km-z]{32,44})$/)
      if (coin && !limit(`coin:${ip}`, 60)) return fail(429, 'Too many requests. Wait a minute')
      if (coin) { const k = await card(env, coin[1]).catch(() => null); return k ? json(k) : fail(404, 'CoinGecko does not know this token') }
      // many cards in one request (up to 30), so a screen full of coins is one call, not thirty
      if (path === '/v1/coins') {
        if (!limit(`coins:${ip}`, 40)) return fail(429, 'Too many requests. Wait a minute')
        const list = [...new Set((url.searchParams.get('a') ?? '').split(',').filter((a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)))].slice(0, 30)
        const cards = await Promise.all(list.map((a) => card(env, a).catch(() => null)))
        return json(cards.filter(Boolean))
      }

      // ---- GIF search for chat, through GIPHY; the key never leaves the server. Open to the demo too,
      // with each search cached a few minutes so the GIPHY quota lasts ----
      if (path === '/v1/gifs') {
        if (!env.GIPHY_KEY) return fail(503, 'GIFs are not set up yet')
        if (!limit(`gifs:${ip}`, 30)) return fail(429, 'Too many searches. Wait a minute')
        const q = (url.searchParams.get('q') ?? '').trim().slice(0, 50)
        const g = new URL(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}`)
        g.searchParams.set('api_key', env.GIPHY_KEY); g.searchParams.set('limit', '24'); g.searchParams.set('rating', 'pg-13')
        if (q) g.searchParams.set('q', q)
        try {
          return json(await cached(env, `gifs:${q.toLowerCase()}`, 300, async () => {
            const r = await fetch(g)
            if (!r.ok) throw new Error('giphy')
            const j = (await r.json()) as { data: { id: string; title: string; images: { fixed_width: { webp?: string; url: string; width: string; height: string } } }[] }
            return j.data.map((x) => ({ id: x.id, title: x.title, url: x.images.fixed_width.webp ?? x.images.fixed_width.url, w: Number(x.images.fixed_width.width), h: Number(x.images.fixed_width.height) }))
          }))
        } catch { return fail(502, 'GIF search is unavailable right now') }
      }

      const me = await readSession(env, req)
      if (!me) return fail(401, 'Sign in first')
      if (!limit(`w:${me}`, 120)) return fail(429, 'Slow down a little and try again')

      // ---- profile photos: a small square JPEG the phone has already shrunk; friends fetch it by wallet ----
      const photo = path.match(/^\/v1\/photos\/([1-9A-HJ-NP-Za-km-z]{32,44})$/)
      if (photo) {
        // a face is shown only to people you share a clique with
        if (photo[1] !== me) {
          const [a, b] = await Promise.all([profile(env, me), kv(env).get<Profile>(`user:${photo[1]}`, 'json')])
          if (!b || !a.circles.some((c) => b.circles.includes(c))) return fail(404, 'No photo')
        }
        const b64 = await kv(env).get(`photo:${photo[1]}`)
        if (!b64) return fail(404, 'No photo')
        return new Response(b64decode(b64), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } })
      }
      if (path === '/v1/me/photo') {
        const p = await profile(env, me)
        if (req.method === 'PUT') {
          const jpeg = String(body.jpeg ?? '')
          if (!jpeg.startsWith('/9j/')) return fail(400, 'Send a JPEG photo')
          if (jpeg.length > 120_000) return fail(400, 'That photo is too big. Pick a smaller one')
          await kv(env).put(`photo:${me}`, jpeg)
          p.photo = Date.now()
          await kv(env).edit(`user:${me}`, { set: { photo: p.photo } })
        } else if (req.method === 'DELETE') {
          await kv(env).delete(`photo:${me}`)
          p.photo = 0
          await kv(env).edit(`user:${me}`, { set: { photo: 0 } })
        } else return fail(405, 'Use PUT or DELETE')
        await Promise.all(p.circles.map((c) => circle(env, c, me, '/profile', post({ name: p.name, avatar: p.avatar, photo: p.photo }))))
        return json(p)
      }

      // ---- send yourself a test notification, to hear what a ping or a message sounds like ----
      if (path === '/v1/me/test-push' && req.method === 'POST') {
        const p = await profile(env, me)
        if (!p.pushToken) return fail(400, 'Notifications are not on for this phone yet')
        const loud = body.kind === 'ping'
        // a few seconds' wait: lock the phone or go home first, the way a real ping finds you
        const token = p.pushToken
        ctx.waitUntil(new Promise((r) => setTimeout(r, 5000)).then(() => send(env, me, token, loud
          ? { title: 'Test ping', body: 'This is how a loud ping from your clique sounds', channel: p.loudPings === false ? 'chat' : 'pings', data: { test: 1 } }
          : { title: 'Clique', body: 'This is how a chat message sounds', channel: 'chat', data: { test: 1 } })).catch(() => {}))
        return json({ ok: true, in: 5 })
      }

      if (path === '/v1/me') {
        const p = await profile(env, me)
        // the Seeker badge and .skr name: checked in the background, then copied into every clique the wallet is in
        const check = seekerInfo(env, me).then(async (s) => {
          if (!s || (p.seeker !== undefined && s.seeker === p.seeker && s.skr === (p.skr ?? null))) return
          await kv(env).edit(`user:${me}`, { set: { seeker: s.seeker, skr: s.skr } })
          await Promise.all(p.circles.map((c) => circle(env, c, me, '/profile', post({ seeker: s.seeker, skr: s.skr }))))
          Object.assign(p, { seeker: s.seeker, skr: s.skr })
        }).catch(() => {})
        // the first time, wait for it so the badge shows right away; after that it refreshes in the background
        if (p.seeker === undefined) await check; else ctx.waitUntil(check)
        if (req.method === 'PUT') {
          const op: Edit = { set: {}, unset: [], add: {}, del: {} }
          if (typeof body.name === 'string' && body.name.trim()) op.set!.name = body.name.trim().slice(0, 24)
          if (typeof body.avatar === 'string' && body.avatar) op.set!.avatar = body.avatar.slice(0, 8)
          if (typeof body.showAmounts === 'boolean') op.set!.showAmounts = body.showAmounts
          if (typeof body.loudPings === 'boolean') op.set!.loudPings = body.loudPings
          if (typeof body.feedMin === 'number' && body.feedMin >= 0 && body.feedMin <= 1e6) op.set!.feedMin = body.feedMin
          if (typeof body.feedSells === 'boolean') op.set!.feedSells = body.feedSells
          if (body.feedHide && isWallet(body.feedHide.wallet) && body.feedHide.wallet !== me) {
            if (body.feedHide.on) op.add!.feedHide = body.feedHide.wallet; else op.del!.feedHide = body.feedHide.wallet
          }
          if (typeof body.autoShare === 'boolean' && body.autoShare !== !!p.autoShare) {
            op.set!.autoShare = body.autoShare
            if (body.autoShare) op.set!.autoShareSince = Date.now(); else op.unset!.push('autoShareSince')
            await kv(env).listEdit('autoshare', me, body.autoShare)
          }
          // mute or unmute one clique's chat; loud pings are separate and still come through
          if (body.muteChat && typeof body.muteChat.circle === 'string' && p.circles.includes(body.muteChat.circle)) {
            if (body.muteChat.on) op.add!.mutedChats = body.muteChat.circle; else op.del!.mutedChats = body.muteChat.circle
          }
          // a phone's push token belongs to one wallet at a time: whoever signed in on it last.
          // An empty token (sign-out) stops this wallet's notifications on that phone.
          if (typeof body.pushToken === 'string') {
            const t = body.pushToken.slice(0, 400)
            if (t) {
              const prev = await kv(env).get(`pushtoken:${t}`)
              if (prev && prev !== me) await kv(env).edit(`user:${prev}`, { unsetIf: { pushToken: t } })
              await kv(env).put(`pushtoken:${t}`, me)
              op.set!.pushToken = t
            } else if (p.pushToken) {
              op.unset!.push('pushToken')
              if ((await kv(env).get(`pushtoken:${p.pushToken}`)) === me) await kv(env).delete(`pushtoken:${p.pushToken}`)
            }
          }
          const next = await kv(env).edit<Profile>(`user:${me}`, op)
          if (next) Object.assign(p, next)
          if (op.set!.name || op.set!.avatar) await Promise.all(p.circles.map((c) => circle(env, c, me, '/profile', post({ name: p.name, avatar: p.avatar }))))
        }
        return json(p)
      }

      // ---- the "share this?" inbox built from the wallet's trades on CoinGecko ----
      if ((path === '/v1/inbox' || path === '/v1/widgets') && !limit(`heavy:${me}`, 30)) return fail(429, 'Slow down a little and try again')
      if (path === '/v1/inbox') {
        const fresh = url.searchParams.get('fresh') === '1'
        await autoShare(env, await profile(env, me), fresh).catch(() => 0)
        const trades = await inbox(env, me, fresh)
        const toks = await tokens(env, trades.map((t) => t.token))
        return json(trades.map((t) => ({ ...t, tokenInfo: toks[t.token] ?? null, sincePct: toks[t.token] && t.priceUsd ? (toks[t.token].priceUsd / t.priceUsd - 1) * 100 : null })))
      }
      if (path === '/v1/inbox/dismiss' && req.method === 'POST') { await markDone(env, me, String(body.id)); return json({ ok: true }) }
      if (path === '/v1/inbox/share' && req.method === 'POST') {
        const p = await profile(env, me)
        const t = (await walletTrades(env, me)).find((x) => x.id === body.id)
        if (!t) return fail(404, 'That trade is no longer in your recent history')
        const targets = await shareTrade(env, p, t, Array.isArray(body.circles) ? body.circles.map(String) : undefined, String(body.caption ?? ''))
        return json({ ok: true, circles: targets })
      }
      // share a standing position: "up X%" or "holding N days", worked out from the wallet's PnL on CoinGecko
      if (path === '/v1/positions') {
        const pnl = await walletPnl(env, me)
        const open = pnl.filter((x) => x.unrealizedUsd !== null && x.avgBuyUsd).slice(0, 40)
        const toks = await tokens(env, open.map((x) => x.token))
        return json(open.filter((x) => toks[x.token]).map((x) => ({ ...x, tokenInfo: toks[x.token], upPct: (toks[x.token].priceUsd / x.avgBuyUsd! - 1) * 100 })).sort((a, b) => b.upPct - a.upPct))
      }
      if (path === '/v1/positions/share' && req.method === 'POST') {
        const p = await profile(env, me)
        const pos = (await walletPnl(env, me)).find((x) => x.token === body.token)
        if (!pos?.avgBuyUsd) return fail(404, 'No open position in that token')
        if (pos.unrealizedUsd === null) return fail(404, 'No open position in that token')
        const tok = (await tokens(env, [pos.token]))[pos.token]
        if (!tok) return fail(404, 'No price for that token right now')
        const upPct = (tok.priceUsd / pos.avgBuyUsd - 1) * 100
        const moment = { id: `gain:${pos.token.slice(0, 8)}:${Date.now()}`, at: Date.now(), kind: 'gain', token: pos.token, usd: null, amount: null, priceUsd: pos.avgBuyUsd, tx: null, value: Math.round(upPct * 10) / 10 }
        // once per coin every 6 hours; the lock is taken only when there is something to post, and dropped if posting fails
        const lock = `gainshare:${me}:${pos.token}`
        if (!(await kv(env).claim(lock, '1', 6 * 3600))) return fail(429, 'You shared this coin recently')
        try {
          await Promise.all(p.circles.map((c) => circle(env, c, me, '/moment', post({ moment, caption: String(body.caption ?? '').slice(0, 140), summary: `${upPct >= 0 ? '+' : ''}${upPct.toFixed(0)}% on ${tok.symbol}` }))))
        } catch (e) { await kv(env).delete(lock); throw e }
        return json({ ok: true })
      }

      // ---- circles ----
      if (path === '/v1/circles' && req.method === 'POST') {
        const p = await profile(env, me)
        if (p.circles.length >= 10) return fail(400, 'You can be in up to 10 cliques')
        const id = randomId(10), invite = randomId(8)
        const r = await circle(env, id, me, '/init', post({ id, invite, name: String(body.name || 'My clique'), profile: { name: p.name, avatar: p.avatar, photo: p.photo ?? 0, seeker: !!p.seeker, skr: p.skr ?? null } }))
        if (!r.ok) return r
        await kv(env).put(`invite:${invite}`, id)
        await note(env, id)
        await kv(env).edit(`user:${me}`, { add: { circles: id } })
        return json(await r.json())
      }
      if (path === '/v1/circles/join' && req.method === 'POST') {
        const id = await kv(env).get(`invite:${String(body.invite).trim()}`)
        if (!id) return fail(404, 'That invite link does not work')
        const p = await profile(env, me)
        if (!p.circles.includes(id) && p.circles.length >= 10) return fail(400, 'You can be in up to 10 cliques')
        const r = await circle(env, id, me, '/join', post({ profile: { name: p.name, avatar: p.avatar, photo: p.photo ?? 0, seeker: !!p.seeker, skr: p.skr ?? null } }))
        if (!r.ok) return r
        await kv(env).edit(`user:${me}`, { add: { circles: id } })
        return json(await r.json())
      }
      if (path === '/v1/circles') {
        const p = await profile(env, me)
        const list = await Promise.all(p.circles.map(async (c) => { const r = await circle(env, c, me, '/state'); if (r.ok) await note(env, c).catch(() => {}); return r.ok ? r.json() : null }))
        return json(list.filter(Boolean))
      }
      const m = path.match(/^\/v1\/circles\/([A-Za-z0-9]{10})(\/.*)?$/)
      if (m) {
        const [, id, sub = '/state'] = m
        if (sub === '/feed') {
          const [feedR, stateR] = await Promise.all([circle(env, id, me, '/feed'), circle(env, id, me, '/state')])
          if (!feedR.ok) return feedR
          const state = (await stateR.json()) as { members: { wallet: string }[] }
          const shows = new Map<string, boolean>()
          await Promise.all(state.members.map(async (x) => shows.set(x.wallet, (await kv(env).get<Profile>(`user:${x.wallet}`, 'json'))?.showAmounts ?? false)))
          // the viewer's feed settings; your own trades always show
          const mine = await profile(env, me)
          // hidden moments still come back, flagged: the feed leaves them out, but the leaderboard and holdings count them
          const list = ((await feedR.json()) as Moment[]).map((x) => (x.wallet === me || wants(mine, x, shows.get(x.wallet)) ? x : { ...x, hidden: true }))
          return json(await enrich(env, list, me, shows))
        }
        if (sub === '/kick' && req.method === 'POST') {
          if (!isWallet(body.wallet)) return fail(400, 'Bad wallet address')
          const r = await circle(env, id, me, '/kick', post({ wallet: body.wallet }))
          if (r.ok) await kv(env).edit(`user:${body.wallet}`, { del: { circles: id, mutedChats: id } })
          return r
        }
        if (sub === '/leave' && req.method === 'POST') {
          await kv(env).edit(`user:${me}`, { del: { circles: id, mutedChats: id } })
          return circle(env, id, me, '/leave', post({}))
        }
        if (sub === '/ws') return env.CIRCLE.get(env.CIRCLE.idFromName(id)).fetch(new Request('https://circle/ws', { headers: { upgrade: 'websocket', 'x-wallet': me } }))
        // a tip counts only once the USDC transfer is found on chain, from you, to the friend who shared
        if (sub === '/tip' && req.method === 'POST') {
          const sig = String(body.tx ?? '')
          if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) return fail(400, 'That is not a Solana transaction')
          // claimed before anything slow happens, so the same transfer can't be counted twice in parallel
          if (!(await kv(env).claim(`tiptx:${sig}`, me))) {
            // the same person retrying a tip that already went through (the first answer got lost): that's a success
            if ((await kv(env).get(`tiptx:${sig}`)) === me) {
              const f = await circle(env, id, me, '/feed')
              const done = f.ok && ((await f.json()) as Moment[]).find((x) => x.id === body.momentId && x.tips.some((t) => t.tx === sig))
              if (done) return json(done)
            }
            return fail(409, 'That transaction was already counted as a tip')
          }
          const release = () => kv(env).delete(`tiptx:${sig}`)
          const st = await circle(env, id, me, '/feed')
          if (!st.ok) { await release(); return st }
          const m = ((await st.json()) as Moment[]).find((x) => x.id === body.momentId)
          if (!m) { await release(); return fail(404, 'No such moment') }
          let usd: number
          try { usd = await usdcTransfer(env, sig, me, m.wallet) } catch (e) { await release(); return fail(400, (e as Error).message) }
          const r = await circle(env, id, me, '/tip', post({ momentId: m.id, usd, tx: sig }))
          if (!r.ok) await release()
          return r
        }
        const pass = ['/state', '/react', '/chat', '/mute', '/post']
        if (pass.includes(sub)) return circle(env, id, me, sub + url.search, req.method === 'POST' ? post(body) : undefined)
      }

      // ---- everything the four home-screen widgets need, in one call (the phone refreshes them in the background) ----
      if (path === '/v1/widgets') {
        const p = await profile(env, me)
        if (!p.circles.length) return json({ empty: true })
        // the clique open in the app, when the phone says which
        const want = url.searchParams.get('circle')
        const id = want && p.circles.includes(want) ? want : p.circles[0]
        const [f, s, ch] = await Promise.all([circle(env, id, me, '/feed'), circle(env, id, me, '/state'), circle(env, id, me, '/chat')])
        if (!f.ok || !s.ok) return fail(503, 'Could not read the clique')
        const state = (await s.json()) as { name: string; members: { wallet: string; name: string }[] }
        const chat = ch.ok ? ((await ch.json()) as { wallet: string; at: number; kind: string; text: string; token?: string | null }[]) : []
        // only people still in the clique count
        const here = new Set(state.members.map((u) => u.wallet))
        const moments = await enrich(env, ((await f.json()) as Moment[]).filter((m) => here.has(m.wallet)), me, new Map())
        const scoreOf = (m: (typeof moments)[number]) => (m.kind === 'gain' ? (m.value ?? m.sincePct) : m.kind === 'buy' ? m.sincePct : null)
        const week = Date.now() - 7 * 86400_000
        const rows = state.members.map((u) => {
          const mine = moments.filter((m) => m.wallet === u.wallet && m.at >= week && scoreOf(m) !== null)
          return mine.length ? { name: u.wallet === me ? 'You' : u.name, avg: mine.reduce((a, m) => a + (scoreOf(m) ?? 0), 0) / mine.length } : null
        }).filter((r): r is { name: string; avg: number } => !!r).sort((a, b) => b.avg - a.avg)
        const slim = async (addr: string) => { try { const k = await card(env, addr); return { address: k.address, symbol: k.symbol, image: k.image, priceUsd: k.priceUsd, h24: k.change.h24, chart: k.chart } } catch { return null } }
        // the friend card follows your feed settings (hidden people, sells off)
        const friend = moments.find((m) => m.wallet !== me && wants(p, m)) ?? null
        const latest = new Map<string, (typeof moments)[number]>()
        for (const m of [...moments].sort((a, b) => a.at - b.at)) latest.set(`${m.wallet}:${m.token.address}`, m)
        const held = new Map<string, number>()
        for (const m of latest.values()) if (m.kind !== 'sell') held.set(m.token.address, (held.get(m.token.address) ?? 0) + 1)
        const top = [...held.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
        const ping = [...chat].reverse().find((m) => m.kind === 'ping') ?? null
        const [friendCard, holdCards, pingCard] = await Promise.all([friend ? slim(friend.token.address) : null, Promise.all(top.map(([a]) => slim(a))), ping?.token ? slim(ping.token) : null])
        const name = (w: string) => state.members.find((u) => u.wallet === w)?.name ?? 'A friend'
        return json({
          clique: state.name,
          members: state.members.map((u) => ({ wallet: u.wallet, name: u.name })),
          me,
          week: rows.length ? { avg: rows.reduce((a, r) => a + r.avg, 0) / rows.length, leader: rows[0].name } : null,
          friend: friend && friendCard ? { wallet: friend.wallet, name: name(friend.wallet), kind: friend.kind, at: friend.at, sincePct: scoreOf(friend), card: friendCard } : null,
          holdings: top.map(([, n], i) => (holdCards[i] ? { ...holdCards[i], holders: n } : null)).filter(Boolean),
          ping: ping ? { wallet: ping.wallet, name: name(ping.wallet), text: ping.text, at: ping.at, card: pingCard } : null,
        })
      }

      // ---- what the home-screen widget shows: the newest moment from anyone else in your circles ----
      if (path === '/v1/widget') {
        const p = await profile(env, me)
        const all: (Moment & { circle: string; who?: { name: string; avatar: string } })[] = []
        await Promise.all(p.circles.map(async (c) => {
          const [f, s] = await Promise.all([circle(env, c, me, '/feed'), circle(env, c, me, '/state')])
          if (!f.ok || !s.ok) return
          const state = (await s.json()) as { name: string; members: { wallet: string; name: string; avatar: string }[] }
          for (const x of ((await f.json()) as Moment[]).slice(0, 5)) if (x.wallet !== me) all.push({ ...x, circle: state.name, who: state.members.find((mm) => mm.wallet === x.wallet) })
        }))
        all.sort((a, b) => b.at - a.at)
        const top = await enrich(env, all.slice(0, 3), me, new Map())
        return json(top.map((x, i) => ({ ...x, circle: all[i].circle, who: all[i].who })))
      }

      return fail(404, 'Not found')
    } catch (e) {
      return fail(500, (e as Error).message)
    }
  },
} satisfies ExportedHandler<Env>
