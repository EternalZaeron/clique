import { Ionicons } from '@expo/vector-icons'
import { useEffect, useRef, useState } from 'react'
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import type { Card, Circle, Gif, Member, Message, Moment } from '../lib/api'
import { Image } from 'expo-image'
import { KeyboardSpace } from '../components/ui'
import { GifPicker } from '../components/GifPicker'
import { ME } from '../lib/api'
import { font, palette as c } from '../lib/theme'
import { FriendShape, friendLook } from '../components/Friend'
import { CoinMini, TokenLogo } from '../components/MomentCard'
import { figure, verb } from '../components/MomentRow'
import { ago, pct, price } from '../lib/format'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { Easing, FadeInDown } from 'react-native-reanimated'
import { thud, Appear, tick } from '../components/motion'

// the floating menu: 48 tall + 8 padding top and bottom + 14 gap, above the system gesture bar
const NAV = 48 + 16 + 14 + 10

export function ChatScreen({ circle, messages: all, cards, moments = [], onSend }: { circle: Circle; messages: Message[]; cards: Record<string, Card>; moments?: Moment[]; onSend: (text: string, gif?: Gif) => Promise<string | null> | void }) {
  const [text, setText] = useState('')
  const members = circle.members
  // trades used to drop into the chat on their own; now only the ones someone posts on purpose show here
  const messages = all.filter((m) => m.kind !== 'moment' || m.posted)
  // someone who has left keeps their name on old messages, with a plain grey avatar
  const who = (w: string): Member | undefined => members.find((m) => m.wallet === w) ?? (circle.former?.[w] ? { wallet: w, name: circle.former[w], avatar: '', joinedAt: 0 } : w ? { wallet: w, name: 'Someone who left', avatar: '', joinedAt: 0 } : undefined)
  const isPing = /^\/ping\b/i.test(text)
  const [err, setErr] = useState<string | null>(null)
  const insets = useSafeAreaInsets()
  const scroll = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null)
  // messages already there when the chat opens appear at once; new ones slide in
  const seen = useRef(new Set(messages.map((m) => m.id)))
  // a message animates in once; after that it is an ordinary view, so later re-renders can't restart or misplace it
  useEffect(() => { const t = setTimeout(() => { for (const m of messages) seen.current.add(m.id) }, 400); return () => clearTimeout(t) }, [messages])
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false))
    return () => { a.remove(); b.remove() }
  }, [])
  const [gifs, setGifs] = useState(false)
  const sendGif = async (g: Gif) => {
    setGifs(false)
    // let the picker finish closing first: a message appearing mid-close gets mis-laid out on web
    await new Promise((r) => setTimeout(r, 280))
    const t = isPing ? text.trim() : ''
    if (isPing) thud(); else tick()
    if (isPing) setText('')
    setErr(null)
    const e = await onSend(t, g)
    if (e) { setErr(e); if (t) setText(t) }
  }
  const send = async () => {
    const t = text.trim()
    if (!t) return
    if (/^\/ping\b/i.test(t)) thud(); else tick()
    setText(''); setErr(null)
    const e = await onSend(t)
    if (e) { setErr(e); setText(t) }
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll as never} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 16, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 12 }}>
        {messages.map((m, i) => (
          <Appear key={m.id} off={seen.current.has(m.id)}>
          {(() => {
          const u = who(m.wallet), mine = m.wallet === ME
          const card = m.token ? cards[m.token] : undefined
          const trade = m.momentId ? moments.find((x) => x.id === m.momentId) : undefined
          const prev = messages[i - 1]
          const first = !prev || prev.wallet !== m.wallet || prev.kind !== m.kind
          if (m.kind === 'tip' || m.kind === 'join') {
            return (
              <View key={m.id} style={{ alignSelf: 'center', maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: m.kind === 'tip' ? c.goodSoft : c.card, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 }}>
                {/* a line from the clique itself: a tip, someone joining or leaving, or a held coin moving hard */}
                <Ionicons name={m.kind === 'tip' ? 'gift' : m.token ? (/ down /.test(m.text) ? 'trending-down' : 'trending-up') : / left| removed/.test(m.text ?? '') ? 'person-remove' : 'person-add'} size={13} color={m.kind === 'tip' ? c.good : m.token ? (/ down /.test(m.text) ? c.bad : c.good) : c.muted} />
                <Text style={{ fontFamily: font.bodyBold, color: m.kind === 'tip' ? c.good : c.muted, fontSize: 13, flexShrink: 1 }}>{m.text}</Text>
              </View>
            )
          }
          if (m.kind === 'ping') {
            return (
              <View key={m.id} style={{ backgroundColor: c.ping, borderRadius: 26, padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <FriendShape who={u} members={members} size={34} />
                  <Text style={{ fontFamily: font.heavy, color: '#fff', fontSize: 15, flex: 1 }}>{u?.name} pinged everyone</Text>
                  <Ionicons name="megaphone" size={20} color="#fff" />
                </View>
                {m.text ? <Text style={{ fontFamily: font.heavy, color: '#fff', fontSize: 19, marginTop: 10, lineHeight: 24 }}>{m.text}</Text> : null}
                {m.gif ? <GifView g={m.gif} style={{ marginTop: 10 }} /> : null}
                {card ? <CoinMini card={card} onColor /> : null}
                <Text style={{ fontFamily: font.bodyMedium, color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 8 }}>{ago(m.at)} ago</Text>
              </View>
            )
          }
          return (
            <View key={m.id} style={{ flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 8, marginTop: first ? 0 : -6 }}>
              {!mine ? (first ? <FriendShape who={u} members={members} size={30} /> : <View style={{ width: 30 }} />) : null}
              <View style={{ maxWidth: card ? '92%' : '78%', backgroundColor: mine ? '#3A2F5E' : c.card, borderRadius: 22, borderBottomLeftRadius: mine ? 22 : 8, borderBottomRightRadius: mine ? 8 : 22, paddingVertical: m.gif && !m.text ? 4 : 10, paddingHorizontal: m.gif && !m.text ? 4 : 14 }}>
                {!mine && first ? <Text style={{ fontFamily: font.heavy, color: friendLook(u, members).color, fontSize: 13, marginBottom: 2 }}>{u?.name}{m.kind === 'moment' ? ' shared a moment' : ''}</Text> : null}
                {m.text ? <Text style={{ fontFamily: font.bodyMedium, color: c.ink, fontSize: 16, lineHeight: 21 }}>{m.text}</Text> : null}
                {m.gif ? <GifView g={m.gif} style={{ marginTop: m.text ? 8 : 0, borderBottomLeftRadius: mine ? 18 : 6, borderBottomRightRadius: mine ? 6 : 18 }} /> : null}
                {m.kind === 'moment' && !trade && !m.text ? <Text style={{ fontFamily: font.bodyMedium, color: c.muted, fontSize: 14 }}>shared a trade{card ? ` in $${card.symbol}` : ''}</Text> : null}
                {m.kind === 'moment' && trade ? <TradeMini m={trade} who={trade.wallet === ME ? 'You' : who(trade.wallet)?.name ?? 'A friend'} /> : card ? <CoinMini card={card} /> : null}
              </View>
            </View>
          )
        })()}
          </Appear>
        ))}
      </ScrollView>

      {/* composer: the megaphone (or typing /ping) turns the message into a loud alert */}
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: typing ? 10 : NAV + insets.bottom, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        {err ? <Text style={{ fontFamily: font.bodyBold, color: c.bad, fontSize: 13, marginBottom: 8, marginLeft: 6 }}>{err}</Text> : null}
        {isPing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, marginLeft: 6 }}>
            <Ionicons name="megaphone" size={14} color={c.ping} />
            <Text style={{ fontFamily: font.bodyBold, color: c.ping, fontSize: 13 }}>{members.length > 1 ? `Loud alert to all ${members.length - 1} ${members.length === 2 ? 'friend' : 'friends'}. You have 3 a day.` : 'Nobody to ping yet. Invite friends first.'}</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, borderRadius: 30, backgroundColor: c.card, borderWidth: 1.5, borderColor: isPing ? c.ping : c.line }}>
          <Pressable onPress={() => { tick(); setText(isPing ? text.replace(/^\/ping\s*/i, '') : `/ping ${text}`) }} accessibilityLabel="Ping everyone" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: isPing ? c.ping : c.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="megaphone" size={19} color={isPing ? '#fff' : c.ping} />
          </Pressable>
          <Pressable onPress={() => { tick(); setGifs(true) }} accessibilityLabel="Send a GIF" style={{ height: 44, paddingHorizontal: 10, borderRadius: 22, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.black, fontSize: 13, color: c.ink, letterSpacing: 0.5 }}>GIF</Text>
          </Pressable>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={send} placeholder="Message your clique" placeholderTextColor={c.muted} style={{ flex: 1, minWidth: 0, fontFamily: font.bodyMedium, height: 44, color: c.ink, fontSize: 16 }} />
          <Pressable onPress={send} accessibilityLabel="Send" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? c.ink : c.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-up" size={20} color={text.trim() ? c.bg : c.muted} />
          </Pressable>
        </View>
      </View>
      <KeyboardSpace />
      <GifPicker visible={gifs} onClose={() => setGifs(false)} onPick={sendGif} />
    </View>
  )
}

