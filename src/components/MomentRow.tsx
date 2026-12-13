import { Ionicons } from '@expo/vector-icons'
import { Pressable, Text, View } from 'react-native'
import type { Card, Member, Moment } from '../lib/api'
import { ago, pct } from '../lib/format'
import { num, usePalette, font } from '../lib/theme'
import { TokenLogo } from './MomentCard'

export function verb(m: Moment) {
  if (m.kind === 'buy') return 'bought'
  if (m.kind === 'sell') return 'sold'
  if (m.kind === 'gain') return 'is up on'
  return 'is holding'
}
/** the number that matters for this moment, and what it means */
export function figure(m: Moment): { value: number | null; label: string } {
  if (m.kind === 'gain') return { value: m.value ?? m.sincePct, label: 'total' }
  if (m.kind === 'hold') return { value: m.sincePct, label: `${m.value} days` }
  if (m.kind === 'sell' && m.result !== undefined) return { value: m.result, label: 'result' }
  return { value: m.sincePct, label: m.kind === 'sell' ? 'since sold' : 'since' }
}

export function Avatar({ who, size, ring }: { who?: Member; size: number; ring?: string }) {
  const c = usePalette()
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: ring ? 2 : 0, borderColor: ring, padding: ring ? 2 : 0 }}>
      <View style={{ flex: 1, borderRadius: size, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: size * 0.5 }}>{who?.avatar ?? '🙂'}</Text>
      </View>
    </View>
  )
}

/** one moment as a list row: who, what, how it has moved since; reactions under it */
export function MomentRow({ m, who, card, me, onOpen, onReact, last }: { m: Moment; who?: Member; card?: Card; me: string; onOpen: () => void; onReact: (e: string) => void; last?: boolean }) {
  const c = usePalette()
  const f = figure(m)
  const up = (f.value ?? 0) >= 0
  const reactions = Object.entries(m.reactions).filter(([, w]) => w.length)
  const tipped = m.tips.reduce((s, t) => s + t.usd, 0)
  return (
    <View style={{ paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Pressable onPress={onOpen} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
        <View>
          <Avatar who={who} size={46} />
          <View style={{ position: 'absolute', right: -4, bottom: -4, borderRadius: 13, borderWidth: 2, borderColor: c.card }}>
            <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={22} />
          </View>
        </View>
        <View style={{ flex: 1, marginLeft: 14, marginRight: 10 }}>
          <Text style={{ color: c.ink, fontSize: 16, lineHeight: 21, fontFamily: font.body }} numberOfLines={1}>
            <Text style={{ fontFamily: font.bodyBold }}>{who?.name}</Text> {verb(m)} <Text style={{ fontFamily: font.bodyBold }}>{m.token.symbol}</Text>
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
            <Ionicons name="shield-checkmark" size={12} color={c.muted} />
            <Text style={{ color: c.muted, fontSize: 13, fontFamily: font.body }}>{ago(m.at)} ago{m.kind === 'hold' ? `, ${m.value} days` : ''}</Text>
          </View>
        </View>
        {f.value !== null ? (
          <View style={{ alignItems: 'flex-end', minWidth: 66 }}>
            <Text style={[{ color: up ? c.good : c.bad, fontSize: 16, fontFamily: font.bodyBold }, num]}>{pct(f.value)}</Text>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 2, fontFamily: font.body }}>{f.label}</Text>
          </View>
        ) : null}
      </Pressable>
      {reactions.length || tipped ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, marginLeft: 60 }}>
          {reactions.map(([e, ws]) => {
            const mine = ws.includes(me)
            return (
              <Pressable key={e} onPress={() => onReact(e)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: mine ? c.primarySoft : c.chip }}>
                <Text style={{ fontSize: 13 }}>{e}</Text>
                <Text style={[{ color: mine ? c.primary : c.muted, fontSize: 12, fontFamily: font.bodyBold }, num]}>{ws.length}</Text>
              </Pressable>
            )
          })}
          {tipped ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: c.goodSoft }}>
              <Ionicons name="gift" size={11} color={c.good} />
              <Text style={[{ color: c.good, fontSize: 12, fontFamily: font.bodyBold }, num]}>${tipped}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
