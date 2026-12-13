import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { Image, Pressable, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { tick, usePop } from './motion'
import type { Card, Member, Moment } from '../lib/api'
import { ago, pct, price } from '../lib/format'
import { font, num, tokenColors, usePalette } from '../lib/theme'
import { PriceChart } from './PriceChart'
import { Sparkline } from './Sparkline'
import { Press } from './motion'

export function headline(m: Moment) {
  const s = m.token.symbol
  if (m.kind === 'buy') return { verb: 'bought', big: s }
  if (m.kind === 'sell') return { verb: 'sold', big: s }
  if (m.kind === 'gain') return { verb: `is up ${Math.round(m.value ?? m.sincePct ?? 0)}% on`, big: s }
  return { verb: `has held for ${m.value ?? 0} days`, big: s }
}

export function TokenLogo({ uri, symbol, size }: { uri: string | null; symbol: string; size: number }) {
  const [a, b] = tokenColors(symbol)
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff' }} />
  ) : (
    <LinearGradient colors={[a, b]} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.36 }}>{symbol.slice(0, 2)}</Text>
    </LinearGradient>
  )
}

/** the Locket-style card: friend, what they did, the coin, how it has moved since */
export function MomentCard({ m, who, card, width }: { m: Moment; who?: Member; card?: Card; width: number }) {
  const [a, b] = tokenColors(m.token.symbol)
  const h = headline(m)
  const height = Math.round(width * 1.02)
  const chart = card?.chart ?? []
  const up = (m.sincePct ?? 0) >= 0
  return (
    <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width, height, borderRadius: 30, overflow: 'hidden' }}>
      {/* the coin, big, half off the corner */}
      <View style={{ position: 'absolute', right: -width * 0.12, top: width * 0.1, opacity: 0.95 }}>
        <View style={{ padding: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' }}>
          <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={width * 0.46} />
        </View>
      </View>

      <View style={{ padding: 20, flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22 }}>{who?.avatar ?? '🙂'}</Text>
          </View>
          <View>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>{who?.name ?? 'Friend'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="shield-checkmark" size={12} color="rgba(255,255,255,0.9)" />
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' }}>Verified on-chain, {ago(m.at)} ago</Text>
            </View>
          </View>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', maxWidth: width * 0.62 }}>
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 20, fontWeight: '700' }}>{h.verb}</Text>
          <Text style={{ color: '#fff', fontSize: 58, fontWeight: '900', letterSpacing: -2, lineHeight: 62 }} numberOfLines={1} adjustsFontSizeToFit>{h.big}</Text>
          {m.sincePct !== null && m.kind !== 'gain' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, marginTop: 8 }}>
              <Ionicons name={up ? 'trending-up' : 'trending-down'} size={16} color="#fff" />
              <Text style={[{ color: '#fff', fontSize: 15, fontWeight: '800' }, num]}>{pct(m.sincePct)}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' }}>{m.kind === 'sell' ? 'since selling' : 'since then'}</Text>
            </View>
          ) : null}
        </View>

        <View style={{ height: height * 0.2 }} />
      </View>

      {chart.length > 2 ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <Sparkline values={chart} width={width} height={height * 0.24} color="#FFFFFF" labels={false} fillOpacity={0.3} stroke={2.5} />
        </View>
      ) : null}
    </LinearGradient>
  )
}

const QUICK = ['🔥', '🚀', '😂', '💀']
/** reactions and the two money buttons under a moment */
export function MomentActions({ m, me, onReact, onTip, onBuy }: { m: Moment; me: string; onReact: (e: string) => void; onTip: () => void; onBuy: () => void }) {
  const c = usePalette()
  const tipped = m.tips.reduce((s, t) => s + t.usd, 0)
  const emojis = [...new Set([...Object.keys(m.reactions).filter((e) => m.reactions[e].length), ...QUICK])].slice(0, 4)
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {emojis.map((e) => {
          const n = m.reactions[e]?.length ?? 0
          const mine = m.reactions[e]?.includes(me)
          return (
            <Reaction key={e} e={e} n={n} mine={!!mine} onReact={onReact} />
          )
        })}
        {tipped ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.goodSoft }}>
            <Ionicons name="gift" size={15} color={c.good} />
            <Text style={[{ color: c.good, fontWeight: '700', fontSize: 14 }, num]}>${tipped} tipped</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Press onPress={onTip} label="Tip one dollar" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 18 }}>
          <Ionicons name="gift-outline" size={18} color={c.good} />
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 15 }}>Tip $1</Text>
        </Press>
        <View style={{ flex: 1 }}>
          <Press onPress={onBuy} label={`Buy ${m.token.symbol} too`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.primary, borderRadius: 16, paddingVertical: 14 }}>
            <Ionicons name="flash" size={17} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Buy {m.token.symbol} too</Text>
          </Press>
        </View>
      </View>
    </View>
  )
}

/** compact live coin card used inside chat and pings: price, today's move, the last 24 hours */
export function CoinMini({ card, onColor }: { card: Card; onColor?: boolean }) {
  const c = usePalette()
  const n = card.chart.length
  const ch = card.change.h24 ?? (n > 24 ? (card.chart[n - 1] / card.chart[n - 25] - 1) * 100 : null)
  const tone = ch === null ? c.muted : ch >= 0 ? c.good : c.bad
  return (
    // a fixed minimum width: inside a chat bubble with no text there is nothing else to give the row its width
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 220, backgroundColor: onColor ? 'rgba(14,12,19,0.88)' : c.bg, borderRadius: 18, padding: 10, marginTop: 10 }}>
      <TokenLogo uri={card.image} symbol={card.symbol} size={34} />
      <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.heavy, color: c.ink, fontSize: 15 }}>${card.symbol}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.num, color: c.ink, fontSize: 13 }}>{price(card.priceUsd)} <Text style={{ color: tone }}>{ch === null ? '' : pct(ch)}</Text></Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {n > 2 ? <PriceChart values={card.chart} width={74} height={30} tail={25} /> : null}
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 9, color: c.muted, marginTop: 2 }}>CoinGecko</Text>
      </View>
    </View>
  )
}

function Reaction({ e, n, mine, onReact }: { e: string; n: number; mine: boolean; onReact: (e: string) => void }) {
  const c = usePalette()
  const { style, pop } = usePop()
  return (
    <Pressable onPress={() => { tick(); if (!mine) pop(); onReact(e) }} accessibilityLabel={`React ${e}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: mine ? c.primarySoft : c.card, borderWidth: 1.5, borderColor: mine ? c.primary : c.line }}>
      <Animated.Text style={[{ fontSize: 17 }, style]}>{e}</Animated.Text>
      {n ? <Text style={[{ color: mine ? c.primary : c.ink, fontWeight: '700', fontSize: 14 }, num]}>{n}</Text> : null}
    </Pressable>
  )
}