/** a GIF at its own shape, never wider than a chat bubble. The frame holds the size, so the bubble can't collapse under it */
function GifView({ g, style }: { g: Gif; style?: object }) {
  const w = Math.min(240, g.w * 1.2), h = (w * g.h) / g.w
  return (
    <View style={[{ width: w, height: h, borderRadius: 18, overflow: 'hidden', backgroundColor: c.raised }, style]}>
      <Image source={{ uri: g.url }} autoplay contentFit="cover" style={{ width: w, height: h }} />
    </View>
  )
}

/** a shared trade in the chat: what they did, how much, and how it went */
function TradeMini({ m, who }: { m: Moment; who: string }) {
  const f = figure(m)
  const v = f.value
  // a sell is judged by its result; without one, a drop after selling is the good outcome
  const good = v === null ? null : m.kind === 'sell' && m.result === undefined ? v <= 0 : v >= 0
  const label = m.kind === 'sell' ? (m.result !== undefined ? 'result' : 'since sold') : 'since'
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 220, backgroundColor: c.bg, borderRadius: 18, padding: 10, marginTop: 6 }}>
      <TokenLogo uri={m.token.image} symbol={m.token.symbol} size={34} />
      <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.heavy, color: c.ink, fontSize: 15 }}>{who} {verb(m)} ${m.token.symbol}</Text>
        <Text numberOfLines={1} style={{ fontFamily: font.num, color: c.muted, fontSize: 13 }}>{m.usd ? `$${m.usd.toFixed(2)} at ` : 'at '}{m.priceUsd ? price(m.priceUsd) : '—'}</Text>
      </View>
      {v !== null ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: font.numBold, fontSize: 16, color: good ? c.good : c.bad }}>{pct(v)}</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 11, color: c.muted }}>{label}</Text>
        </View>
      ) : null}
    </View>
  )
}
