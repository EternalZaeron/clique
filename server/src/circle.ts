// One Durable Object per circle: members, moments, reactions, tips, chat and pings, plus live chat sockets.
import { DurableObject } from 'cloudflare:workers'
import { card, resolveMention } from './coins'
import { day, json, fail, randomId, type Env } from './lib'
import { push } from './push'
import { kv } from './store'

/** a viewer's feed settings: the smallest trade, sells on or off, people whose trades are hidden */
export interface FeedPrefs { feedMin?: number; feedSells?: boolean; feedHide?: string[] }
// the smallest-trade filter only applies to friends who show their amounts: otherwise it would leak how big their trades are
export const wants = (p: FeedPrefs | null | undefined, m: { wallet: string; kind: string; usd: number | null }, open = false) =>
  !p || (!(p.feedHide ?? []).includes(m.wallet) && !(p.feedSells === false && m.kind === 'sell') && !(open && p.feedMin && m.usd !== null && m.usd < p.feedMin))

export interface Member { wallet: string; name: string; avatar: string; photo?: number; seeker?: boolean; skr?: string | null; joinedAt: number }
export interface Moment {
  id: string; wallet: string; at: number
  kind: 'buy' | 'sell' | 'gain' | 'hold'
  token: string; usd: number | null; amount: number | null; priceUsd: number | null; tx: string | null
  /** for "gain": percent up; for "hold": days held */
  value?: number
  /** for "sell": percent made or lost against the average buy price */
  result?: number
  reactions: Record<string, string[]>
  tips: { from: string; usd: number; tx: string; at: number }[]
}
export interface Gif { url: string; w: number; h: number }
export interface Message { id: string; wallet: string; at: number; kind: 'text' | 'ping' | 'moment' | 'tip' | 'join'; text: string; token?: string | null; momentId?: string; gif?: Gif; posted?: boolean }
interface Meta { id: string; name: string; invite: string; createdBy: string; createdAt: number }

const MAX_MOMENTS = 400, MAX_CHAT = 600, PINGS_PER_DAY = 3
export const EMOJI = ['❤️', '🔥', '😂', '🚀', '💀', '👀']

/** two members can't go by the same name: the newcomer gets the start of their wallet added, so nobody can pose as a friend */
function uniqueName(name: string, wallet: string, members: Member[]) {
  const n = String(name || '').trim().slice(0, 24) || `${wallet.slice(0, 4)}…${wallet.slice(-4)}`
  return members.some((m) => m.wallet !== wallet && m.name.toLowerCase() === n.toLowerCase()) ? `${n.slice(0, 18)} ${wallet.slice(0, 4)}` : n
}

