import { Ionicons } from '@expo/vector-icons'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { Card, Circle } from '../lib/api'
import { pct, price } from '../lib/format'
import { font, palette as c } from '../lib/theme'
import { Aura } from '../components/brand'
import { SeekerBadge } from '../components/SeekerBadge'
import { FriendShape, friendLook } from '../components/Friend'
import { TokenLogo } from '../components/MomentCard'
import { PriceChart } from '../components/PriceChart'

const tone = (v: number) => (v >= 0 ? c.good : c.bad)
const day = (k: Card) => k.change.h24 ?? (k.chart.length > 24 ? (k.chart[k.chart.length - 1] / k.chart[k.chart.length - 25] - 1) * 100 : null)

/** the Week tab: who is up, what the clique holds, and a way to bring someone in */
export function CircleScreen({ circle, board, holdings, onInvite, onLeave }: { circle: Circle; board: { wallet: string; pct: number; top: string }[]; holdings: { card: Card; holders: number }[]; onInvite?: () => void; onLeave?: () => void }) {
  const members = circle.members
  const who = (w: string) => members.find((m) => m.wallet === w)!
  const rows = board // already in order: best first, people with nothing shared last
  const active = board.filter((b) => b.top)
  const avg = active.reduce((s, b) => s + b.pct, 0) / Math.max(1, active.length)
  const leader = rows[0]
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      {/* the clique's week in one number, lit by the leader's colour */}
      <View style={{ borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 18, overflow: 'hidden' }}>
        {leader ? <Aura size={340} color={friendLook(who(leader.wallet), members).color} intensity={0.28} style={{ right: -150, top: -170 }} /> : null}
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted }}>{circle.name}, average this week</Text>
        {active.length
          ? <Text style={{ fontFamily: font.numBold, fontSize: 40, color: tone(avg), letterSpacing: -1, marginTop: 2 }}>{pct(avg)}</Text>
          : <Text style={{ fontFamily: font.heavy, fontSize: 22, color: c.ink, marginTop: 6 }}>No trades shared yet</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
          <View style={{ flexDirection: 'row', flex: 1 }}>
            {members.slice(0, 5).map((m, i) => <View key={m.wallet} style={{ marginLeft: i ? -8 : 0 }}><FriendShape who={m} members={members} size={34} /></View>)}
            {members.length > 5 ? <View style={{ marginLeft: -8, width: 34, height: 34, borderRadius: 17, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodyBold, fontSize: 12, color: c.ink }}>+{members.length - 5}</Text></View> : null}
          </View>
          <Pressable onPress={onInvite} accessibilityLabel="Invite a friend" style={({ pressed }) => ({ height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="person-add" size={15} color={c.bg} />
            <Text style={{ fontFamily: font.heavy, fontSize: 14, color: c.bg }}>Invite</Text>
          </Pressable>
        </View>
      </View>

      <Text style={{ fontFamily: font.black, fontSize: 20, color: c.ink, marginTop: 26, marginBottom: 4 }}>Leaderboard</Text>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginBottom: 10 }}>Percent only. Amounts stay private.</Text>
      <View style={{ borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14 }}>
        {rows.map((r, i) => {
          const u = who(r.wallet)
          return (
            <View key={r.wallet} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderColor: c.line }}>
              <Text style={{ fontFamily: font.numBold, width: 22, textAlign: 'center', fontSize: 15, color: i === 0 && r.top ? friendLook(u, members).color : c.muted }}>{i + 1}</Text>
              <FriendShape who={u} members={members} size={40} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink, flexShrink: 1 }}>{u.name}</Text>
                  {u.seeker ? <SeekerBadge /> : null}
                </View>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{r.top ? `Best move $${r.top}` : 'Nothing shared this week'}</Text>
              </View>
              <Text style={{ fontFamily: font.numBold, fontSize: 17, color: r.top ? tone(r.pct) : c.faint }}>{r.top ? pct(r.pct) : '—'}</Text>
            </View>
          )
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 26, marginBottom: 10 }}>
        <Text style={{ fontFamily: font.black, fontSize: 20, color: c.ink, flex: 1 }}>What {circle.name} holds</Text>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.good, marginRight: 6 }} />
        <Text style={{ fontFamily: font.heavy, fontSize: 12, color: c.good }}>Live</Text>
      </View>
      <View style={{ borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14 }}>
        {holdings.length === 0 ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted, paddingVertical: 16 }}>Coins show up here once friends share their buys.</Text> : null}
        {holdings.map((h, i) => {
          const d = day(h.card)
          return (
            <View key={h.card.address} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === holdings.length - 1 ? 0 : 1, borderColor: c.line }}>
              <TokenLogo uri={h.card.image} symbol={h.card.symbol} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>${h.card.symbol}</Text>
                <Text numberOfLines={1} style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{h.holders} of {members.length} {h.holders === 1 ? "has" : "have"} it</Text>
              </View>
              <PriceChart values={h.card.chart} width={44} height={26} tail={25} />
              <View style={{ alignItems: 'flex-end', minWidth: 84 }}>
                <Text style={{ fontFamily: font.num, fontSize: 14, color: c.ink }}>{price(h.card.priceUsd)}</Text>
                {d !== null ? <Text style={{ fontFamily: font.num, fontSize: 13, color: tone(d) }}>{pct(d)}</Text> : null}
              </View>
            </View>
          )
        })}
      </View>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 10, textAlign: 'center' }}>Prices by CoinGecko</Text>
      {onLeave ? (
        <Pressable onPress={onLeave} accessibilityLabel={`Leave ${circle.name}`} style={{ alignSelf: 'center', marginTop: 28, paddingVertical: 10, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.muted }}>Leave {circle.name}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  )
}
