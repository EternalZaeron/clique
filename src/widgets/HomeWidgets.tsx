// The real Android home-screen widgets. They are drawn by the launcher, not by React Native,
// so only the library's primitives work here: flex boxes, text, images and SVG strings.
import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget'
import { FRIEND_COLORS, shapePath, type Shape } from '../components/Friend'
import { ago, pct, price } from '../lib/format'
import type { Mood } from '../components/Mascot'

export interface WCoin { address: string; symbol: string; image: string | null; priceUsd: number; h24: number | null; chart: number[] }
export interface WData {
  empty?: boolean
  signedOut?: boolean
  offline?: boolean
  clique?: string
  me?: string
  members?: { wallet: string; name: string }[]
  week?: { avg: number; leader: string } | null
  friend?: { wallet: string; name: string; kind: string; at: number; sincePct: number | null; card: WCoin } | null
  holdings?: (WCoin & { holders: number })[]
  ping?: { wallet: string; name: string; text: string; at: number; card: WCoin | null } | null
}

const C = { card: '#17141E', line: '#26222E', ink: '#F6F3FA', muted: '#9C95AB', good: '#2FE0A0', bad: '#FF5C72', violet: '#6A58E1', ping: '#FF5B3A', dark: '#0E0C13', onColor: '#140F1C' } as const
const F = { black: 'Figtree_900Black', heavy: 'Figtree_800ExtraBold', bold: 'Figtree_700Bold', num: 'GeistMono_700Bold' }
/** CoinGecko attribution, required wherever its prices show */
const Attribution = ({ w, h, color = C.muted }: { w: number; h: number; color?: `#${string}` }) => (
  <FlexWidget style={{ width: w, height: h, alignItems: 'flex-end', justifyContent: 'flex-end', paddingRight: 12, paddingBottom: 6 }}>
    <TextWidget text="Data by CoinGecko" style={{ fontFamily: F.bold, fontSize: 9, color }} />
  </FlexWidget>
)
const tone = (v: number | null) => (v === null ? C.muted : v >= 0 ? C.good : C.bad)
type Hex = `#${string}`

const MASCOT = {
  calm: require('../../assets/mascot/mascot-calm.png'),
  happy: require('../../assets/mascot/mascot-happy.png'),
  worried: require('../../assets/mascot/mascot-worried.png'),
  ping: require('../../assets/mascot/mascot-ping.png'),
  sleep: require('../../assets/mascot/mascot-sleep.png'),
}
const moodOf = (p: number): Mood => (p >= 15 ? 'great' : p >= 3 ? 'good' : p > -3 ? 'meh' : 'rough')
const MOOD_POSE = { great: 'happy', good: 'calm', meh: 'sleep', rough: 'worried' } as const

/** same colour and shape a friend has inside the app */
function look(wallet: string, d: WData): { color: Hex; shape: Shape } {
  if (wallet === d.me) return { color: '#9B85FF', shape: 'circle' }
  const others = (d.members ?? []).filter((m) => m.wallet !== d.me)
  const found = others.findIndex((m) => m.wallet === wallet)
  if (found < 0) return { color: '#8A8496', shape: 'circle' } // someone who has left
  const i = found
  const shapes: Shape[] = ['cookie', 'flower', 'clover', 'gem', 'sun']
  return { color: FRIEND_COLORS[i % FRIEND_COLORS.length] as Hex, shape: shapes[i % shapes.length] }
}

