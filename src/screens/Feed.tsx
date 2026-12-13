import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import type { Card, Circle, Member, Moment } from '../lib/api'
import { ME } from '../lib/api'
import { ago, pct, price } from '../lib/format'
import { num, usePalette } from '../lib/theme'
import { TokenLogo } from '../components/MomentCard'
import { Avatar, figure, MomentRow, verb } from '../components/MomentRow'
import { Sparkline } from '../components/Sparkline'

type M = Moment & { card: Card }
const EMOJI = ['❤️', '🔥', '🚀', '😂', '👀', '💀']

export function FeedScreen({ circle, moments, inbox, onReact, onTip, onBuy, onShare }: {
  circle: Circle; moments: M[]; inbox: M | null
  onReact: (id: string, e: string) => void; onTip: (m: M) => void; onBuy: (m: M) => void; onShare: () => void
}) {
  const c = usePalette()
  const [open, setOpen] = useState<string | null>(null)
  const who = (w: string) => circle.members.find((m) => m.wallet === w)
  const fresh = new Set(moments.filter((m) => Date.now() - m.at < 12 * 3600_000).map((m) => m.wallet))
  const today = moments.filter((m) => Date.now() - m.at < 24 * 3600_000)
  const earlier = moments.filter((m) => Date.now() - m.at >= 24 * 3600_000)
  const current = moments.find((m) => m.id === open) ?? null

  const section = (title: string, list: M[]) => list.length ? (
    <View style={{ marginTop: 22 }}>
      <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600', marginLeft: 4, marginBottom: 8 }}>{title}</Text>
      <View style={{ backgroundColor: c.card, borderRadius: 18, paddingHorizontal: 16, borderWidth: 1, borderColor: c.border }}>
        {list.map((m, i) => <MomentRow key={m.id} m={m} who={who(m.wallet)} card={m.card} me={ME} onOpen={() => setOpen(m.id)} onReact={(e) => onReact(m.id, e)} last={i === list.length - 1} />)}
      </View>
    </View>
  ) : null

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {/* friends, with a ring when they have something new */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 16, paddingVertical: 6 }}>
          {circle.members.filter((m) => m.wallet !== ME).map((m) => (
            <View key={m.wallet} style={{ alignItems: 'center', width: 60 }}>
              <Avatar who={m} size={58} ring={fresh.has(m.wallet) ? c.primary : c.line} />
              <Text style={{ color: c.ink, fontSize: 12, marginTop: 6 }} numberOfLines={1}>{m.name}</Text>
            </View>
          ))}
          <View style={{ alignItems: 'center', width: 60 }}>
            <View style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="add" size={24} color={c.muted} />
            </View>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 6 }}>Invite</Text>
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: 16 }}>
          {inbox ? (
            <View style={{ marginTop: 16, backgroundColor: c.primarySoft, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <TokenLogo uri={inbox.token.image} symbol={inbox.token.symbol} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.ink, fontSize: 15, fontWeight: '600' }}>You bought {inbox.token.symbol} {ago(inbox.at)} ago</Text>
                <Text style={{ color: c.muted, fontSize: 13, marginTop: 1 }}>Share it with {circle.name}?</Text>
              </View>
              <Pressable onPress={onShare} style={({ pressed }) => ({ backgroundColor: c.primary, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16, opacity: pressed ? 0.7 : 1 })}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Share</Text>
              </Pressable>
            </View>
          ) : null}
          {section('Today', today)}
          {section('Earlier', earlier)}
        </View>
      </ScrollView>

      <MomentSheet m={current} who={current ? who(current.wallet) : undefined} onClose={() => setOpen(null)} onReact={(e) => current && onReact(current.id, e)} onTip={() => current && onTip(current)} onBuy={() => current && onBuy(current)} />
    </>
  )
}

/** a moment opened up: the coin's chart, the numbers, and what you can do */
function MomentSheet({ m, who, onClose, onReact, onTip, onBuy }: { m: M | null; who?: Member; onClose: () => void; onReact: (e: string) => void; onTip: () => void; onBuy: () => void }) {
  const c = usePalette()
  const { width } = useWindowDimensions()
  const w = Math.min(width, 560) - 40
  if (!m) return null
  const f = figure(m)
  const up = (f.value ?? 0) >= 0
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }}>
        <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 34, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginBottom: 18 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar who={who} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontSize: 16 }}><Text style={{ fontWeight: '600' }}>{who?.name}</Text> {verb(m)} {m.token.symbol}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <Ionicons name="shield-checkmark" size={12} color={c.good} />
                <Text style={{ color: c.muted, fontSize: 13 }}>Verified on Solana, {ago(m.at)} ago</Text>
              </View>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 22, gap: 12 }}>
            <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.muted, fontSize: 13 }}>{m.token.name}</Text>
              <Text style={[{ color: c.ink, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 }, num]}>{price(m.card.priceUsd)}</Text>
            </View>
            {f.value !== null ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[{ color: up ? c.good : c.bad, fontSize: 20, fontWeight: '700' }, num]}>{pct(f.value)}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>{f.label} {who?.name}</Text>
              </View>
            ) : null}
          </View>
          {m.card.chart.length > 2 ? (
            <View style={{ marginTop: 16 }}>
              <Sparkline values={m.card.chart} width={w} height={120} color={up ? c.good : c.bad} labels={false} fillOpacity={0.14} stroke={2} />
              <Text style={{ color: c.muted, fontSize: 12, marginTop: 6 }}>Last 48 hours, prices by CoinGecko</Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }}>
            {EMOJI.map((e) => {
              const mine = m.reactions[e]?.includes(ME)
              return (
                <Pressable key={e} onPress={() => onReact(e)} accessibilityLabel={`React ${e}`} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? c.primarySoft : c.chip }}>
                  <Text style={{ fontSize: 21 }}>{e}</Text>
                </Pressable>
              )
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Pressable onPress={onTip} style={({ pressed }) => ({ flex: 1, height: 50, borderRadius: 14, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="gift-outline" size={17} color={c.ink} />
              <Text style={{ color: c.ink, fontWeight: '600', fontSize: 15 }}>Tip $1</Text>
            </Pressable>
            <Pressable onPress={onBuy} style={({ pressed }) => ({ flex: 1.4, height: 50, borderRadius: 14, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>Buy {m.token.symbol}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
