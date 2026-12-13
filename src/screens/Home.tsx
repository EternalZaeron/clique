import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { Card, Circle, Member, Message, Moment } from '../lib/api'
import { ME } from '../lib/api'
import { ago, pct, price } from '../lib/format'
import { font, palette as c } from '../lib/theme'
import { Aura } from '../components/brand'
import { FriendShape, friendLook } from '../components/Friend'
import { TokenLogo } from '../components/MomentCard'
import Animated, { FadeOut } from 'react-native-reanimated'
import { Appear } from '../components/motion'

let introPlayed = false // the feed's arrival plays once per app launch, never on every tab switch
import { figure, verb } from '../components/MomentRow'
import { PriceChart, hoursAgo } from '../components/PriceChart'
import { MomentSheet } from './MomentSheet'
import { EarlyTag } from '../components/EarlyTag'
import { Empty } from '../components/Mascot'

/** your own moments read "You bought", everyone else's by their name */
const nameOf = (m: { wallet: string }, who?: { name: string }) => (m.wallet === ME ? 'You' : who?.name ?? 'A friend')

type M = Moment & { card: Card }
type Filter = 'all' | 'buys' | 'wins' | 'pings'
const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'buys', label: 'Buys' }, { id: 'wins', label: 'Wins' }, { id: 'pings', label: 'Pings' }]