function Friend({ wallet, name, d, size }: { wallet: string; name: string; d: WData; size: number }) {
  const l = look(wallet, d)
  return (
    <OverlapWidget style={{ width: size, height: size }}>
      <SvgWidget svg={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><path d="${shapePath(l.shape, size)}" fill="${l.color}"/></svg>`} style={{ width: size, height: size }} />
      <FlexWidget style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget text={(name[0] ?? '?').toUpperCase()} style={{ fontFamily: F.black, fontSize: size * 0.42, color: C.onColor }} />
      </FlexWidget>
    </OverlapWidget>
  )
}

/** a price line with a soft fill under it */
function chartSvg(points: number[], w: number, h: number, color: string) {
  const p = points.slice(-30)
  if (p.length < 2) return null
  const lo = Math.min(...p), hi = Math.max(...p), span = hi - lo || 1
  const xy = p.map((v, i) => [(i / (p.length - 1)) * w, 3 + (1 - (v - lo) / span) * (h - 6)])
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path d="${line}L${w} ${h}L0 ${h}Z" fill="${color}" fill-opacity="0.18"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}

function Logo({ coin, size }: { coin: WCoin; size: number }) {
  return coin.image
    ? <ImageWidget image={coin.image as `https:${string}`} imageWidth={size} imageHeight={size} radius={size / 2} />
    : (
      <FlexWidget style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#2E2750', alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget text={coin.symbol.slice(0, 1)} style={{ fontFamily: F.black, fontSize: size * 0.45, color: C.ink }} />
      </FlexWidget>
    )
}

/** what to show before there is anything to show */
function Note({ w, h, title, note, pose = 'calm', bg = C.violet }: { w: number; h: number; title: string; note: string; pose?: keyof typeof MASCOT; bg?: Hex }) {
  const m = Math.min(h * 0.62, w * 0.5)
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 28, backgroundColor: bg, padding: 14, flexDirection: 'row', alignItems: 'center' }}>
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget text={title} maxLines={h < 120 ? 1 : 2} style={{ fontFamily: F.black, fontSize: 17, color: '#FFFFFF' }} />
        <TextWidget text={note} maxLines={h < 120 ? 1 : 3} truncate="END" style={{ fontFamily: F.bold, fontSize: 12, color: '#FFFFFFCC', marginTop: 4 }} />
      </FlexWidget>
      {w > 200 && h >= 60 ? <ImageWidget image={MASCOT[pose]} imageWidth={m} imageHeight={m} /> : null}
    </FlexWidget>
  )
}

function gate(d: WData, w: number, h: number) {
  if (d.signedOut) return <Note w={w} h={h} title="Clique" note="Open the app and connect your wallet" />
  if (d.offline) return <Note w={w} h={h} title="Clique" note="Can't reach Clique right now. It refreshes on its own" />
  if (d.empty) return <Note w={w} h={h} title="No clique yet" note="Start one or join a friend's in the app" />
  return null
}

// long tickers would run into the next coin in the narrow widgets
const tick6 = (s: string) => (s.length > 6 ? s.slice(0, 5) + '…' : s)

// ---- 1. a friend's latest trade ----
export function FriendTradeWidget({ d, w, h }: { d: WData; w: number; h: number }) {
  const g = gate(d, w, h); if (g) return g
  const f = d.friend
  if (!f) return <Note w={w} h={h} title="Quiet in here" note="Your friends' trades land here" pose="sleep" bg={C.card} />
  const chart = chartSvg(f.card.chart, w, Math.round(h * 0.3), tone(f.sincePct))
  const logo = Math.round(Math.min(w, h) * 0.3)
  return (
    <OverlapWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 28, backgroundColor: C.card }}>
      {chart ? <FlexWidget style={{ width: w, height: h, justifyContent: 'flex-end' }}><SvgWidget svg={chart} style={{ width: w, height: Math.round(h * 0.3) }} /></FlexWidget> : null}
      <FlexWidget style={{ width: w, height: h, padding: h < 140 ? 12 : 14 }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between' }}>
          <Friend wallet={f.wallet} name={f.name} d={d} size={h < 140 ? 26 : 30} />
          <Logo coin={f.card} size={logo} />
        </FlexWidget>
        <TextWidget text={`${f.name} ${f.kind === 'sell' ? 'sold' : f.kind === 'gain' ? 'is up on' : 'bought'} ${ago(f.at)} ago`} maxLines={1} truncate="END" style={{ fontFamily: F.bold, fontSize: 12, color: '#F6F3FACC', marginTop: 6 }} />
        {h < 140 ? (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TextWidget text={`$${tick6(f.card.symbol)}`} maxLines={1} truncate="END" style={{ width: Math.max(40, w - 24 - 64), fontFamily: F.black, fontSize: 16, color: C.ink }} />
            {f.sincePct !== null ? <TextWidget text={` ${pct(f.sincePct)}`} maxLines={1} style={{ fontFamily: F.num, fontSize: 14, color: tone(f.sincePct) }} /> : null}
          </FlexWidget>
        ) : (
          <FlexWidget>
            <TextWidget text={`$${f.card.symbol}`} maxLines={1} truncate="END" style={{ fontFamily: F.black, fontSize: 20, color: C.ink }} />
            {f.sincePct !== null ? <TextWidget text={pct(f.sincePct)} style={{ fontFamily: F.num, fontSize: 18, color: tone(f.sincePct) }} /> : null}
          </FlexWidget>
        )}
      </FlexWidget>
      <Attribution w={w} h={h} />
    </OverlapWidget>
  )
}

// ---- 2. how the clique's week is going, told by the mascots ----
export function MoodWidget({ d, w, h }: { d: WData; w: number; h: number }) {
  const g = gate(d, w, h); if (g) return g
  const wk = d.week
  if (!wk) return <Note w={w} h={h} title="Quiet week" note="Nobody shared a trade yet" pose="sleep" />
  const mood = moodOf(wk.avg)
  const line = { great: wk.leader === 'You' ? 'You are carrying the squad' : `${wk.leader} is carrying the squad`, good: 'Steady week, keep going', meh: 'Quiet week, all napping', rough: 'Rough one. Hold tight' }[mood]
  const m = Math.round(Math.min(w, h) * 0.62)
  if (h < 120) {
    // one row tall: the number, whose week it is, and a mascot
    const s = Math.round(h * 0.86)
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 24, backgroundColor: mood === 'rough' ? '#2A2238' : C.violet, paddingLeft: 14, flexDirection: 'row', alignItems: 'center' }}>
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget text={pct(wk.avg)} style={{ fontFamily: F.num, fontSize: 20, color: mood === 'rough' ? tone(wk.avg) : '#FFFFFF' }} />
          <TextWidget text={`${d.clique} this week`} maxLines={1} truncate="END" style={{ fontFamily: F.bold, fontSize: 11, color: '#FFFFFFBF' }} />
        </FlexWidget>
        {w > 150 ? <ImageWidget image={MASCOT[MOOD_POSE[mood]]} imageWidth={s} imageHeight={s} /> : null}
      </FlexWidget>
    )
  }
  return (
    <OverlapWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 28, backgroundColor: mood === 'rough' ? '#2A2238' : C.violet }}>
      <FlexWidget style={{ width: w, height: h, alignItems: 'flex-end', justifyContent: 'flex-end' }}>
        <ImageWidget image={MASCOT[MOOD_POSE[mood]]} imageWidth={m} imageHeight={m} />
      </FlexWidget>
      <FlexWidget style={{ width: w, height: h, padding: 14 }}>
        <FlexWidget style={{ backgroundColor: '#0E0C13D1', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 }}>
          <TextWidget text={pct(wk.avg)} style={{ fontFamily: F.num, fontSize: 17, color: tone(wk.avg) }} />
        </FlexWidget>
        <TextWidget text={line} maxLines={2} style={{ fontFamily: F.heavy, fontSize: 14, color: '#FFFFFF', marginTop: 7 }} />
        <FlexWidget style={{ flex: 1 }} />
        <TextWidget text={`${d.clique} this week`} maxLines={2} style={{ fontFamily: F.bold, fontSize: 11, color: '#FFFFFFBF', width: Math.round(w * 0.45) }} />
      </FlexWidget>
    </OverlapWidget>
  )
}

// ---- 3. what the clique holds right now ----
export function HoldingsWidget({ d, w, h }: { d: WData; w: number; h: number }) {
  const g = gate(d, w, h); if (g) return g
  const rows = (d.holdings ?? []).slice(0, h > 150 ? 3 : 2)
  if (!rows.length) return <Note w={w} h={h} title={`What ${d.clique} holds`} note="Coins friends share show up here" pose="calm" bg={C.card} />
  if (h < 120) {
    // one row tall: up to three coins across
    const across = (d.holdings ?? []).slice(0, w > 280 ? 3 : 2)
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 24, backgroundColor: C.card, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}>
        {across.map((k) => (
          <FlexWidget key={k.address} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
            <Logo coin={k} size={26} />
            <FlexWidget style={{ marginLeft: 6 }}>
              <TextWidget text={`$${tick6(k.symbol)}`} maxLines={1} style={{ fontFamily: F.heavy, fontSize: 13, color: C.ink }} />
              {k.h24 !== null ? <TextWidget text={pct(k.h24)} style={{ fontFamily: F.num, fontSize: 11, color: tone(k.h24) }} /> : null}
            </FlexWidget>
          </FlexWidget>
        ))}
        <TextWidget text={'Data by\nCoinGecko'} maxLines={2} style={{ fontFamily: F.bold, fontSize: 8, color: C.muted, textAlign: 'right' }} />
      </FlexWidget>
    )
  }
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 28, backgroundColor: C.card, padding: 14 }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <TextWidget text={`What ${d.clique} holds`} maxLines={1} truncate="END" style={{ width: Math.max(60, w - 28 - 92), fontFamily: F.heavy, fontSize: 15, color: C.ink }} />
        <TextWidget text="Data by CoinGecko" style={{ width: 92, textAlign: 'right', fontFamily: F.bold, fontSize: 9, color: C.muted }} />
      </FlexWidget>
      {rows.map((k) => (
        <FlexWidget key={k.address} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
          <Logo coin={k} size={28} />
          <FlexWidget style={{ flex: 1, marginLeft: 10 }}>
            <TextWidget text={`$${k.symbol}`} maxLines={1} style={{ fontFamily: F.heavy, fontSize: 14, color: C.ink }} />
            <TextWidget text={k.holders === 1 ? '1 friend' : `${k.holders} friends`} style={{ fontFamily: F.bold, fontSize: 11, color: C.muted }} />
          </FlexWidget>
          <FlexWidget style={{ alignItems: 'flex-end' }}>
            <TextWidget text={price(k.priceUsd)} style={{ fontFamily: F.num, fontSize: 13, color: C.ink }} />
            {k.h24 !== null ? <TextWidget text={pct(k.h24)} style={{ fontFamily: F.num, fontSize: 12, color: tone(k.h24) }} /> : null}
          </FlexWidget>
        </FlexWidget>
      ))}
    </FlexWidget>
  )
}

// ---- 4. the latest loud ping ----
export function PingWidget({ d, w, h }: { d: WData; w: number; h: number }) {
  const g = gate(d, w, h); if (g) return g
  const p = d.ping
  if (!p) return <Note w={w} h={h} title="No pings yet" note="Type /ping in chat to alert the whole clique" pose="ping" bg={C.ping} />
  const m = Math.round(h * 0.78)
  if (h < 120) {
    // one row tall: who, what they said, and the mascot
    const s = Math.round(h * 0.86)
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 24, backgroundColor: C.ping, paddingLeft: 12, flexDirection: 'row', alignItems: 'center' }}>
        <Friend wallet={p.wallet} name={p.name} d={d} size={30} />
        <FlexWidget style={{ flex: 1, marginLeft: 10 }}>
          <TextWidget text={`${p.name} pinged ${ago(p.at)} ago`} maxLines={1} style={{ fontFamily: F.bold, fontSize: 11, color: '#FFFFFFCC' }} />
          <TextWidget text={p.text || 'Look at this'} maxLines={1} truncate="END" style={{ fontFamily: F.black, fontSize: 15, color: '#FFFFFF' }} />
        </FlexWidget>
        <ImageWidget image={MASCOT.ping} imageWidth={s} imageHeight={s} />
      </FlexWidget>
    )
  }
  return (
    <OverlapWidget clickAction="OPEN_APP" style={{ width: w, height: h, borderRadius: 28, backgroundColor: C.ping }}>
      <FlexWidget style={{ width: w, height: h, alignItems: 'flex-end', justifyContent: 'flex-end' }}>
        <ImageWidget image={MASCOT.ping} imageWidth={m} imageHeight={m} />
      </FlexWidget>
      <FlexWidget style={{ width: w, height: h, padding: 14 }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Friend wallet={p.wallet} name={p.name} d={d} size={24} />
          <TextWidget text={`${p.name} pinged ${ago(p.at)} ago`} maxLines={1} style={{ fontFamily: F.heavy, fontSize: 13, color: '#FFFFFF', marginLeft: 6 }} />
        </FlexWidget>
        <TextWidget text={p.text || 'Look at this'} maxLines={2} truncate="END" style={{ fontFamily: F.black, fontSize: 17, color: '#FFFFFF', marginTop: 6, width: Math.round(w * 0.58) }} />
        <FlexWidget style={{ flex: 1 }} />
        {p.card ? (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#0E0C13E0', borderRadius: 16, paddingVertical: 5, paddingLeft: 5, paddingRight: 10 }}>
            <Logo coin={p.card} size={22} />
            <TextWidget text={` $${tick6(p.card.symbol)}  ${price(p.card.priceUsd)}`} maxLines={1} style={{ fontFamily: F.num, fontSize: 12, color: C.ink }} />
            {p.card.h24 !== null ? <TextWidget text={`  ${pct(p.card.h24)}`} style={{ fontFamily: F.num, fontSize: 12, color: tone(p.card.h24) }} /> : null}
          </FlexWidget>
        ) : null}
        {p.card ? <TextWidget text="Data by CoinGecko" style={{ fontFamily: F.bold, fontSize: 9, color: '#FFFFFFB3', marginTop: 3 }} /> : null}
      </FlexWidget>
    </OverlapWidget>
  )
}

export const WIDGETS = { CliqueFriend: FriendTradeWidget, CliqueMood: MoodWidget, CliqueHoldings: HoldingsWidget, CliquePing: PingWidget } as const
export type WidgetName = keyof typeof WIDGETS
