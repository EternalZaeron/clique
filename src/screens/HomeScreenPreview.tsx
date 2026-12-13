import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { ScrollView, Text, View, useWindowDimensions } from 'react-native'
import type { Card, Circle, Message, Moment } from '../lib/api'
import { FriendWidget, HoldingsStrip, MoodStrip, PingStrip } from '../components/Widgets'
import { font } from '../lib/theme'

/** a mock Android home screen with Clique's widgets on it, for showing what they look like */
export function HomeScreenPreview({ circle, moments, board, cards, ping, pingCard, holders }: { circle: Circle; moments: (Moment & { card: Card })[]; board: { wallet: string; pct: number; top: string }[]; cards: Card[]; dark?: boolean; ping?: Message; pingCard?: Card; holders?: Record<string, number> }) {
  const { width } = useWindowDimensions()
  const W = Math.min(width, 430)
  const pad = 20
  const inner = W - pad * 2
  const small = (inner - 16) / 2
  const strip = Math.round(small * 0.44) // one home-screen row
  const members = circle.members
  const who = (w: string) => members.find((m) => m.wallet === w)
  const lead = [...moments].sort((a, b) => (b.sincePct ?? 0) - (a.sincePct ?? 0))[0] ?? moments[0]
  const shared = board.filter((r) => r.top)
  const real = shared.reduce((x, r) => x + r.pct, 0) / Math.max(1, shared.length)
  // web preview only: ?avg=-6 shows how the widget looks in a different week
  const forced = typeof window !== 'undefined' && window.location ? Number(new URLSearchParams(window.location.search).get('avg') ?? NaN) : NaN
  const avg = Number.isFinite(forced) ? forced : real
  const label = { color: '#fff', fontSize: 12, marginTop: 6, fontFamily: font.bodyMedium, textAlign: 'center' as const }
  return (
    <View style={{ flex: 1, backgroundColor: '#120E1C' }}>
      <LinearGradient colors={['#3A2A72', '#1A1430', '#120E1C', '#4A1F3A']} locations={[0, 0.35, 0.6, 1]} start={{ x: 0.8, y: 0 }} end={{ x: 0.2, y: 1 }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <ScrollView contentContainerStyle={{ width: W, alignSelf: 'center', padding: pad, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 }}>
          <Text style={{ color: '#fff', fontFamily: font.bodyBold, fontSize: 15 }}>9:41</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Ionicons name="cellular" size={15} color="#fff" /><Ionicons name="wifi" size={15} color="#fff" /><Ionicons name="battery-full" size={17} color="#fff" />
          </View>
        </View>
        <Text style={{ color: '#fff', fontSize: 72, fontFamily: font.bodyMedium, letterSpacing: -3, lineHeight: 76 }}>9:41</Text>
        <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 17, fontFamily: font.bodyMedium, marginBottom: 24 }}>Saturday, 12 December</Text>

        {/* the same sizes the widgets take on the phone by default: 2×2, 2×1, and two 4×1 strips */}
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          {lead ? <View testID="w-friend"><FriendWidget m={lead} who={who(lead.wallet)} members={members} size={small} /><Text style={label}>Clique</Text></View> : null}
          <View testID="w-mood"><MoodStrip avg={avg} width={small} height={strip} title={circle.name} /><Text style={label}>Clique</Text></View>
        </View>
        {cards.length ? (
          <View style={{ marginTop: 18 }} testID="w-holdings">
            <HoldingsStrip cards={cards} width={inner} height={strip} />
            <Text style={label}>Clique</Text>
          </View>
        ) : null}
        {ping ? (
          <View style={{ marginTop: 18 }} testID="w-ping">
            <PingStrip who={who(ping.wallet)} members={members} text={ping.text ?? ''} at={ping.at} width={inner} height={strip} />
            <Text style={label}>Clique</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  )
}