export function HomeScreen({ circle, moments, chat, cards, inbox, onReact, onTip, onBuy, onShare, onSkip, onOpenChat, onSwitch, onInvite, onSell, onPost }: {
  circle: Circle; moments: M[]; chat: Message[]; cards: Card[]; inbox: M | null
  onReact: (id: string, e: string) => void; onTip: (m: M) => void; onBuy: (m: M) => void; onShare: () => void; onSkip?: () => void; onOpenChat: () => void; onSwitch: () => void; onInvite?: () => void; onSell?: (m: M) => void; onPost?: (m: M) => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)
  // web preview: ?open=<moment id> opens that moment's sheet
  useEffect(() => { if (!moments.length || introPlayed) return; const t = setTimeout(() => { introPlayed = true }, 700); return () => clearTimeout(t) }, [moments.length])
  useEffect(() => { if (typeof window !== 'undefined' && window.location) { const id = new URLSearchParams(window.location.search).get('open'); if (id) setOpen(id) } }, [])
  const members = circle.members
  const who = (w: string) => members.find((m) => m.wallet === w)
  const friends = members.filter((m) => m.wallet !== ME)
  const pings = chat.filter((m) => m.kind === 'ping').sort((a, b) => b.at - a.at)
  // a ping tops the feed for a day, then it's just history in the Pings filter
  const lastPing = pings[0] && Date.now() - pings[0].at < 86400_000 ? pings[0] : undefined
  const pinger = (w: string) => who(w)?.name ?? circle.former?.[w] ?? 'Someone who left'
  const shown = moments.filter((m) => filter === 'all' || (filter === 'buys' && m.kind === 'buy') || (filter === 'wins' && (score(m) ?? 0) > 0))
  const current = moments.find((m) => m.id === open) ?? null

  // the newest moment gets the big card; winners pair up as halves; losses sit as quiet rows
  const blocks: ({ t: 'big'; m: M } | { t: 'row'; m: M } | { t: 'pair'; a: M; b?: M })[] = []
  let half: M | null = null
  shown.forEach((m, i) => {
    const v = score(m) ?? 0
    if (i === 0) blocks.push({ t: 'big', m })
    else if (v < 0) blocks.push({ t: 'row', m })
    else if (half) { blocks.push({ t: 'pair', a: half, b: m }); half = null }
    else half = m
  })
  if (half) blocks.push({ t: 'pair', a: half })

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {/* which clique, and who is in it */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
          <Pressable style={{ flex: 1 }} accessibilityLabel="Switch clique" onPress={onSwitch}>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted }}>Your clique</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.black, fontSize: 30, color: c.ink, letterSpacing: -0.8 }}>{circle.name}</Text>
              <Ionicons name="chevron-down" size={20} color={c.ink} />
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row' }}>
            {friends.slice(0, 3).map((f, i) => <View key={f.wallet} style={{ marginLeft: i ? -10 : 0 }}><FriendShape who={f} members={members} size={36} /></View>)}
            {friends.length > 3 ? (
              <View style={{ marginLeft: -8, width: 36, height: 36, borderRadius: 18, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.heavy, fontSize: 13, color: c.ink }}>+{friends.length - 3}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* the market, live: what the clique holds */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -16, backgroundColor: c.card, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line }} contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.good }} />
            <Text style={{ fontFamily: font.heavy, fontSize: 12, color: c.good }}>Live</Text>
          </View>
          {cards.map((k) => {
            const d = day(k)
            return (
              <View key={k.address} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: c.ink }}>{k.symbol}</Text>
                <Text style={{ fontFamily: font.num, fontSize: 13, color: c.ink }}>{price(k.priceUsd)}</Text>
                {d !== null ? <Text style={{ fontFamily: font.num, fontSize: 13, color: (d ?? 0) >= 0 ? c.good : c.bad }}>{pct(d)}</Text> : null}
              </View>
            )
          })}
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 11, color: c.muted }}>Prices by CoinGecko</Text>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {FILTERS.map((f) => {
            const on = f.id === filter
            return (
              <Pressable key={f.id} onPress={() => setFilter(f.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 38, paddingHorizontal: 15, borderRadius: 19, justifyContent: 'center', backgroundColor: on ? c.ink : c.card }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: on ? c.bg : c.muted }}>{f.label}</Text>
              </Pressable>
            )
          })}
        </ScrollView>

        {/* the loudest thing on the screen: someone pinged the clique */}
        {lastPing && (filter === 'all' || filter === 'pings') ? (
          <Pressable onPress={onOpenChat} style={({ pressed }) => ({ marginTop: 14, borderRadius: 28, backgroundColor: c.ping, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.85 : 1 })}>
            <FriendShape who={who(lastPing.wallet)} members={members} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: '#fff' }}>{pinger(lastPing.wallet)} pinged everyone</Text>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: 'rgba(255,255,255,0.92)', marginTop: 1 }} numberOfLines={2}>{lastPing.text || 'sent a GIF'}</Text>
            </View>
            <Ionicons name="megaphone" size={24} color="#fff" />
          </Pressable>
        ) : null}

        {filter === 'pings' && pings.length === 0 ? <Empty title="No pings today" note="When a friend types /ping in chat, everyone's phone rings and it lands here." /> : null}
        {filter !== 'pings' && shown.length === 0 ? <Empty pose={filter === 'wins' ? 'worried' : 'sleep'} title={filter === 'wins' ? 'No wins yet' : 'Quiet in here'} note={filter === 'wins' ? 'When a friend is up on a trade, it shows here.' : 'Trades your friends share will show up here.'} /> : null}
        {filter !== 'pings' && shown.length === 0 && friends.length === 0 && onInvite ? (
          <Pressable onPress={onInvite} style={({ pressed }) => ({ alignSelf: 'center', height: 48, paddingHorizontal: 22, borderRadius: 24, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.8 : 1 })}>
            <Ionicons name="person-add" size={17} color={c.bg} />
            <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.bg }}>Invite friends</Text>
          </Pressable>
        ) : null}
        {filter === 'pings' ? (
          pings.slice(lastPing ? 1 : 0).map((p) => (
            <Pressable key={p.id} onPress={onOpenChat} style={{ marginTop: 10, borderRadius: 24, backgroundColor: c.card, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <FriendShape who={who(p.wallet)} members={members} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>{pinger(p.wallet)}</Text>
                <Text style={{ fontFamily: font.body, fontSize: 14, color: c.muted }} numberOfLines={1}>{p.text}</Text>
              </View>
              <Text style={{ fontFamily: font.body, fontSize: 13, color: c.muted }}>{ago(p.at)}</Text>
            </Pressable>
          ))
        ) : null}

        {/* your own trade, waiting for you to share it */}
        {inbox && filter === 'all' ? (
          <Animated.View key={inbox.id} exiting={FadeOut.duration(150)} style={{ marginTop: 10, borderRadius: 24, backgroundColor: c.primarySoft, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TokenLogo uri={inbox.token.image} symbol={inbox.token.symbol} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>You {inbox.kind === 'sell' ? 'sold' : 'bought'} {inbox.token.symbol} {ago(inbox.at)} ago</Text>
              <Text style={{ fontFamily: font.body, fontSize: 13, color: c.muted, marginTop: 1 }}>Only you see this until you share</Text>
            </View>
            {onSkip ? <Pressable onPress={onSkip} accessibilityLabel="Not now" style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={18} color={c.muted} /></Pressable> : null}
            <Pressable onPress={onShare} style={({ pressed }) => ({ height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.ink, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ fontFamily: font.heavy, fontSize: 14, color: c.bg }}>Share</Text>
            </Pressable>
          </Animated.View>
        ) : null}

        {filter !== 'pings' ? blocks.map((b, i) => {
          const intro = !introPlayed && i < 6
          const key = b.t === 'pair' ? `${b.a.id}:${b.b?.id ?? ''}` : b.m.id
          return (
            <Appear key={`${filter}:${key}`} ms={intro ? 320 : 160} delay={intro ? i * 45 : 0} rise={intro ? 14 : 0}>
              {b.t === 'big' ? <BigCard m={b.m} who={who(b.m.wallet)} members={members} onPress={() => setOpen(b.m.id)} />
                : b.t === 'row' ? <RowCard m={b.m} who={who(b.m.wallet)} members={members} onPress={() => setOpen(b.m.id)} />
                : (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <HalfCard m={b.a} who={who(b.a.wallet)} members={members} onPress={() => setOpen(b.a.id)} />
                    {b.b ? <HalfCard m={b.b} who={who(b.b.wallet)} members={members} onPress={() => setOpen(b.b!.id)} /> : <View style={{ flex: 1 }} />}
                  </View>
                )}
            </Appear>
          )
        }) : null}
        {shown.length ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 18 }}>Prices and charts by CoinGecko</Text> : null}
      </ScrollView>
      <MomentSheet m={current} who={current ? who(current.wallet) : undefined} members={members} onClose={() => setOpen(null)} onReact={(e) => current && onReact(current.id, e)} onTip={() => current && onTip(current)} onBuy={() => current && onBuy(current)} onSell={onSell ? () => current && onSell(current) : undefined} onPost={onPost ? () => { if (current) { setOpen(null); onPost(current) } } : undefined} />
    </>
  )
}

const sentence = (m: M, name?: string) => `${name ?? ''} ${verb(m)} $${m.token.symbol}`.trim()
const tipped = (m: M) => m.tips.reduce((s, t) => s + t.usd, 0)
const reactionCount = (m: M) => Object.values(m.reactions).reduce((s, w) => s + w.length, 0)
/** 24h change, from the card or from its hourly chart */
const day = (k: Card) => k.change.h24 ?? (k.chart.length > 24 ? (k.chart[k.chart.length - 1] / k.chart[k.chart.length - 25] - 1) * 100 : null)
const since = (m: M) => figure(m).value
/** how the trade looks for the person who made it: a drop after selling is a good call */
const score = (m: M) => { const v = since(m); return v === null ? null : m.kind === 'sell' && m.result === undefined ? -v : v }
const sinceLabel = (m: M, name?: string) => { const n = name === 'You' ? 'you' : name; return m.kind === 'sell' && m.result !== undefined ? (n === 'you' ? 'Your result' : `${n}'s result`) : m.kind === 'sell' ? `Price since ${n} sold` : m.kind === 'buy' ? `Since ${n} bought` : 'Total' }
const tone = (m: M) => ((score(m) ?? 0) >= 0 ? c.good : c.bad)

/** the newest moment: the coin's price, the move since the friend traded, and where they traded on the chart */
function BigCard({ m, who, members, onPress }: { m: M; who?: Member; members: Member[]; onPress: () => void }) {
  const [w, setW] = useState(0)
  const v = since(m)
  const { color } = friendLook(who, members)
  const fire = reactionCount(m)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sentence(m, nameOf(m, who))} style={({ pressed }) => ({ marginTop: 10, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 16, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Aura size={320} color={color} intensity={0.3} style={{ left: -140, top: -160 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <FriendShape who={who} members={members} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }} numberOfLines={1}>{sentence(m, nameOf(m, who))}</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{ago(m.at)} ago, verified on Solana</Text>
        </View>
        <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={40} />
      </View>
      <EarlyTag m={m} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>Price now</Text>
          <Text style={{ fontFamily: font.numBold, fontSize: 26, color: c.ink, letterSpacing: -0.5 }}>{price(m.card.priceUsd)}</Text>
        </View>
        {v !== null ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{sinceLabel(m, nameOf(m, who))}</Text>
            <Text style={{ fontFamily: font.numBold, fontSize: 26, color: tone(m), letterSpacing: -0.5 }}>{pct(v)}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ marginTop: 12 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w ? <PriceChart values={m.card.chart} width={w} height={84} at={hoursAgo(m.at, m.card.chart.length)} color={color} label={`${nameOf(m, who)} ${m.kind === 'sell' ? 'sold' : 'bought'}`} /> : <View style={{ height: 84 }} />}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
        {fire && !(tipped(m) && m.wallet !== ME) ? <Pill text={`🔥 ${fire}`} /> : null}
        {tipped(m) ? <Pill text={`$${tipped(m)} tipped`} /> : null}
        <View style={{ flex: 1 }} />
        {m.wallet !== ME ? <Pill text="Tip $1" /> : null}
        {m.wallet === ME ? <Pill text="Sell" /> : null}
        <Pill text={`Buy ${m.token.symbol}`} strong />
      </View>
    </Pressable>
  )
}

function Pill({ text, strong }: { text: string; strong?: boolean }) {
  return (
    <View style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, backgroundColor: strong ? c.ink : c.raised, justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: strong ? c.bg : c.ink }}>{text}</Text>
    </View>
  )
}

