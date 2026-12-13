// A friend's page: who they are, how their calls are doing, and every trade they've shared with this clique.
// Only shared trades appear here; what someone keeps to themselves stays private.
import { Ionicons } from '@expo/vector-icons'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from 'react-native'
import { ME, type Member } from '../lib/api'
import { score, weekBoard, type M } from '../lib/clique'
import { ago, pct, short } from '../lib/format'
import { font, palette as c } from '../lib/theme'
import { SeekerBadge } from './SeekerBadge'
import { FriendShape, friendLook } from './Friend'
import { headline, TokenLogo } from './MomentCard'
import { Appear, tick } from './motion'

export function FriendSheet({ wallet, members, moments, mutes, cliqueName, admin, onClose, onMute, onTip, onBuy, onOpenMe, onRemove, hidden = [], onHide }: {
  wallet: string | null; members: Member[]; moments: M[]; mutes: string[]; cliqueName: string; admin?: string
  hidden?: string[]; onHide?: (wallet: string, on: boolean) => void
  onClose: () => void; onMute: (wallet: string, on: boolean) => void; onTip: (m: M) => void; onBuy: (m: M) => void; onOpenMe: () => void
  onRemove?: (wallet: string) => Promise<string | null>
}) {
  const { height } = useWindowDimensions()
  const [removing, setRemoving] = useState<'ask' | 'busy' | null>(null)
  const [removeErr, setRemoveErr] = useState<string | null>(null)
  // a half-finished "Remove?" never carries over to the next friend you open
  useEffect(() => { setRemoving(null); setRemoveErr(null) }, [wallet])
  const who = members.find((m) => m.wallet === wallet)
  const mine = useMemo(() => moments.filter((m) => m.wallet === wallet).sort((a, b) => b.at - a.at), [moments, wallet])
  const week = useMemo(() => (wallet ? weekBoard(members, moments) : []), [members, moments, wallet])
  if (!wallet || !who) return null

  const me = wallet === ME
  const rank = week.findIndex((r) => r.wallet === wallet)
  const row = week[rank]
  const scored = mine.filter((m) => score(m) !== null)
  const best = scored.length ? scored.reduce((a, b) => ((score(b) ?? -1e9) > (score(a) ?? -1e9) ? b : a)) : null
  const wins = scored.filter((m) => (score(m) ?? 0) > 0).length
  const tips = mine.reduce((s, m) => s + m.tips.reduce((t, x) => t + x.usd, 0), 0)
  const muted = mutes.includes(wallet)
  const color = friendLook(who, members).color

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <Appear ms={260} rise={60} style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: height * 0.88 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginTop: 10 }} />
            <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 40 }}>
              {/* who */}
              <View style={{ alignItems: 'center' }}>
                <FriendShape who={who} members={members} size={84} still />
                <Text style={{ fontFamily: font.black, fontSize: 28, color: c.ink, marginTop: 12, letterSpacing: -0.5 }}>{me ? 'You' : who.name}</Text>
                {who.seeker ? <View style={{ marginTop: 6 }}><SeekerBadge size="label" /></View> : null}
                <Pressable onPress={() => Linking.openURL(`https://solscan.io/account/${wallet}`).catch(() => {})} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, paddingVertical: 4 }} accessibilityLabel="Open wallet on Solscan">
                  {/* a .skr name next to the address, never instead of it: the address is the part anyone can check */}
                  {who.skr ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.ink }}>{who.skr}</Text> : null}
                  <Text style={{ fontFamily: font.mono, fontSize: 14, color: c.muted }}>{short(wallet)}</Text>
                  <Ionicons name="open-outline" size={14} color={c.muted} />
                </Pressable>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 2 }}>
                  {admin === wallet ? 'Admin of ' : 'In '}{cliqueName}{who.joinedAt ? ` since ${new Date(who.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}
                </Text>
              </View>

              {/* how their calls are doing */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
                <Stat label="This week" value={row && row.top ? pct(row.pct) : '–'} tone={row && row.top ? (row.pct >= 0 ? c.good : c.bad) : c.ink} sub={row && row.top && rank >= 0 ? `#${rank + 1} of ${members.length}` : 'no calls yet'} />
                <Stat label="Best call" value={best ? pct(score(best)!, 0) : '–'} tone={best && (score(best) ?? 0) >= 0 ? c.good : c.ink} sub={best ? best.token.symbol : 'nothing shared'} />
                <Stat label="Hit rate" value={scored.length ? `${Math.round((wins / scored.length) * 100)}%` : '–'} sub={`${mine.length} shared${tips ? ` · $${tips} tips` : ''}`} />
              </View>

              {me ? (
                <Pressable onPress={() => { onClose(); onOpenMe() }} style={{ marginTop: 16, height: 48, borderRadius: 24, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink }}>Edit your profile</Text>
                </Pressable>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 14, borderRadius: 18, backgroundColor: c.raised }}>
                  <Ionicons name={muted ? 'notifications-off-outline' : 'megaphone-outline'} size={20} color={muted ? c.muted : c.ping} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>Loud pings from {who.name}</Text>
                    <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 1 }}>{muted ? 'Muted. Their messages still arrive' : 'On. Their /ping rings your phone'}</Text>
                  </View>
                  <Switch value={!muted} onValueChange={(v) => { tick(); onMute(wallet, !v) }} trackColor={{ true: c.good, false: c.line }} thumbColor="#fff" />
                </View>
              )}
              {!me && onHide ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 14, borderRadius: 18, backgroundColor: c.raised }}>
                  <Ionicons name={hidden.includes(wallet) ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>{who.name}'s trades in your feed</Text>
                    <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 1 }}>{hidden.includes(wallet) ? 'Hidden. Chat and pings still come through' : 'Shown'}</Text>
                  </View>
                  <Switch value={!hidden.includes(wallet)} onValueChange={(v) => { tick(); onHide(wallet, !v) }} trackColor={{ true: c.good, false: c.line }} thumbColor="#fff" />
                </View>
              ) : null}

              {/* everything they've shared, newest first */}
              <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.ink, marginTop: 24, marginBottom: 6 }}>{me ? 'What you shared' : `What ${who.name} shared`}</Text>
              {mine.length ? mine.map((m) => {
                const h = headline(m), s = score(m)
                return (
                  <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.line }}>
                    <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }} numberOfLines={1}>${h.big}</Text>
                      <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 1 }} numberOfLines={1}>{h.verb[0].toUpperCase() + h.verb.slice(1)} {ago(m.at)} ago{m.usd && who && m.usd > 0 ? ` · $${Math.round(m.usd)}` : ''}{m.tips.length ? ` · ${m.tips.length} tip${m.tips.length > 1 ? 's' : ''}` : ''}</Text>
                    </View>
                    {s !== null ? <Text style={{ fontFamily: font.mono, fontSize: 15, color: s >= 0 ? c.good : c.bad }}>{pct(s)}</Text> : null}
                    {!me ? (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Mini label="Tip" onPress={() => onTip(m)} />
                        {m.kind !== 'sell' ? <Mini label="Buy" onPress={() => onBuy(m)} strong color={color} /> : null}
                      </View>
                    ) : null}
                  </View>
                )
              }) : (
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, marginTop: 6, lineHeight: 21 }}>
                  {me ? 'Nothing yet. Share a trade from your Moments and it shows up here.' : `${who.name} hasn't shared a trade yet. Their own wallet stays private until they share.`}
                </Text>
              )}
              {/* the admin can take someone out; they can't rejoin with the old invite */}
              {!me && onRemove && admin === ME ? (
                removing ? (
                  <View style={{ marginTop: 24, padding: 14, borderRadius: 18, backgroundColor: c.raised }}>
                    <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>Remove {who.name} from {cliqueName}?</Text>
                    <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 4, lineHeight: 18 }}>They stop seeing the clique right away and can't join again with the invite code.</Text>
                    {removeErr ? <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: c.bad, marginTop: 8 }}>{removeErr}</Text> : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <Pressable onPress={() => { setRemoving(null); setRemoveErr(null) }} disabled={removing === 'busy'} style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink }}>Keep</Text>
                      </Pressable>
                      <Pressable onPress={async () => { setRemoving('busy'); setRemoveErr(null); const e = await onRemove(wallet); if (e) { setRemoveErr(e); setRemoving('ask') } else { setRemoving(null); onClose() } }} disabled={removing === 'busy'}
                        style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: c.bad, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
                        {removing === 'busy' ? <ActivityIndicator color="#fff" /> : null}
                        <Text style={{ fontFamily: font.heavy, fontSize: 15, color: '#fff' }}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable onPress={() => setRemoving('ask')} style={{ alignSelf: 'center', marginTop: 20, paddingVertical: 10, paddingHorizontal: 16 }}>
                    <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.bad }}>Remove from clique</Text>
                  </Pressable>
                )
              ) : null}
            </ScrollView>
          </Pressable>
        </Appear>
      </Pressable>
    </Modal>
  )
}

function Stat({ label, value, sub, tone = c.ink }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <View style={{ flex: 1, padding: 12, borderRadius: 18, backgroundColor: c.raised }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 12, color: c.muted }}>{label}</Text>
      <Text style={{ fontFamily: font.mono, fontSize: 20, color: tone, marginTop: 4 }} numberOfLines={1}>{value}</Text>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 11, color: c.muted, marginTop: 2 }} numberOfLines={1}>{sub}</Text>
    </View>
  )
}

function Mini({ label, onPress, strong, color }: { label: string; onPress: () => void; strong?: boolean; color?: string }) {
  return (
    <Pressable onPress={() => { tick(); onPress() }} accessibilityLabel={label} style={({ pressed }) => ({ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: strong ? c.ink : c.card, borderWidth: strong ? 0 : 1.5, borderColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ fontFamily: font.heavy, fontSize: 13, color: strong ? c.bg : c.ink }}>{label}</Text>
    </Pressable>
  )
}
