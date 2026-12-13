import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useEffect, useState } from 'react'
import type { Member } from '../lib/api'
import { FriendShape } from '../components/Friend'
import { Press } from '../components/motion'
import { font, palette as c } from '../lib/theme'
import type { IconName } from '../components/ui'
import { SeekerBadge } from '../components/SeekerBadge'
import { TokenLogo } from '../components/MomentCard'
import type { Holding } from '../components/PaySheets'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={{ fontFamily: font.black, fontSize: 20, color: c.ink, marginBottom: 10 }}>{title}</Text>
      <View style={{ borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, paddingHorizontal: 16 }}>{children}</View>
    </View>
  )
}

function Toggle({ icon, label, note, value, onChange, last }: { icon: IconName; label: string; note: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={19} color={c.ink} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink }}>{label}</Text>
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 1 }}>{note}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: c.raised, true: c.good }} thumbColor="#fff" />
    </View>
  )
}

/** the Me tab: who you are, what friends can see, how loud pings are */
export function MeScreen({ wallet, name, photoUri, onPhoto, photoBusy, onSignOut, signOutLabel, showAmounts, setShowAmounts, askFirst, setAskFirst, chatOn, setChatOn, push, onTestPush, onFixPush, loudPings, setLoudPings, onWidgets, onRename, seeker, skr, coins, onSell, coinsError, onRetryCoins, feedMin = 0, setFeedMin, feedSells = true, setFeedSells, people = [], members = [], onShowPerson }: {
  wallet: string; name: string; photoUri?: string; onPhoto: () => void; photoBusy?: boolean; onSignOut: () => void; signOutLabel: string; showAmounts: boolean; setShowAmounts: (v: boolean) => void; askFirst: boolean; setAskFirst: (v: boolean) => void; chatOn: boolean; setChatOn: (v: boolean) => void; push: 'on' | 'denied' | 'unavailable' | 'demo' | null; onTestPush: (kind: 'ping' | 'chat') => void; onFixPush: () => void; loudPings: boolean; setLoudPings: (v: boolean) => void; onWidgets: () => void; onRename?: () => void; seeker?: boolean; skr?: string | null
  coins?: (Holding & { upPct: number | null })[] | null; onSell?: (h: Holding) => void; coinsError?: string | null; onRetryCoins?: () => void
  feedMin?: number; setFeedMin?: (v: number) => void; feedSells?: boolean; setFeedSells?: (v: boolean) => void; people?: { wallet: string; name: string; shown: boolean; member?: Member }[]; members?: Member[]; onShowPerson?: (wallet: string, show: boolean) => void
}) {
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 16 }}>
        <Press onPress={onPhoto} label={photoUri ? 'Change photo' : 'Add a photo'} to={0.92}>
          <FriendShape who={{ wallet, name: 'You', avatar: '', joinedAt: 0 }} members={[]} size={64} photoUri={photoUri} still />
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, borderWidth: 3, borderColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
            {photoBusy ? <ActivityIndicator size="small" color={c.bg} /> : <Ionicons name="camera" size={13} color={c.bg} />}
          </View>
        </Press>
        <View style={{ flex: 1 }}>
          <Pressable onPress={onRename} disabled={!onRename} accessibilityLabel="Change your name" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '100%' }}>
            <Text numberOfLines={1} style={{ fontFamily: font.black, fontSize: 22, color: c.ink, flexShrink: 1 }}>{name || 'You'}</Text>
            {onRename ? <Ionicons name="pencil" size={15} color={c.muted} /> : null}
          </Pressable>
          {seeker ? <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><SeekerBadge size="label" /></View> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.good }} />
            <Text numberOfLines={1} style={{ fontFamily: font.num, fontSize: 13, color: c.muted, flexShrink: 1 }}>{skr ? `${skr}  ` : ''}{wallet.slice(0, 4)}…{wallet.slice(-4)}</Text>
          </View>
        </View>
      </View>

      {/* what the wallet holds right now, from the chain; tap one to sell it */}
      {coins !== undefined ? (
        <Group title="Your coins">
          {coins === null ? <ActivityIndicator color={c.muted} style={{ paddingVertical: 18 }} />
            : !coins.length && coinsError ? (
              <Pressable onPress={onRetryCoins} style={{ paddingVertical: 16 }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted }}>Could not load your coins. {coinsError}</Text>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.ink, marginTop: 6 }}>Try again</Text>
              </Pressable>
            )
            : !coins.length ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted, paddingVertical: 16 }}>No coins in this wallet yet. Buy one from a friend's trade and it shows up here.</Text>
            : coins.map((k, i) => (
              <Pressable key={k.mint} onPress={() => onSell?.(k)} accessibilityLabel={`Sell ${k.symbol}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i === coins.length - 1 ? 0 : 1, borderColor: c.line, opacity: pressed ? 0.7 : 1 })}>
                <TokenLogo uri={k.image} symbol={k.symbol} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>${k.symbol}</Text>
                  <Text numberOfLines={1} style={{ fontFamily: font.num, fontSize: 12, color: c.muted }}>{k.amount >= 1e6 ? `${(k.amount / 1e6).toFixed(2)}M` : k.amount >= 1000 ? Math.round(k.amount).toLocaleString('en-US') : k.amount.toLocaleString('en-US', { maximumSignificantDigits: 4 })} {k.symbol}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.numBold, fontSize: 15, color: c.ink }}>{`$${(k.amount * k.priceUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</Text>
                  {k.upPct !== null ? <Text numberOfLines={1} style={{ fontFamily: font.num, fontSize: 12, color: k.upPct >= 0 ? c.good : c.bad }}>{k.upPct >= 0 ? '+' : '−'}{Math.abs(k.upPct).toFixed(1)}%</Text> : null}
                </View>
                <View style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c.raised, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: c.ink }}>Sell</Text>
                </View>
              </Pressable>
            ))}
          {coins?.some((k) => k.upPct !== null) ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, paddingBottom: 12 }}>Percent is since your average buy. Prices by CoinGecko.</Text> : null}
        </Group>
      ) : null}

      <Group title="Privacy">
        <Toggle icon="eye-off-outline" label="Show amounts to friends" note="Off: friends see percentages only" value={showAmounts} onChange={setShowAmounts} />
        <Toggle icon="hand-left-outline" label="Ask before sharing a trade" note={askFirst ? 'Nothing is posted until you tap Share' : 'New trades post to your clique on their own'} value={askFirst} onChange={setAskFirst} last />
      </Group>

      {/* what the feed shows you: your own trades always show */}
      {setFeedMin ? (
        <Group title="Your feed">
          <View style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink }}>Smallest trade to show</Text>
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 1 }}>Smaller trades from friends stay out of your feed and don't buzz your phone</Text>
            <MinAmount value={feedMin} onChange={(v) => setFeedMin(v)} />
          </View>
          <Toggle icon="trending-down-outline" label="Show sells" note={feedSells ? 'Buys and sells both show' : 'Only buys show'} value={feedSells} onChange={(v) => setFeedSells?.(v)} last={!people.length} />
          {people.length ? (
            <View style={{ paddingTop: 14 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink }}>Whose trades to show</Text>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 1 }}>Turned off: their trades stay out of your feed. Chat and pings still come through</Text>
              {people.map((p, i) => (
                <View key={p.wallet} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: i === people.length - 1 ? 0 : 1, borderColor: c.line }}>
                  {p.member ? <FriendShape who={p.member} members={members} size={32} /> : <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.raised }} />}
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 15, color: p.shown ? c.ink : c.muted }}>{p.name}</Text>
                  <Switch value={p.shown} onValueChange={(v) => onShowPerson?.(p.wallet, v)} trackColor={{ false: c.raised, true: c.good }} thumbColor="#fff" />
                </View>
              ))}
              <View style={{ height: 6 }} />
            </View>
          ) : null}
        </Group>
      ) : null}

      <Group title="Notifications">
        {push === 'denied' || push === 'unavailable' ? (
          <Pressable onPress={onFixPush} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.line }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.pingSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="notifications-off-outline" size={19} color={c.ping} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink }}>{push === 'denied' ? 'Notifications are off' : 'Notifications are not ready'}</Text>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 1 }}>{push === 'denied' ? 'Tap to allow them in Android settings' : 'Tap to try again'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.muted} />
          </Pressable>
        ) : null}
        <Toggle icon="chatbubbles-outline" label="Chat messages" note={chatOn ? 'A normal notification for each message' : 'Chat is muted. Pings still come through'} value={chatOn} onChange={setChatOn} />
        <Toggle icon="megaphone-outline" label="Loud pings" note={loudPings ? 'Rings for about 8 seconds, louder than chat' : 'Pings arrive as normal notifications'} value={loudPings} onChange={setLoudPings} last={push !== 'on'} />
        {push === 'on' ? (
          <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 14 }}>
            <Press onPress={() => onTestPush('ping')} style={{ flex: 1, height: 42, borderRadius: 21, backgroundColor: c.pingSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.ping, paddingHorizontal: 12 }}>Test ping</Text>
            </Press>
            <Press onPress={() => onTestPush('chat')} style={{ flex: 1, height: 42, borderRadius: 21, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.ink, paddingHorizontal: 12 }}>Test message</Text>
            </Press>
          </View>
        ) : null}
      </Group>

      <Pressable onPress={onWidgets} style={({ pressed }) => ({ marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 16, opacity: pressed ? 0.8 : 1 })}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="apps-outline" size={19} color={c.ink} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink }}>Home screen widgets</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>See your clique without opening the app</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Pressable>

      <Pressable onPress={onSignOut} style={({ pressed }) => ({ marginTop: 22, alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 18, opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.muted }}>{signOutLabel}</Text>
      </Pressable>
    </ScrollView>
  )
}

