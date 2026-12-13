// The clique the app shows: loaded from our server (live) or built from the demo, in one shape the screens share.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState } from 'react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, demo, ME, type Card, type Circle, type Gif, type InboxTrade, type Member, type Message, type Moment } from './api'

export type M = Moment & { card: Card }
export interface Clique { circle: Circle; moments: M[]; chat: Message[]; cards: Record<string, Card> }
export interface BoardRow { wallet: string; pct: number; top: string }

const WEEK = 7 * 24 * 3600_000

/** how a moment is doing for the person who made it, in percent */
export function score(m: Moment): number | null {
  if (m.kind === 'gain') return m.value ?? m.sincePct ?? null
  if (m.kind === 'buy') return m.sincePct
  return null
}

/** this week's leaderboard: each friend's average move on what they shared, best first */
export function weekBoard(members: Member[], moments: Moment[]): BoardRow[] {
  const since = Date.now() - WEEK
  return members
    .map((u) => {
      const mine = moments.filter((m) => m.wallet === u.wallet && m.at >= since && score(m) !== null)
      if (!mine.length) return { wallet: u.wallet, pct: 0, top: '' }
      const best = mine.reduce((a, b) => ((score(b) ?? -1e9) > (score(a) ?? -1e9) ? b : a))
      return { wallet: u.wallet, pct: mine.reduce((s, m) => s + (score(m) ?? 0), 0) / mine.length, top: best.token.symbol }
    })
    // people who shared nothing this week go last, below friends who are down
    .sort((a, b) => (a.top ? 0 : 1) - (b.top ? 0 : 1) || b.pct - a.pct)
}

/** coins friends still hold: their latest moment in that coin is not a sell */
export function holdings(members: Member[], moments: M[]): { card: Card; holders: number; who: string[] }[] {
  const latest = new Map<string, M>()
  for (const m of [...moments].sort((a, b) => a.at - b.at)) latest.set(`${m.wallet}:${m.token.address}`, m)
  const by = new Map<string, { card: Card; who: string[] }>()
  for (const m of latest.values()) {
    if (m.kind === 'sell' || !members.some((u) => u.wallet === m.wallet)) continue
    const e = by.get(m.token.address) ?? { card: m.card, who: [] }
    e.who.push(m.wallet)
    by.set(m.token.address, e)
  }
  return [...by.values()].map((e) => ({ ...e, holders: e.who.length })).sort((a, b) => b.holders - a.holders)
}

/** a coin we have no market data for yet still gets a card, so a moment never disappears */
const bare = (t: Moment['token']): Card => ({ ...t, change: { h1: null, h24: null }, chart: [], volume24hUsd: null, liquidityUsd: null, marketCapUsd: null })

// coin cards already fetched, and when: prices move, but not every 20 s poll needs a new copy of every coin
const cardAt = new Map<string, number>()
async function cardsFor(addresses: string[], have: Record<string, Card>) {
  const out: Record<string, Card> = {}
  const due = [...new Set(addresses)].filter((a) => !have[a] || Date.now() - (cardAt.get(a) ?? 0) > 120_000)
  const chunks: string[][] = []
  for (let i = 0; i < due.length; i += 30) chunks.push(due.slice(i, i + 30))
  const res = await Promise.allSettled(chunks.map((c) => api.coins(c)))
  for (const r of res) if (r.status === 'fulfilled') for (const k of r.value) { out[k.address] = k; cardAt.set(k.address, Date.now()) }
  return out
}

/** your own trade turned into a moment-shaped card for the "share this?" row */
export function inboxMoment(t: InboxTrade, cards: Record<string, Card>): M | null {
  if (!t.tokenInfo) return null
  return { id: t.id, wallet: ME, at: t.at, kind: t.side, token: t.tokenInfo, usd: t.usd, amount: t.amount, priceUsd: t.priceUsd, tx: t.tx, sincePct: t.sincePct, reactions: {}, tips: [], card: cards[t.token] ?? bare(t.tokenInfo) }
}

const PICK = 'clique.pick.v1' // which clique the app opens on

