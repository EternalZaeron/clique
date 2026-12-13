import { Text, View } from 'react-native'
import type { Card, Member, Moment } from '../lib/api'
import { ago, pct, price } from '../lib/format'
import { font, palette as c } from '../lib/theme'
import { Aura } from './brand'
import { FriendShape, friendLook } from './Friend'
import { TokenLogo } from './MomentCard'
import { figure } from './MomentRow'
import { Mascot, moodOf } from './Mascot'
import { PriceChart, hoursAgo } from './PriceChart'

type M = Moment & { card: Card }
const shell = { borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, overflow: 'hidden' as const }
const tone = (v: number) => (v >= 0 ? c.good : c.bad)

/** 2×2: a friend's latest move. The coin is the hero, bleeding off the corner; the chart shows where they got in */
export function FriendWidget({ m, who, members, size }: { m: M; who?: Member; members: Member[]; size: number }) {
  const v = figure(m).value
  const { color } = friendLook(who, members)
  const coin = size * 0.62
  return (
    <View style={[shell, { width: size, height: size }]}>
      <Aura size={size * 1.3} color={color} intensity={0.32} style={{ left: -size * 0.6, top: -size * 0.55 }} />
      <View style={{ position: 'absolute', right: -coin * 0.24, top: -coin * 0.22 }}><TokenLogo uri={m.token.image} symbol={m.token.symbol} size={coin} /></View>
      <View style={{ padding: 14 }}>
        <FriendShape who={who} members={members} size={30} />
        <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: 'rgba(246,243,250,0.8)', marginTop: 10 }} numberOfLines={1}>{who?.name} {m.kind === 'sell' ? 'sold' : 'bought'}</Text>
        <Text style={{ fontFamily: font.black, fontSize: 21, color: c.ink, letterSpacing: -0.3 }} numberOfLines={1}>${m.token.symbol}</Text>
        {v !== null ? <Text style={{ fontFamily: font.numBold, fontSize: 22, color: tone(v), letterSpacing: -0.5, marginTop: 1 }}>{pct(v)}</Text> : null}
      </View>
      <View style={{ position: 'absolute', left: 0, bottom: 10 }}>
        <PriceChart values={m.card.chart} width={size} height={size * 0.24} at={hoursAgo(m.at, m.card.chart.length)} color={color} />
      </View>
    </View>
  )
}

/** 2×2: the clique's week (the mascot will live in the shape) */
export function MoodWidget({ avg, size, title, leader }: { avg: number; size: number; title: string; leader?: string }) {
  const mood = moodOf(avg)
  // the clique talks to you, like Duo does: one short line that changes with the week
  const line = { great: leader ? `${leader} is carrying the squad` : 'Squad is flying', good: 'Steady week, keep going', meh: 'Quiet week, all napping', rough: 'Rough one. Hold tight' }[mood]
  const bg = mood === 'rough' ? '#2A2238' : '#6A58E1'
  return (
    <View style={{ width: size, height: size, borderRadius: 28, backgroundColor: bg, overflow: 'hidden', padding: 14 }}>
      {/* the trio is the hero: big, and cropped by the widget's edge */}
      <View style={{ position: 'absolute', right: -size * 0.1, bottom: -size * 0.07 }}><Mascot mood={mood} size={size * 0.66} /></View>
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(14,12,19,0.82)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 }}>
        <Text style={{ fontFamily: font.numBold, fontSize: 18, color: tone(avg), letterSpacing: -0.3 }}>{pct(avg)}</Text>
      </View>
      <Text style={{ fontFamily: font.heavy, fontSize: 14, lineHeight: 17, color: '#fff', marginTop: 7, width: size * 0.8 }} numberOfLines={2}>{line}</Text>
      <Text style={{ position: 'absolute', left: 14, bottom: 12, width: size * 0.42, fontFamily: font.bodyBold, fontSize: 11, lineHeight: 13, color: 'rgba(255,255,255,0.75)' }} numberOfLines={2}>{title} this week</Text>
    </View>
  )
}

/** 4×2: what the clique holds, live, and which friends hold each coin */
export function HoldingsWidget({ cards, title, width, members = [], holders = {} }: { cards: Card[]; title: string; width: number; members?: Member[]; holders?: Record<string, number> }) {
  const day = (k: Card) => k.change.h24 ?? (k.chart.length > 24 ? (k.chart[k.chart.length - 1] / k.chart[k.chart.length - 25] - 1) * 100 : 0)
  return (
    <View style={[shell, { width, padding: 16 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>What {title} holds</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.good }} />
          <Text style={{ fontFamily: font.heavy, fontSize: 12, color: c.good }}>Live</Text>
        </View>
      </View>
      {cards.slice(0, 3).map((k) => {
        const d = day(k)
        const n = holders[k.symbol] ?? 0
        return (
          <View key={k.address} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <TokenLogo uri={k.image} symbol={k.symbol} size={32} />
            <View style={{ width: 70 }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 14, color: c.ink }}>${k.symbol}</Text>
              <View style={{ flexDirection: 'row', marginTop: 2 }}>
                {members.slice(0, Math.min(n, 4)).map((m, i) => <View key={m.wallet} style={{ marginLeft: i ? -5 : 0 }}><FriendShape who={m} members={members} size={15} /></View>)}
                {n > 4 ? <Text style={{ fontFamily: font.bodyBold, fontSize: 10, color: c.muted, marginLeft: 3 }}>+{n - 4}</Text> : null}
              </View>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}><PriceChart values={k.chart} width={width - 250} height={26} tail={25} /></View>
            <View style={{ alignItems: 'flex-end', width: 92 }}>
              <Text style={{ fontFamily: font.num, fontSize: 13, color: c.ink }}>{price(k.priceUsd)}</Text>
              <Text style={{ fontFamily: font.num, fontSize: 12, color: tone(d) }}>{pct(d)}</Text>
            </View>
          </View>
        )
      })}
    </View>
  )
}