export class Circle extends DurableObject<Env> {
  private async get<T>(k: string, d: T): Promise<T> { return ((await this.ctx.storage.get<T>(k)) ?? d) }
  private sent = new Map<string, number[]>() // recent message times per sender, for the flood limit

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const me = req.headers.get('x-wallet') ?? ''
    const body = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as Record<string, any>) : {}
    const meta = await this.get<Meta | null>('meta', null)
    const members = await this.get<Member[]>('members', [])
    const isMember = members.some((m) => m.wallet === me)

    // the Worker's timer, not a person: '~cron' can't be a signed-in wallet, so no one reaches these from outside
    if (me === '~cron' && meta) {
      if (url.pathname === '/held') {
        // coins someone here still holds, going by what they shared: their newest moment for it isn't a sell
        const moments = await this.get<Moment[]>('moments', [])
        const latest = new Map<string, Moment>()
        for (const m of [...moments].sort((a, b) => a.at - b.at)) latest.set(`${m.wallet}:${m.token}`, m)
        const held: Record<string, string[]> = {}
        for (const m of latest.values()) if (m.kind !== 'sell' && members.some((x) => x.wallet === m.wallet)) (held[m.token] ??= []).push(m.wallet)
        return json({ name: meta.name, members: members.map((m) => ({ wallet: m.wallet, name: m.name })), held })
      }
      if (url.pathname === '/move' && req.method === 'POST') {
        // a coin the clique holds moved hard today: one line in the chat, a push to everyone
        const holders = (body.holders as string[]).map((w) => members.find((m) => m.wallet === w)?.name).filter(Boolean) as string[]
        const list = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`)
        const move = `$${body.symbol} is ${body.pct >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(body.pct))}% today`
        await this.say({ wallet: '', kind: 'join', text: `${move}. ${list(holders)} ${holders.length === 1 ? 'holds' : 'hold'} it`, token: body.token })
        await Promise.all(members.map((m) => {
          const others = holders.filter((n) => n !== m.name)
          const who = body.holders.includes(m.wallet) ? (others.length ? `You and ${list(others)} hold it` : 'You hold it') : `${list(holders)} ${holders.length === 1 ? 'holds' : 'hold'} it`
          return push(this.env, [m.wallet], { title: meta.name, body: `${move}. ${who}`, channel: 'moments', data: { circle: meta.id } }).catch(() => {})
        }))
        return json({ ok: true })
      }
    }

    if (url.pathname === '/init') {
      if (meta) return fail(409, 'Circle exists')
      const m: Meta = { id: body.id, name: String(body.name).slice(0, 40), invite: body.invite, createdBy: me, createdAt: Date.now() }
      await this.ctx.storage.put('meta', m)
      await this.ctx.storage.put('members', [{ ...body.profile, wallet: me, joinedAt: Date.now() }])
      return json(m)
    }
    if (!meta) return fail(404, 'No such clique')

    if (url.pathname === '/join') {
      if (!isMember) {
        if ((await this.get<string[]>('removed', [])).includes(me)) return fail(403, 'The admin removed you from this clique')
        if (members.length >= 25) return fail(400, 'This clique is full (25 people)')
        members.push({ ...body.profile, name: uniqueName(body.profile?.name, me, members), wallet: me, joinedAt: Date.now() })
        await this.ctx.storage.put('members', members)
        // a clique everyone left has no admin; whoever comes in first takes it
        if (!members.some((m) => m.wallet === meta.createdBy)) await this.ctx.storage.put('meta', { ...meta, createdBy: me })
        await this.say({ wallet: me, kind: 'join', text: `${members[members.length - 1].name} joined` })
      }
      return json(meta)
    }
    if (!isMember) return fail(403, 'You are not in this clique')

    switch (url.pathname) {
      case '/state':
        return json({ ...meta, members, mutes: await this.get<string[]>(`mutes:${me}`, []), former: await this.get<Record<string, string>>('former', {}) })
      case '/leave': {
        const rest = members.filter((m) => m.wallet !== me)
        await this.ctx.storage.put('members', rest)
        // the admin leaving hands the clique to whoever has been in it longest
        if (meta.createdBy === me && rest.length) {
          const next = [...rest].sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0))[0]
          await this.ctx.storage.put('meta', { ...meta, createdBy: next.wallet })
        }
        const left = members.find((m) => m.wallet === me)
        // old messages keep the name of whoever wrote them
        if (left) await this.ctx.storage.put('former', { ...(await this.get<Record<string, string>>('former', {})), [left.wallet]: left.name })
        if (left && rest.length) await this.say({ wallet: me, kind: 'join', text: `${left.name} left` })
        // whoever leaves stops hearing the clique right away
        for (const ws of this.ctx.getWebSockets(me)) { try { ws.close(4003, 'left') } catch { /* closed */ } }
        return json({ ok: true })
      }
      case '/kick': {
        // only the admin removes people, and never themselves (leaving is for that)
        if (meta.createdBy !== me) return fail(403, 'Only the clique admin can remove people')
        const who = members.find((m) => m.wallet === body.wallet)
        if (!who || who.wallet === me) return fail(400, 'Not in this clique')
        await this.ctx.storage.put('members', members.filter((m) => m.wallet !== who.wallet))
        await this.ctx.storage.put('former', { ...(await this.get<Record<string, string>>('former', {})), [who.wallet]: who.name })
        await this.ctx.storage.put('removed', [...new Set([...(await this.get<string[]>('removed', [])), who.wallet])])
        for (const ws of this.ctx.getWebSockets(who.wallet)) { try { ws.close(4003, 'removed') } catch { /* closed */ } }
        await this.say({ wallet: me, kind: 'join', text: `${who.name} was removed from the clique` })
        return json({ ok: true })
      }
      case '/profile': {
        await this.ctx.storage.put('members', members.map((m) => (m.wallet === me ? { ...m, name: body.name ? uniqueName(body.name, me, members) : m.name, avatar: body.avatar ?? m.avatar, photo: typeof body.photo === 'number' ? body.photo : m.photo, seeker: typeof body.seeker === 'boolean' ? body.seeker : m.seeker, skr: body.skr !== undefined ? (typeof body.skr === 'string' ? body.skr.slice(0, 64) : null) : m.skr } : m)))
        return json({ ok: true })
      }
      case '/post': {
        // put a moment into the chat, with an optional line from whoever posts it
        const m = (await this.get<Moment[]>('moments', [])).find((x) => x.id === body.momentId)
        if (!m) return fail(404, 'No such moment')
        const now = Date.now(), recent = (this.sent.get(me) ?? []).filter((t) => now - t < 60_000)
        if (recent.length >= 20) return fail(429, 'Slow down a little')
        if ((await this.get<Message[]>('chat', [])).some((x) => x.kind === 'moment' && x.posted && x.wallet === me && x.momentId === m.id)) return fail(409, 'You already posted this one')
        this.sent.set(me, [...recent, now])
        const msg = await this.say({ wallet: me, kind: 'moment', text: String(body.caption ?? '').slice(0, 140), token: m.token, momentId: m.id, posted: true })
        return json(msg)
      }
      case '/feed':
        return json(await this.get<Moment[]>('moments', []))
      case '/moment': {
        const moments = await this.get<Moment[]>('moments', [])
        const m = body.moment as Moment
        if (moments.some((x) => x.id === m.id)) return json(m)
        const full: Moment = { ...m, wallet: me, reactions: {}, tips: [] }
        moments.unshift(full)
        await this.ctx.storage.put('moments', moments.slice(0, MAX_MOMENTS))
        // trades go to the feed only; posting one into the chat is a separate, deliberate step (/post)
        const who = members.find((x) => x.wallet === me)?.name ?? 'A friend'
        // nobody is buzzed about a trade their feed settings would hide
        const others = members.filter((x) => x.wallet !== me).map((x) => x.wallet)
        const prefs = await Promise.all(others.map((w) => kv(this.env).get<FeedPrefs>(`user:${w}`, 'json').catch(() => null)))
        await push(this.env, others.filter((_, i) => wants(prefs[i], { wallet: me, kind: m.kind, usd: m.usd }, !!body.open)), { title: meta.name, body: `${who} shared a moment: ${body.summary ?? ''}`.trim(), channel: 'moments', data: { circle: meta.id, moment: m.id } })
        return json(full)
      }
      case '/react': {
        const moments = await this.get<Moment[]>('moments', [])
        const m = moments.find((x) => x.id === body.momentId)
        if (!m || !EMOJI.includes(body.emoji)) return fail(400, 'Bad reaction')
        const list = (m.reactions[body.emoji] ??= [])
        const had = list.includes(me)
        m.reactions[body.emoji] = had ? list.filter((w) => w !== me) : [...list, me]
        await this.ctx.storage.put('moments', moments)
        // one notification per friend per moment, however often they toggle a reaction
        if (!had && m.wallet !== me && !(await this.ctx.storage.get(`reactpush:${m.id}:${me}`))) {
          await this.ctx.storage.put(`reactpush:${m.id}:${me}`, 1)
          const who = members.find((x) => x.wallet === me)?.name ?? 'A friend'
          await push(this.env, [m.wallet], { title: meta.name, body: `${who} reacted ${body.emoji} to your moment`, channel: 'moments', data: { circle: meta.id, moment: m.id } })
        }
        this.broadcast({ type: 'reaction', momentId: m.id, reactions: m.reactions })
        return json(m)
      }
      case '/tip': {
        const moments = await this.get<Moment[]>('moments', [])
        const m = moments.find((x) => x.id === body.momentId)
        if (!m) return fail(404, 'No such moment')
        // only the Worker reaches here, after it found the USDC transfer on chain (index.ts)
        const usd = Number(body.usd), tx = String(body.tx ?? '')
        if (!Number.isFinite(usd) || usd <= 0 || usd > 100) return fail(400, 'A tip is between $0.01 and $100')
        if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(tx)) return fail(400, 'That is not a Solana transaction')
        if (m.wallet === me) return fail(400, 'You cannot tip yourself')
        if (m.tips.some((t) => t.tx === tx)) return json(m)
        m.tips.push({ from: me, usd: Math.round(usd * 100) / 100, tx, at: Date.now() })
        await this.ctx.storage.put('moments', moments)
        const who = members.find((x) => x.wallet === me)?.name ?? 'A friend'
        const to = members.find((x) => x.wallet === m.wallet)?.name ?? 'a friend'
        await this.say({ wallet: me, kind: 'tip', text: `${who} tipped ${to} $${Number(body.usd)}`, momentId: m.id, token: m.token })
        await push(this.env, [m.wallet], { title: meta.name, body: `${who} tipped you $${Number(body.usd)}`, channel: 'moments', data: { circle: meta.id, moment: m.id } })
        return json(m)
      }
      case '/chat': {
        if (req.method === 'GET') {
          const after = Number(url.searchParams.get('after') ?? 0)
          return json((await this.get<Message[]>('chat', [])).filter((m) => m.at > after))
        }
        // a GIF must come from GIPHY's own media servers, never an arbitrary link
        const g = body.gif
        const gif: Gif | undefined = g && typeof g.url === 'string' && /^https:\/\/media[0-9]?\.giphy\.com\//.test(g.url) ? { url: g.url.slice(0, 300), w: Math.min(1000, Math.max(1, Number(g.w) || 200)), h: Math.min(1000, Math.max(1, Number(g.h) || 200)) } : undefined
        return this.post(meta, members, me, String(body.text ?? '').trim().slice(0, 500), gif)
      }
      case '/mute': {
        if (!members.some((m) => m.wallet === body.wallet)) return fail(400, 'Not in this clique')
        const mutes = new Set(await this.get<string[]>(`mutes:${me}`, []))
        if (body.on) mutes.add(body.wallet); else mutes.delete(body.wallet)
        await this.ctx.storage.put(`mutes:${me}`, [...mutes])
        return json({ mutes: [...mutes] })
      }
      case '/ws': {
        if (req.headers.get('upgrade') !== 'websocket') return fail(426, 'Expected websocket')
        const pair = new WebSocketPair()
        this.ctx.acceptWebSocket(pair[1], [me])
        return new Response(null, { status: 101, webSocket: pair[0] })
      }
    }
    return fail(404, 'Not found')
  }

  /** a chat line; "/ping ..." becomes a loud alert to everyone who hasn't muted the sender */
  private async post(meta: Meta, members: Member[], me: string, text: string, gif?: Gif) {
    if (!text && !gif) return fail(400, 'Empty message')
    const now = Date.now(), recent = (this.sent.get(me) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= 20) return fail(429, 'You are sending a lot. Wait a few seconds')
    this.sent.set(me, [...recent, now])
    const ping = /^\/ping\b/i.test(text)
    const clean = ping ? text.replace(/^\/ping\s*/i, '') : text
    if (ping && !clean && !gif) return fail(400, 'Write what is happening after /ping')
    let token: string | null = null
    if (clean) try { token = await resolveMention(this.env, clean) } catch { /* a bad lookup never blocks the message */ }
    if (token) { try { await card(this.env, token) } catch { token = null } }
    if (ping) {
      const k = `pings:${me}:${day()}`
      const used = await this.get<number>(k, 0)
      if (used >= PINGS_PER_DAY) return fail(429, `You can send ${PINGS_PER_DAY} pings a day. Plain messages still work.`)
      await this.ctx.storage.put(k, used + 1)
    }
    const msg = await this.say({ wallet: me, kind: ping ? 'ping' : 'text', text: clean, token, ...(gif ? { gif } : {}) })
    const who = members.find((x) => x.wallet === me)?.name ?? 'A friend'
    const others = members.filter((x) => x.wallet !== me).map((x) => x.wallet)
    if (ping) {
      const listening: string[] = []
      for (const w of others) if (!(await this.get<string[]>(`mutes:${w}`, [])).includes(me)) listening.push(w)
      await push(this.env, listening, { title: `${who} pinged ${meta.name}`, body: clean || 'sent a GIF', channel: 'pings', data: { circle: meta.id, message: msg.id } })
    } else {
      await push(this.env, others, { title: meta.name, body: `${who}: ${clean || 'sent a GIF'}`, channel: 'chat', data: { circle: meta.id } })
    }
    return json(msg)
  }

  private async say(m: Omit<Message, 'id' | 'at'>): Promise<Message> {
    const chat = await this.get<Message[]>('chat', [])
    const msg: Message = { ...m, id: randomId(12), at: Date.now() }
    chat.push(msg)
    await this.ctx.storage.put('chat', chat.slice(-MAX_CHAT))
    this.broadcast({ type: 'message', message: msg })
    return msg
  }

  private broadcast(data: unknown) {
    const s = JSON.stringify(data)
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(s) } catch { /* closed */ } }
  }
  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) { if (msg === 'ping') ws.send('pong') }
  async webSocketClose(ws: WebSocket) { try { ws.close() } catch { /* already closed */ } }
}