/** the smallest friend's trade to show: a few quick picks, or any amount typed in */
function MinAmount({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const picks = [0, 10, 100]
  const custom = !picks.includes(value)
  const [typing, setTyping] = useState<string | null>(custom ? String(value) : null)
  useEffect(() => { if (!picks.includes(value)) setTyping((t) => t ?? String(value)) }, [value])
  const commit = (t: string) => { const v = Number(t.replace(',', '.')); if (isFinite(v) && v >= 0 && v <= 1e6) onChange(Math.round(v * 100) / 100) }
  const own = typing !== null
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {picks.map((v) => {
          const on = !own && value === v
          return (
            <Pressable key={v} onPress={() => { setTyping(null); onChange(v) }} accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : c.raised }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: on ? c.bg : c.ink }}>{v === 0 ? 'Any' : `$${v}`}</Text>
            </Pressable>
          )
        })}
        <Pressable onPress={() => setTyping((t) => t ?? (custom ? String(value) : ''))} accessibilityState={{ selected: own }}
          style={{ flex: 1.2, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: own ? c.ink : c.raised }}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: own ? c.bg : c.ink }}>Custom</Text>
        </Pressable>
      </View>
      {own ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, height: 46, borderRadius: 23, backgroundColor: c.raised, paddingHorizontal: 18 }}>
          <Text style={{ fontFamily: font.numBold, fontSize: 17, color: c.muted }}>$</Text>
          <TextInput value={typing ?? ''} autoFocus={!custom} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={c.muted} maxLength={8}
            onChangeText={(t) => setTyping(t.replace(/[^0-9.,]/g, ''))} onEndEditing={(e) => commit(e.nativeEvent.text)} onSubmitEditing={(e) => commit(e.nativeEvent.text)}
            style={{ flex: 1, minWidth: 0, marginLeft: 6, fontFamily: font.numBold, fontSize: 17, color: c.ink }} />
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted }}>and up</Text>
        </View>
      ) : null}
    </View>
  )
}