export function useClique(mode: 'demo' | 'live' | 'off') {
  const [data, setData] = useState<Clique | null>(null)
  const [circles, setCircles] = useState<Circle[]>([])
  const pick = useRef<string | null>(null)
  const [inbox, setInbox] = useState<M[]>([])
  const lastInbox = useRef(0) // when your own trades were last asked for
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null) // a failed action while the clique is on screen
  const [empty, setEmpty] = useState(false) // signed in, but not in any clique yet
  const byAddr = useRef<Record<string, Card>>({})
  const seq = useRef(0)

  // full: also re-reads your own trades from CoinGecko (slow); a friend's new moment only needs the clique
  const load = useCallback(async (full = true, fresh = false) => {
    const n = ++seq.current
    const stale = () => n !== seq.current // a newer load started, or the mode changed: drop this one
    setError(null)
    try {
      if (mode === 'demo') {
        const d = await demo()
        if (stale()) return
        setData(d); setCircles([d.circle]); setEmpty(false)
        const sol = d.moments.find((m) => m.token.symbol === 'SOL') ?? d.moments[0]
        setInbox(sol ? [{ ...sol, id: 'mine', wallet: ME, at: Date.now() - 3600_000, sincePct: 1.8, reactions: {}, tips: [] }] : [])
        return
      }
      if (mode !== 'live') return
      const list = await api.circles()
      if (stale()) return
      setCircles(list)
      if (!list.length) { setEmpty(true); setData(null); return }
      if (pick.current === null) pick.current = await AsyncStorage.getItem(PICK).catch(() => null)
      const circle = list.find((x) => x.id === pick.current) ?? list[0]
      const [feed, chat, trades] = await Promise.all([api.feed(circle.id), api.chat(circle.id), full ? api.inbox(fresh).catch(() => null) : Promise.resolve(null)])
      const fetched = await cardsFor([...feed.map((m) => m.token.address), ...chat.map((m) => m.token ?? '').filter(Boolean), ...(trades ?? []).map((t) => t.token)], byAddr.current)
      if (stale()) return
      byAddr.current = { ...byAddr.current, ...fetched }
      const cards = byAddr.current
      const moments = feed.map((m) => ({ ...m, card: cards[m.token.address] ?? bare(m.token) })).sort((a, b) => b.at - a.at)
      const symbols: Record<string, Card> = {}
      for (const k of Object.values(cards)) symbols[k.symbol] = k
      setData({ circle, moments, chat: chat.sort((a, b) => a.at - b.at), cards: { ...symbols, ...cards } })
      if (trades) setInbox(trades.map((t) => inboxMoment(t, cards)).filter((x): x is M => !!x))
      setEmpty(false)
    } catch (e) {
      if (!stale()) setError((e as Error).message)
    }
  }, [mode])

  useEffect(() => { setData(null); load() }, [load])
  useEffect(() => () => { seq.current++ }, [mode]) // leaving a mode cancels its loads

  // live chat, reactions and new moments arrive over one socket per clique
  const circleId = mode === 'live' ? data?.circle.id : undefined
  useEffect(() => {
    if (!circleId) return
    let ws: WebSocket | null = null, alive = true, first = true, retry = 1000, beat: ReturnType<typeof setInterval> | undefined
    const open = () => {
      ws = new WebSocket(api.socketUrl(circleId))
      ws.onopen = () => {
        // after a drop, pick up whatever was said while we were away
        if (!first) load(false)
        first = false
        retry = 1000; beat = setInterval(() => ws?.readyState === 1 && ws.send('ping'), 25_000) }
      ws.onmessage = (ev) => {
        if (ev.data === 'pong') return
        let msg: { type: string; message?: Message; momentId?: string; reactions?: Record<string, string[]> }
        try { msg = JSON.parse(String(ev.data)) } catch { return }
        if (msg.type === 'message' && msg.message) {
          const m = msg.message
          setData((d) => (d && !d.chat.some((x) => x.id === m.id) ? { ...d, chat: [...d.chat, m] } : d))
          if (m.kind === 'moment' || m.kind === 'tip' || (m.token && !byAddr.current[m.token])) load(false)
        }
        if (msg.type === 'reaction' && msg.momentId && msg.reactions) {
          const { momentId, reactions } = msg
          setData((d) => d && { ...d, moments: d.moments.map((x) => (x.id === momentId ? { ...x, reactions } : x)) })
        }
      }
      ws.onclose = (ev) => {
        if (beat) clearInterval(beat)
        // removed by the admin, or left from another phone: reload, which moves the app to another clique or the start screen
        if (ev?.code === 4003) { alive = false; load(); return }
        if (alive) { setTimeout(() => alive && open(), retry); retry = Math.min(retry * 2, 30_000) }
      }
    }
    open()
    // back from the background: the socket may have been asleep, so catch up
    // back in the app (say, after a swap in the wallet): refresh, including your own new trades to share
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return
      const fresh = Date.now() - lastInbox.current > 15_000
      if (fresh) lastInbox.current = Date.now()
      load(fresh)
    })
    // while the app is open, look for your new trades every 20 s (a swap made in the wallet app, say)
    const poll = setInterval(() => { if (mode === 'live' && AppState.currentState === 'active') { lastInbox.current = Date.now(); load(true) } }, 20_000)
    return () => { alive = false; sub.remove(); clearInterval(poll); if (beat) clearInterval(beat); ws?.close() }
  }, [circleId, load])

  // ---- actions: optimistic in the demo, through the server when live ----
  const react = useCallback(async (momentId: string, emoji: string) => {
    setData((d) => d && { ...d, moments: d.moments.map((m) => {
      if (m.id !== momentId) return m
      const list = m.reactions[emoji] ?? []
      return { ...m, reactions: { ...m.reactions, [emoji]: list.includes(ME) ? list.filter((w) => w !== ME) : [...list, ME] } }
    }) })
    if (mode === 'live' && data) await api.react(data.circle.id, momentId, emoji).catch((e) => setNotice((e as Error).message))
  }, [mode, data])

  /** returns an error to show next to the composer, or null when sent */
  const send = useCallback(async (text: string, gif?: Gif): Promise<string | null> => {
    if (mode !== 'live' || !data) {
      const ping = /^\/ping\b/i.test(text)
      setData((d) => d && { ...d, chat: [...d.chat, { id: String(Date.now()), wallet: ME, at: Date.now(), kind: ping ? 'ping' : 'text', text: text.replace(/^\/ping\s*/i, ''), token: null, ...(gif ? { gif } : {}) }] })
      return null
    }
    try {
      const m = await api.say(data.circle.id, text, gif)
      setData((d) => (d && !d.chat.some((x) => x.id === m.id) ? { ...d, chat: [...d.chat, m] } : d))
      return null
    } catch (e) {
      return (e as Error).message
    }
  }, [mode, data])

  const share = useCallback(async (id: string) => {
    if (mode !== 'live') { setInbox((l) => l.filter((x) => x.id !== id)); return }
    setInbox((l) => l.filter((x) => x.id !== id))
    await api.share(id, '', data ? [data.circle.id] : undefined).catch((e) => setNotice(`Could not share it. ${(e as Error).message}`))
    await load()
  }, [mode, load, data])

  /** put a moment into the chat on purpose (trades no longer land there by themselves) */
  const post = useCallback(async (momentId: string): Promise<string | null> => {
    if (mode !== 'live' || !data) {
      setData((d) => d && { ...d, chat: [...d.chat, { id: String(Date.now()), wallet: ME, at: Date.now(), kind: 'moment', text: '', token: d.moments.find((x) => x.id === momentId)?.token.address ?? null, momentId, posted: true }] })
      return null
    }
    try {
      const m = await api.postMoment(data.circle.id, momentId)
      setData((d) => (d && !d.chat.some((x) => x.id === m.id) ? { ...d, chat: [...d.chat, m] } : d))
      return null
    } catch (e) { return (e as Error).message }
  }, [mode, data])

  const skip = useCallback(async (id: string) => {
    setInbox((l) => l.filter((x) => x.id !== id))
    if (mode === 'live') await api.dismiss(id).catch(() => {})
  }, [mode])

  /** a tip just went through: show it at once (live, the server's broadcast follows) */
  const noteTip = useCallback((momentId: string, usd: number, tx: string) => {
    setData((d) => d && { ...d, moments: d.moments.map((x) => (x.id === momentId && !x.tips.some((t) => t.tx === tx) ? { ...x, tips: [...x.tips, { from: ME, usd, tx, at: Date.now() }] } : x)) })
  }, [])

  /** open another clique; the choice is remembered for next launch */
  const choose = useCallback(async (id: string) => {
    pick.current = id
    await AsyncStorage.setItem(PICK, id).catch(() => {})
    setData(null)
    await load(false)
  }, [load])

  /** stop (or restart) a friend's loud pings reaching you; their messages still arrive as normal */
  /** someone is gone from the clique: their moments and face leave the screen (the demo has no server to ask) */
  const drop = useCallback((wallet: string) => {
    setData((d) => d && { ...d, circle: { ...d.circle, members: d.circle.members.filter((m) => m.wallet !== wallet) }, moments: d.moments.filter((m) => m.wallet !== wallet) })
  }, [])

  const mute = useCallback(async (wallet: string, on: boolean) => {
    const set = (l: string[]) => setData((d) => d && { ...d, circle: { ...d.circle, mutes: l } })
    const before = data?.circle.mutes ?? []
    set(on ? [...new Set([...before, wallet])] : before.filter((w) => w !== wallet))
    if (mode !== 'live' || !data) return
    try { set((await api.mute(data.circle.id, wallet, on)).mutes) } catch { set(before) }
  }, [mode, data])

  return { data, circles, inbox, error, empty, reload: load, react, send, share, skip, post, notice, clearNotice: () => setNotice(null), noteTip, choose, mute, drop }
}
