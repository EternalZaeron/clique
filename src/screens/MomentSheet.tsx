import { Ionicons } from '@expo/vector-icons'
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native'
import type { Card, Member, Moment } from '../lib/api'
import { ME } from '../lib/api'
import { ago, pct, price, usd } from '../lib/format'
import { EarlyTag } from '../components/EarlyTag'
import { font, palette as c } from '../lib/theme'
import { Aura } from '../components/brand'
import { FriendShape, friendLook } from '../components/Friend'
import { TokenLogo } from '../components/MomentCard'
import { figure, verb } from '../components/MomentRow'
import { PriceChart, hoursAgo } from '../components/PriceChart'

/** your own moments read "You bought", everyone else's by their name */
const nameOf = (m: { wallet: string }, who?: { name: string }) => (m.wallet === ME ? 'You' : who?.name ?? 'A friend')

type M = Moment & { card: Card }
const EMOJI = ['❤️', '🔥', '🚀', '😂', '👀', '💀']
const tone = (v: number) => (v >= 0 ? c.good : c.bad)

/** a moment opened up: the coin's chart with the friend's entry, the market numbers, and what you can do */
export function MomentSheet({ m, who, members = [], onClose, onReact, onTip, onBuy, onSell, onPost }: { m: M | null; who?: Member; members?: Member[]; onClose: () => void; onReact: (e: string) => void; onTip: () => void; onBuy: () => void; onSell?: () => void; onPost?: () => void }) {
  const { width } = useWindowDimensions()
  const w = Math.min(width, 560) - 40
  if (!m) return null
  const v = figure(m).value
  const { color } = friendLook(who, members)
  const n = m.card.chart.length
  const d24 = m.card.change.h24 ?? (n > 24 ? (m.card.chart[n - 1] / m.card.chart[n - 25] - 1) * 100 : null)
  const did = m.kind === 'sell' ? 'sold' : 'bought'
  const stats: [string, string, string?][] = [
    ['24h', d24 === null ? '—' : pct(d24), d24 === null ? undefined : tone(d24)],
    ['DEX volume', m.card.volume24hUsd ? usd(m.card.volume24hUsd) : '—'],
    ['Liquidity', m.card.liquidityUsd ? usd(m.card.liquidityUsd) : '—'],
  ]
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingBottom: 34, maxWidth: 560, width: '100%', alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
          <Aura size={360} color={color} intensity={0.28} style={{ left: -160, top: -190 }} />
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.raised, alignSelf: 'center', marginBottom: 18 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <FriendShape who={who} members={members} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.heavy, color: c.ink, fontSize: 17 }}>{nameOf(m, who)} {verb(m)} ${m.token.symbol}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <Ionicons name="shield-checkmark" size={13} color={c.good} />
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>Verified on Solana, {ago(m.at)} ago</Text>
              </View>
            </View>
            <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={42} />
          </View>
          <EarlyTag m={m} />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }}>
            <View>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{m.token.name}</Text>
              <Text style={{ fontFamily: font.numBold, fontSize: 28, color: c.ink, letterSpacing: -0.5 }}>{price(m.card.priceUsd)}</Text>
            </View>
            {v !== null ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>{m.kind === 'sell' && m.result !== undefined ? (m.wallet === ME ? 'Your result' : `${nameOf(m, who)}'s result`) : `${m.kind === 'sell' ? 'Price since' : 'Since'} ${m.wallet === ME ? 'you' : nameOf(m, who)} ${did}`}</Text>
                <Text style={{ fontFamily: font.numBold, fontSize: 28, color: tone(m.kind === 'sell' && m.result === undefined ? -v : v), letterSpacing: -0.5 }}>{pct(v)}</Text>
              </View>
            ) : null}
          </View>

          {n > 2 ? (
            <View style={{ marginTop: 14 }}>
              <PriceChart values={m.card.chart} width={w} height={130} at={hoursAgo(m.at, n)} color={color} label={`${nameOf(m, who)} ${did}`} />
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 8 }}>Last 48 hours, prices by CoinGecko</Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {stats.map(([k, val, col]) => (
              <View key={k} style={{ flex: 1, borderRadius: 18, backgroundColor: c.raised, padding: 10 }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted }}>{k}</Text>
                <Text style={{ fontFamily: font.num, fontSize: 15, color: col ?? c.ink, marginTop: 2 }}>{val}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 }}>
            {EMOJI.map((e) => {
              const mine = m.reactions[e]?.includes(ME)
              const count = m.reactions[e]?.length ?? 0
              return (
                <Pressable key={e} onPress={() => onReact(e)} accessibilityLabel={`React ${e}`} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? c.primarySoft : c.raised, borderWidth: mine ? 1.5 : 0, borderColor: c.violet }}>
                  <Text style={{ fontSize: 21 }}>{e}</Text>
                  {count ? <Text style={{ position: 'absolute', right: -2, top: -4, fontFamily: font.numBold, fontSize: 11, color: c.ink, backgroundColor: c.bg, borderRadius: 8, paddingHorizontal: 4, overflow: 'hidden' }}>{count}</Text> : null}
                </Pressable>
              )
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            {m.wallet === ME && onSell ? (
              <Pressable onPress={onSell} style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>Sell</Text>
              </Pressable>
            ) : null}
            {m.wallet !== ME ? <Pressable onPress={onTip} style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="gift-outline" size={18} color={c.ink} />
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>{m.tips.some((t) => t.from === ME) ? 'Tip $1 more' : 'Tip $1'}</Text>
            </Pressable> : null}
            {onPost ? (
              <Pressable onPress={onPost} accessibilityLabel="Send to chat" style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={c.ink} />
              </Pressable>
            ) : null}
            <Pressable onPress={onBuy} style={({ pressed }) => ({ flex: 1.4, height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.bg }}>Buy ${m.token.symbol}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