/** half width: friend, coin, a small chart with their entry, the move */
function HalfCard({ m, who, members, onPress }: { m: M; who?: Member; members: Member[]; onPress: () => void }) {
  const [w, setW] = useState(0)
  const v = since(m)
  const { color } = friendLook(who, members)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sentence(m, nameOf(m, who))} style={({ pressed }) => ({ flex: 1, marginTop: 10, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 14, overflow: 'hidden', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Aura size={220} color={color} intensity={0.3} style={{ left: -100, top: -110 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FriendShape who={who} members={members} size={34} />
        <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={32} />
      </View>
      <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink, marginTop: 12 }} numberOfLines={2}>{sentence(m, nameOf(m, who))}</Text>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{ago(m.at)} ago</Text>
      <View style={{ marginTop: 10, marginBottom: 6 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w ? <PriceChart values={m.card.chart} width={w} height={42} at={hoursAgo(m.at, m.card.chart.length)} color={color} /> : <View style={{ height: 42 }} />}
      </View>
      {v !== null ? <Text style={{ fontFamily: font.numBold, fontSize: 22, color: tone(m), letterSpacing: -0.5 }}>{pct(v)}</Text> : null}
    </Pressable>
  )
}

/** a loss: a quiet row */
function RowCard({ m, who, members, onPress }: { m: M; who?: Member; members: Member[]; onPress: () => void }) {
  const v = since(m)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sentence(m, nameOf(m, who))} style={({ pressed }) => ({ marginTop: 10, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 })}>
      <FriendShape who={who} members={members} size={42} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink }} numberOfLines={1}>{sentence(m, nameOf(m, who))}</Text>
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{ago(m.at)} ago</Text>
      </View>
      <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={30} />
      {v !== null ? <Text style={{ fontFamily: font.numBold, fontSize: 20, color: tone(m), minWidth: 76, textAlign: 'right' }}>{pct(v)}</Text> : null}
    </Pressable>
  )
}