/** 4×2: the latest /ping. Loud like the alert itself: coral, the trio shouting, the coin's live price */
export function PingWidget({ who, members, text, at, card, width, height }: { who?: Member; members: Member[]; text: string; at: number; card?: Card; width: number; height: number }) {
  const n = card?.chart.length ?? 0
  const d = card ? card.change.h24 ?? (n > 24 ? (card.chart[n - 1] / card.chart[n - 25] - 1) * 100 : null) : null
  return (
    <View style={{ width, height, borderRadius: 28, backgroundColor: c.ping, overflow: 'hidden', padding: 14 }}>
      <View style={{ position: 'absolute', right: -height * 0.12, bottom: -height * 0.1 }}><Mascot pose="ping" size={height * 1.05} /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <FriendShape who={who} members={members} size={26} />
        <Text style={{ fontFamily: font.heavy, fontSize: 13, color: '#fff' }}>{who?.name} pinged {ago(at)} ago</Text>
      </View>
      <Text style={{ fontFamily: font.black, fontSize: 18, lineHeight: 21, color: '#fff', marginTop: 8, width: width * 0.56 }} numberOfLines={2}>{text}</Text>
      {card ? (
        <View style={{ position: 'absolute', left: 14, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(14,12,19,0.88)', borderRadius: 16, paddingVertical: 6, paddingLeft: 6, paddingRight: 12 }}>
          <TokenLogo uri={card.image} symbol={card.symbol} size={24} />
          <Text style={{ fontFamily: font.num, fontSize: 13, color: c.ink }}>{price(card.priceUsd)}</Text>
          {d !== null ? <Text style={{ fontFamily: font.numBold, fontSize: 13, color: tone(d) }}>{pct(d)}</Text> : null}
        </View>
      ) : null}
    </View>
  )
}

// ---- one row tall: the default sizes on the phone, so a widget doesn't eat half the home screen ----

/** 2×1: the clique's week as one number */
export function MoodStrip({ avg, width, height, title }: { avg: number; width: number; height: number; title: string }) {
  const mood = moodOf(avg)
  return (
    <View style={{ width, height, borderRadius: 24, backgroundColor: mood === 'rough' ? '#2A2238' : '#6A58E1', overflow: 'hidden', paddingLeft: 14, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.numBold, fontSize: 20, color: mood === 'rough' ? tone(avg) : '#fff', letterSpacing: -0.3 }}>{pct(avg)}</Text>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 11, color: 'rgba(255,255,255,0.75)' }} numberOfLines={1}>{title} this week</Text>
      </View>
      {width > 150 ? <Mascot mood={mood} size={height * 0.86} /> : null}
    </View>
  )
}

/** 4×1: up to three coins the clique holds, across */
export function HoldingsStrip({ cards, width, height }: { cards: Card[]; width: number; height: number }) {
  const day = (k: Card) => k.change.h24 ?? (k.chart.length > 24 ? (k.chart[k.chart.length - 1] / k.chart[k.chart.length - 25] - 1) * 100 : 0)
  return (
    <View style={[shell, { width, height, borderRadius: 24, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }]}>
      {cards.slice(0, width > 280 ? 3 : 2).map((k) => (
        <View key={k.address} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TokenLogo uri={k.image} symbol={k.symbol} size={26} />
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontFamily: font.heavy, fontSize: 13, color: c.ink }} numberOfLines={1}>${k.symbol}</Text>
            <Text style={{ fontFamily: font.num, fontSize: 11, color: tone(day(k)) }}>{pct(day(k))}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

/** 4×1: the latest /ping in one line */
export function PingStrip({ who, members, text, at, width, height }: { who?: Member; members: Member[]; text: string; at: number; width: number; height: number }) {
  return (
    <View style={{ width, height, borderRadius: 24, backgroundColor: c.ping, overflow: 'hidden', paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <FriendShape who={who} members={members} size={30} still />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 11, color: 'rgba(255,255,255,0.8)' }} numberOfLines={1}>{who?.name} pinged {ago(at)} ago</Text>
        <Text style={{ fontFamily: font.black, fontSize: 15, color: '#fff' }} numberOfLines={1}>{text}</Text>
      </View>
      <Mascot pose="ping" size={height * 0.86} />
    </View>
  )
}
