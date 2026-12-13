import { Ionicons } from '@expo/vector-icons'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useRef, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { ActivityIndicator, Alert, AppState, Keyboard, Linking, Platform, Pressable, Share, Text, View } from 'react-native'
import { TabBar } from '../components/TabBar'
import { SafeAreaView } from 'react-native-safe-area-context'
import { type Moment, api, DEMO_ME, ME, photoUrl, setMe, type Card } from '../lib/api'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { holdings as holdingsOf, useClique, weekBoard } from '../lib/clique'
import { errorText, useSession } from '../lib/session'
import { font, palette as c } from '../lib/theme'
import { HomeScreen } from '../screens/Home'
import { ChatScreen } from '../screens/Chat'
import { MeScreen } from '../screens/Me'
import { CircleScreen } from '../screens/CircleScreen'
import { HomeScreenPreview } from '../screens/HomeScreenPreview'
import { StartClique, Welcome } from '../screens/Welcome'
import { refreshWidgets } from '../widgets/task'
import { Appear } from '../components/motion'
import { BuySheet, SellSheet, TipSheet, type Holding } from '../components/PaySheets'
import { usePay } from '../lib/pay'
import { NameSheet } from '../components/NameSheet'
import { onPendingInvite, takePendingInvite } from '../lib/invite'
import { InviteSheet } from '../components/InviteSheet'
import { CliqueSheet } from '../components/CliqueSheet'
import { FriendSheet } from '../components/FriendSheet'
import { OpenFriend } from '../components/Friend'
import { onNotificationTap, registerForPush, setOnScreen, type PushState } from '../lib/notify'
import { requestPinWidget } from 'react-native-android-widget'
import { Para, Sheet, type IconName } from '../components/ui'

type Tab = 'feed' | 'chat' | 'circle' | 'me'
const TABS: { id: Tab; label: string; icon: IconName; iconOn: IconName }[] = [
  { id: 'feed', label: 'Moments', icon: 'sparkles-outline', iconOn: 'sparkles' },
  { id: 'chat', label: 'Chat', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  { id: 'circle', label: 'Week', icon: 'trophy-outline', iconOn: 'trophy' },
  { id: 'me', label: 'Me', icon: 'person-outline', iconOn: 'person' },
]
const query = () => (typeof window !== 'undefined' && window.location ? new URLSearchParams(window.location.search) : new URLSearchParams())
const web = Platform.OS === 'web'

export default function App() {
  const { session, ready, busy, signIn, signOut } = useSession()
  // the web preview always shows the demo; on the phone the demo is opt-in from the welcome screen
  const [demoChosen, setDemoChosen] = useState(web)
  // signed in but with no clique yet, you can still look around the demo; your sign-in stays
  const [peek, setPeek] = useState(false)
  const mode = session && !peek ? 'live' : demoChosen || peek ? 'demo' : 'off'
  const openDemo = () => { setMe(DEMO_ME); setPeek(true) }
  const closeDemo = () => { if (session) setMe(session.wallet); setPeek(false); setTab('feed') }
  const { data, circles, inbox, error, empty, reload, react, send, share, skip, post, notice, clearNotice, noteTip, choose, mute, drop } = useClique(mode)
  useEffect(() => { if (notice) { setSheet({ title: 'That did not go through', body: notice }); clearNotice() } }, [notice])
  const [signInError, setSignInError] = useState<string | null>(null)
  const [profileName, setProfileName] = useState('')
  const [photo, setPhoto] = useState(0)
  const [photoBusy, setPhotoBusy] = useState(false)

  const [tab, setTab] = useState<Tab>('feed')
  const [home, setHome] = useState(false)
  const [sheet, setSheet] = useState<null | { title: string; body: string }>(null)
  // an invite link joins as soon as there is a session; before sign-in it waits
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const reloadRef = useRef(reload); reloadRef.current = reload
  const liveChoose = useRef(choose); liveChoose.current = choose
  useEffect(() => onPendingInvite(setInviteCode), [])
  useEffect(() => {
    if (!session || !inviteCode) return
    const code = takePendingInvite(); setInviteCode(null)
    if (!code) return
    if (peek) { setMe(session.wallet); setPeek(false) }
    api.joinCircle(code)
      // through refs: leaving the demo above re-renders, and the live reload/choose are the ones to call
      .then(async (r) => { await reloadRef.current(); liveChoose.current(r.id); setTab('chat'); setSheet({ title: `You're in ${r.name}`, body: 'Say hi in the chat. Your friends see your shared trades from now on.' }) })
      .catch((e) => setSheet({ title: "Couldn't join with that link", body: errorText(e) }))
  }, [session, inviteCode])
  const [tipFor, setTipFor] = useState<Moment | null>(null)
  const [switching, setSwitching] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [renaming, setRenaming] = useState(false)
  // your coins on the Me tab: balances from the chain, prices from CoinGecko, "since you bought" from your trades
  const pay = usePay()
  const [coins, setCoins] = useState<(Holding & { upPct: number | null })[] | null>(null)
  const [coinsErr, setCoinsErr] = useState<string | null>(null)
  const [selling, setSelling] = useState<Holding | null>(null)
  const coinsAt = useRef(0)
  const [ownCards, setOwnCards] = useState<Record<string, Card>>({})
  // bitcoin and ether as their Solana versions (Coinbase's cbBTC, Wormhole's WETH), shown under their usual names
  const [majors, setMajors] = useState<Card[]>([])
  useEffect(() => {
    const MAJORS: [string, string][] = [['cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', 'BTC'], ['7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', 'ETH'], ['So11111111111111111111111111111111111111112', 'SOL']]
    const get = () => api.coins(MAJORS.map(([a]) => a)).then((l) => setMajors(MAJORS.flatMap(([a, s]) => { const k = l.find((x) => x.address === a); return k ? [{ ...k, symbol: s }] : [] }))).catch(() => {})
    get(); const t = setInterval(get, 120_000); return () => clearInterval(t)
  }, [])
  const loadCoins = async (force = true) => {
    if (!force && Date.now() - coinsAt.current < 30_000) return
    coinsAt.current = Date.now()
    try {
      const [held, pos] = await Promise.all([pay.holdings(), api.positions().catch(() => [])])
      // NFTs (the Seeker Genesis Token, collectibles) have no decimals and no market: leave them out
      const fungible = held.filter((h) => h.decimals > 0).sort((a, b) => b.amount - a.amount).slice(0, 25)
      const got = await api.coins(fungible.map((h) => h.mint)).catch(() => [] as Card[])
      const cards = fungible.map((h) => got.find((k) => k.address === h.mint) ?? null)
      const list = fungible.flatMap((h, i) => {
        const k = cards[i]
        if (!k || !k.priceUsd) return []
        const avg = pos.find((p) => p.token === h.mint)?.avgBuyUsd ?? null
        return [{ ...h, symbol: k.symbol, image: k.image ?? null, priceUsd: k.priceUsd, upPct: avg ? (k.priceUsd / avg - 1) * 100 : null }]
      }).filter((h) => h.amount * h.priceUsd >= 0.05).sort((a, b) => b.amount * b.priceUsd - a.amount * a.priceUsd)
      setCoins(list); setCoinsErr(null)
      setOwnCards(Object.fromEntries(fungible.flatMap((h, i) => (cards[i] ? [[h.mint, cards[i]!]] : []))))
    } catch (e) { setCoinsErr(errorText(e)); setCoins((c) => c ?? []) }
  }
  // your coins feed the price strip too, so they load as soon as you're in, not only on the Me tab
  useEffect(() => { if (mode === 'live' && (tab === 'me' || tab === 'feed')) loadCoins(false) }, [tab, mode])
  // back from the wallet app on the Me tab (say, after selling in Phantom): refresh
  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => { if (st === 'active' && tab === 'me' && mode === 'live') loadCoins() })
    return () => s.remove()
  }, [tab, mode])
  // the demo wallet: a few made-up holdings on real CoinGecko prices
  const demoCoins = useMemo(() => {
    if (mode === 'live' || !data) return undefined
    const pick: [string, number, number][] = [['SOL', 1250, 4.2], ['JUP', 300, -3.1], ['BONK', 180, 12.4]]
    return pick.flatMap(([sym, usd, up]) => {
      const k = Object.values(data.cards).find((x) => x.symbol === sym && x.priceUsd)
      return k ? [{ mint: k.address, raw: 0n, decimals: 6, amount: usd / k.priceUsd, symbol: k.symbol, image: k.image ?? null, priceUsd: k.priceUsd, upPct: up }] : []
    })
  }, [mode, data?.cards])
  /** after a buy or sell, CoinGecko needs a minute to see it: look again a few times */
  const afterTrade = () => {
    setTimeout(() => loadCoins(), 4000)
    // the server reads the chain itself, so a few seconds is usually enough; look again a few times in case it isn't
    for (const s of [3, 10, 25, 60]) setTimeout(() => reload(true, true), s * 1000)
  }
  /** "Sell" on your own moment: find that coin in the wallet */
  const sellFrom = async (m: Moment & { card: Card }) => {
    try {
      const h = (await pay.holdings()).find((x) => x.mint === m.token.address)
      if (!h) return setSheet({ title: `No ${m.token.symbol} left`, body: 'This wallet no longer holds it.' })
      setSelling({ ...h, symbol: m.token.symbol, image: m.token.image ?? null, priceUsd: m.card.priceUsd })
    } catch (e) { setSheet({ title: 'Could not check your wallet', body: errorText(e) }) }
  }
  const [seekerMe, setSeekerMe] = useState<{ seeker: boolean; skr: string | null }>({ seeker: false, skr: null })
  // when you last looked at each clique's chat, so the Chat tab can show what's new
  const [seenChat, setSeenChat] = useState<Record<string, number> | null>(null)
  useEffect(() => { AsyncStorage.getItem('chat.seen.v1').then((v) => setSeenChat(v ? JSON.parse(v) : {})).catch(() => setSeenChat({})) }, [])
  const lastChat = data?.chat.reduce((t, m) => Math.max(t, m.at), 0) ?? 0
  useEffect(() => {
    if (!data || !seenChat) return
    const id = data.circle.id
    // reading the chat marks it seen; a clique opened for the first time starts with nothing unread
    if (tab === 'chat' || seenChat[id] === undefined) {
      if (seenChat[id] === lastChat) return
      const next = { ...seenChat, [id]: lastChat }
      setSeenChat(next); AsyncStorage.setItem('chat.seen.v1', JSON.stringify(next)).catch(() => {})
    }
  }, [tab, data?.circle.id, lastChat, seenChat])
  // "Not now" on the start screen, remembered so the app doesn't push a clique on every launch
  const [later, setLaterState] = useState<boolean | null>(null)
  useEffect(() => { AsyncStorage.getItem('clique.later.v1').then((v) => setLaterState(v === '1')).catch(() => setLaterState(false)) }, [])
  const setLater = (v: boolean) => { setLaterState(v); AsyncStorage.setItem('clique.later.v1', v ? '1' : '0').catch(() => {}) }
  const cur = useRef<string | null>(null) // the open clique, for notification taps that arrive from a closure
  cur.current = data?.circle.id ?? null
  const [friend, setFriend] = useState<string | null>(null)
  const [buyFor, setBuyFor] = useState<Moment | null>(null)
  const [showAmounts, setShowAmounts] = useState(false)
  const [askFirst, setAskFirst] = useState(true)
  const [loudPings, setLoudPings] = useState(true)
  // feed settings: smallest trade, sells on or off, people whose trades you hide (the server applies them too, and to pushes)
  const [feedMin, setFeedMin] = useState(0)
  const [feedSells, setFeedSells] = useState(true)
  const [feedHide, setFeedHide] = useState<string[]>([])
  const saveFeed = (patch: Parameters<typeof api.updateMe>[0], undo: () => void) => { if (mode === 'live') api.updateMe(patch).then(() => reload(false)).catch(undo) }
  const hideFrom = (w: string, on: boolean) => { const before = feedHide; setFeedHide(on ? [...before, w] : before.filter((x) => x !== w)); saveFeed({ feedHide: { wallet: w, on } }, () => setFeedHide(before)) }
  const [push, setPush] = useState<PushState | null>(null)
  const [mutedChats, setMutedChats] = useState<string[]>([])
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false))
    return () => { a.remove(); b.remove() }
  }, [])

  useEffect(() => {
    if (!web) return
    const q = query()
    if (q.get('tab')) setTab(q.get('tab') as Tab)
    if (q.has('home')) setHome(true)
  }, [])
  useEffect(() => { if (session) api.me().then((p) => { setProfileName(p.name); setSeekerMe({ seeker: !!p.seeker, skr: p.skr ?? null }); setShowAmounts(p.showAmounts); setPhoto(p.photo ?? 0); setAskFirst(!p.autoShare); setLoudPings(p.loudPings !== false); setMutedChats(p.mutedChats ?? []); setFeedMin(p.feedMin ?? 0); setFeedSells(p.feedSells !== false); setFeedHide(p.feedHide ?? []) }).catch(() => {}) }, [session])

  // signed in on the phone: turn notifications on, and open the chat when one is tapped
  useEffect(() => { if (session && !web) registerForPush().then(setPush).catch(() => setPush('unavailable')) }, [session])
  // the listener lives for the whole session, so it calls the newest choose(), not the one from the first render
  const chooseRef = useRef(choose); chooseRef.current = choose
  useEffect(() => { setOnScreen(data?.circle.id ?? null) }, [data?.circle.id])
  useEffect(() => (web ? undefined : onNotificationTap((id) => { setHome(false); setTab('chat'); if (id && id !== cur.current) chooseRef.current(id) })), [])

  // keep the home-screen widgets in step with what the app just loaded (and with signing out)
  // at most once a minute: a busy chat must not refetch the widgets on every line
  const widgetsAt = useRef(0)
  useEffect(() => {
    if (Platform.OS !== 'android' || mode === 'demo') return
    const wait = Math.max(0, widgetsAt.current + 60_000 - Date.now())
    const t = setTimeout(() => { widgetsAt.current = Date.now(); refreshWidgets().catch(() => {}) }, !session ? 0 : wait)
    return () => clearTimeout(t)
  }, [data, session, mode])

  const members = data?.circle.members ?? []
  const board = useMemo(() => (data ? weekBoard(data.circle.members, data.moments) : []), [data])
  const held = useMemo(() => (data ? holdingsOf(data.circle.members, data.moments) : []), [data])
  const cardsByAddr = useMemo(() => Object.fromEntries(Object.values(data?.cards ?? {}).map((k) => [k.address, k])), [data])
  // the price strip on the feed: the coins you hold first, then bitcoin, ether and SOL
  const ticker = useMemo(() => {
    const own = mode === 'live' ? (coins ?? []).map((h) => ownCards[h.mint]).filter(Boolean) : (demoCoins ?? []).map((h) => Object.values(data?.cards ?? {}).find((k) => k.address === h.mint)).filter(Boolean)
    const seen = new Set<string>(), out: Card[] = []
    for (const k of [...own, ...majors] as Card[]) if (k && !seen.has(k.address) && k.priceUsd) { seen.add(k.address); out.push(k) }
    return out.slice(0, 8)
  }, [mode, coins, ownCards, demoCoins, majors, data])

  // ---- before the clique: welcome, sign-in, first clique ----
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />
  // web preview only: localhost:8082/?start shows the first-clique screen without a wallet
  const previewStart = web && typeof location !== 'undefined' && /[?&]start\b/.test(location.search)
  if (mode === 'off' && !previewStart) {
    const connect = async () => {
      setSignInError(null)
      try { await signIn() } catch (e) { setSignInError(errorText(e)) }
    }
    return <Welcome onConnect={connect} onDemo={() => setDemoChosen(true)} busy={busy} error={signInError} />
  }
  if ((mode === 'live' && empty) || previewStart) {
    if (later === null) return <View style={{ flex: 1, backgroundColor: c.bg }} />
    const named = async (you: string) => { if (you !== profileName) { await api.updateMe({ name: you }); setProfileName(you) } }
    return (
      <>
      <StartClique initialName={profileName} later={later} onLater={setLater} onDemo={openDemo}
        onCreate={async (you, name) => { try { await named(you); await api.createCircle(name); await reload(); setInviting(true); return null } catch (e) { return errorText(e) } }}
        onJoin={async (you, code) => { try { await named(you); await api.joinCircle(code); await reload(); return null } catch (e) { return errorText(e) } }}
        onSignOut={signOut} />
      <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.title ?? ''}><Para>{sheet?.body}</Para></Sheet>
      </>
    )
  }
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
        {error ? (
          <>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink, textAlign: 'center' }}>Could not load your clique. {error}</Text>
            <Pressable onPress={() => reload()} style={{ height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: c.ink, justifyContent: 'center' }}><Text style={{ fontFamily: font.heavy, color: c.bg }}>Try again</Text></Pressable>
            {/* the server no longer accepts this sign-in: offer a way back to the start */}
            {mode === 'live' ? <Pressable onPress={signOut} style={{ paddingVertical: 10, paddingHorizontal: 18 }}><Text style={{ fontFamily: font.bodyBold, color: c.muted, fontSize: 15 }}>Sign out</Text></Pressable> : null}
          </>
        ) : <ActivityIndicator color={c.violet} />}
      </View>
    )
  }

  const lastPing = [...data.chat].filter((m) => m.kind === 'ping').sort((a, b) => b.at - a.at)[0]
  if (home) {
    return (
      <View style={{ flex: 1 }}>
        <Pressable style={{ flex: 1 }} onLongPress={() => setHome(false)}>
          <HomeScreenPreview circle={data.circle} moments={data.moments} board={board} cards={held.slice(0, 3).map((h) => h.card)}
            ping={lastPing} pingCard={lastPing?.token ? cardsByAddr[lastPing.token] : undefined} holders={Object.fromEntries(held.map((h) => [h.card.symbol, h.holders]))} />
        </Pressable>
        {!web ? (
          <SafeAreaView edges={['bottom']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, gap: 8, backgroundColor: 'rgba(14,12,19,0.92)' }}>
            <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink }}>Add a widget to your home screen</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([['CliqueFriend', "Friend's trade"], ['CliqueMood', 'Clique week'], ['CliqueHoldings', 'Clique holds'], ['CliquePing', 'Latest ping']] as const).map(([w, label]) => (
                <Pressable key={w} onPress={() => requestPinWidget({ widgetName: w }).then((ok) => { if (!ok) setSheet({ title: 'Add it from the home screen', body: 'Your launcher does not allow apps to add widgets. Long-press an empty spot on your home screen, tap Widgets, and find Clique.' }) }).catch(() => {})}
                  style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.raised, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.ink }}>{label}</Text>
                </Pressable>
              ))}
              <Pressable onPress={() => setHome(false)} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted }}>Back</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        ) : null}
        <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.title ?? ''}><Para>{sheet?.body}</Para></Sheet>
      </View>
    )
  }

  // pick a photo, crop it square, shrink it to 256px on the phone, then upload
  const choosePhoto = async () => {
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 })
    if (pick.canceled || !pick.assets[0]) return
    setPhotoBusy(true)
    try {
      const small = await manipulateAsync(pick.assets[0].uri, [{ resize: { width: 256, height: 256 } }], { compress: 0.72, format: SaveFormat.JPEG, base64: true })
      const p = await api.setPhoto(small.base64 ?? '')
      setPhoto(p.photo ?? 0); await reload()
    } catch (e) { setSheet({ title: 'Could not save your photo', body: errorText(e) }) } finally { setPhotoBusy(false) }
  }
  const removePhoto = async () => {
    setPhotoBusy(true)
    try { await api.removePhoto(); setPhoto(0); await reload() } catch (e) { setSheet({ title: 'Could not remove your photo', body: errorText(e) }) } finally { setPhotoBusy(false) }
  }
  const onPhoto = () => {
    if (mode !== 'live') return setSheet({ title: 'Photos need a wallet', body: 'Connect your wallet to add a photo your friends will see.' })
    if (!photo) return void choosePhoto()
    Alert.alert('Your photo', 'Friends see it in your shape across the app.', [
      { text: 'Choose a new one', onPress: () => void choosePhoto() },
      { text: 'Remove', style: 'destructive', onPress: () => void removePhoto() },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  const name = (w: string) => members.find((x) => x.wallet === w)?.name ?? 'your friend'
  const invite = () => setInviting(true)
  const seenAt = seenChat?.[data.circle.id] ?? Infinity
  const unread = tab === 'chat' ? 0 : data.chat.filter((m) => m.at > seenAt && m.wallet !== ME).length

  return (
    <OpenFriend.Provider value={setFriend}>
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      {tab !== 'feed' ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <Text style={{ fontFamily: font.black, fontSize: 30, color: c.ink, letterSpacing: -0.8 }}>{TABS.find((t) => t.id === tab)?.label}</Text>
        </View>
      ) : null}

      <Appear key={tab} ms={180} rise={0} style={{ flex: 1 }}>
        {tab === 'feed' ? (
          <HomeScreen circle={data.circle} moments={data.moments.filter((m) => m.wallet === ME || (!m.hidden && !feedHide.includes(m.wallet) && !(!feedSells && m.kind === 'sell') && !(feedMin && m.usd !== null && m.usd < feedMin)))} chat={data.chat} cards={ticker} inbox={inbox[0] ?? null} onOpenChat={() => setTab('chat')} onSwitch={() => setSwitching(true)} onReact={react}
            onTip={(m) => (m.wallet === ME ? setSheet({ title: 'This is your own trade', body: 'Tips go to friends for the trades they share.' }) : setTipFor(m))}
            onPost={async (m) => { const e = await post(m.id); if (e) setSheet({ title: 'Could not post it', body: e }); else setTab('chat') }} onBuy={(m) => setBuyFor(m)} onSell={(m) => (mode === 'live' ? sellFrom(m) : setSheet({ title: 'Selling needs a wallet', body: 'With your wallet connected, Sell swaps the coin back to USDC or SOL through Jupiter.' }))} onInvite={() => setInviting(true)}
            onShare={() => inbox[0] && share(inbox[0].id)} onSkip={() => inbox[0] && skip(inbox[0].id)} />
        ) : null}
        {tab === 'chat' ? <ChatScreen circle={data.circle} messages={data.chat} cards={cardsByAddr} moments={data.moments} onSend={send} /> : null}
        {tab === 'circle' ? <CircleScreen circle={data.circle} board={board} holdings={held} onInvite={invite} onLeave={mode === 'live' ? () => setLeaving(true) : () => setSheet({ title: `Leave ${data.circle.name}`, body: 'In the app this takes you out of the clique: you stop seeing its moments and chat, and you can come back with an invite code. If you are the admin, the person who has been in it longest takes over. The demo keeps you in.' })} /> : null}
        {tab === 'me' ? (
          <MeScreen feedMin={feedMin} feedSells={feedSells} members={data.circle.members} people={[...data.circle.members.filter((x) => x.wallet !== ME).map((x) => ({ wallet: x.wallet, name: x.name, member: x, shown: !feedHide.includes(x.wallet) })), ...feedHide.filter((w) => !data.circle.members.some((x) => x.wallet === w)).map((w) => ({ wallet: w, name: data.circle.former?.[w] ?? `${w.slice(0, 4)}…${w.slice(-4)}`, shown: false }))]}
            setFeedMin={(v) => { const b = feedMin; setFeedMin(v); saveFeed({ feedMin: v }, () => setFeedMin(b)) }}
            setFeedSells={(v) => { setFeedSells(v); saveFeed({ feedSells: v }, () => setFeedSells(!v)) }}
            onShowPerson={(w, show) => hideFrom(w, !show)}
            coins={mode === 'live' ? coins : demoCoins} coinsError={coinsErr} onRetryCoins={() => { setCoins(null); loadCoins() }} onSell={(h) => (mode === 'live' ? setSelling(h) : setSheet({ title: 'Selling needs a wallet', body: 'With your wallet connected, Sell swaps the coin back to USDC or SOL through Jupiter.' }))} seeker={mode === 'live' && seekerMe.seeker} skr={mode === 'live' ? seekerMe.skr : null} onRename={mode === 'live' ? () => setRenaming(true) : undefined} wallet={ME} name={mode === 'live' ? profileName : 'You'} photoUri={photo ? photoUrl(ME, photo) : undefined} onPhoto={onPhoto} photoBusy={photoBusy} showAmounts={showAmounts}
            setShowAmounts={(v) => { setShowAmounts(v); if (mode === 'live') api.updateMe({ showAmounts: v }).catch(() => setShowAmounts(!v)) }}
            askFirst={askFirst} setAskFirst={(v) => { setAskFirst(v); if (mode === 'live') api.updateMe({ autoShare: !v }).then(() => reload()).catch(() => setAskFirst(!v)) }}
            chatOn={!mutedChats.includes(data.circle.id)}
            setChatOn={(on) => {
              const id = data.circle.id, next = on ? mutedChats.filter((x) => x !== id) : [...mutedChats, id]
              setMutedChats(next)
              if (mode === 'live') api.updateMe({ muteChat: { circle: id, on: !on } }).catch(() => setMutedChats(mutedChats))
            }}
            push={mode === 'live' ? push : 'demo'}
            onTestPush={(kind) => api.testPush(kind).then(() => setSheet({ title: kind === 'ping' ? 'Ping on its way' : 'Message on its way', body: 'It arrives in 5 seconds. Lock your phone or go to the home screen now: that is how a real one finds you. While Clique is open, chat stays quiet on purpose.' })).catch((e) => setSheet({ title: 'Could not send a test', body: errorText(e) }))}
            onFixPush={() => { if (push === 'denied') Linking.openSettings().catch(() => {}); else registerForPush().then(setPush).catch(() => {}) }}
            loudPings={loudPings} setLoudPings={(v) => { setLoudPings(v); if (mode === 'live') api.updateMe({ loudPings: v }).catch(() => setLoudPings(!v)) }} onWidgets={() => setHome(true)}
            onSignOut={peek ? closeDemo : mode === 'live' ? signOut : () => setDemoChosen(web)} signOutLabel={mode === 'live' ? 'Sign out' : 'Leave the demo'} />
        ) : null}
      </Appear>

      {/* the menu: the current tab grows to show its name */}
      {!typing ? <SafeAreaView edges={['bottom']} pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 528, paddingHorizontal: 16, marginBottom: 14 }}>
          <TabBar tabs={TABS} value={tab} onChange={setTab} badges={{ chat: unread }} />
        </View>
      </SafeAreaView> : null}

      <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.title ?? ''}><Para>{sheet?.body}</Para></Sheet>
      <TipSheet m={tipFor} name={tipFor ? name(tipFor.wallet) : ''} live={mode === 'live'} circleId={data.circle.id} onClose={() => setTipFor(null)} onTipped={noteTip} />
      <BuySheet m={buyFor} live={mode === 'live'} onClose={() => setBuyFor(null)} onBought={afterTrade} />
      <SellSheet h={selling} onClose={() => setSelling(null)} onSold={afterTrade} />
      <FriendSheet hidden={feedHide} onHide={hideFrom} wallet={friend} members={data.circle.members} moments={data.moments} mutes={data.circle.mutes} cliqueName={data.circle.name} admin={data.circle.createdBy}
        onRemove={async (w) => { if (mode !== 'live') { drop(w); return null } try { await api.kick(data.circle.id, w); drop(w); await reload(false); return null } catch (e) { return errorText(e) } }}
        onClose={() => setFriend(null)} onMute={mute} onOpenMe={() => setTab('me')}
        onTip={(m) => { setFriend(null); setTipFor(m) }} onBuy={(m) => { setFriend(null); setBuyFor(m) }} />
      <NameSheet visible={renaming} name={profileName} onClose={() => setRenaming(false)}
        onSave={async (n) => { try { const p = await api.updateMe({ name: n }); setProfileName(p.name); reload(); return null } catch (e) { return errorText(e) } }} />
      <InviteSheet visible={inviting} name={data.circle.name} code={data.circle.invite} live={mode === 'live'} onClose={() => setInviting(false)} />
      <CliqueSheet key={leaving ? 'leave' : 'list'} visible={switching || leaving} start={leaving ? 'leave' : 'list'} circles={circles} current={data.circle.id} live={mode === 'live'} onClose={() => { setSwitching(false); setLeaving(false) }}
        onPick={(id) => { setTab('feed'); choose(id) }}
        onJoin={async (code) => { try { const r = await api.joinCircle(code); setSwitching(false); await choose(r.id); return null } catch (e) { return errorText(e) } }}
        onCreate={async (n) => { try { const r = await api.createCircle(n); setSwitching(false); await choose(r.id); setInviting(true); return null } catch (e) { return errorText(e) } }}
        onLeave={async () => { try { await api.leaveCircle(data.circle.id); setLeaving(false); setSwitching(false); const next = circles.find((x) => x.id !== data.circle.id); setTab('feed'); if (next) await choose(next.id); else await reload(); return null } catch (e) { return errorText(e) } }} />
      <StatusBar style="light" />
    </SafeAreaView>
    </OpenFriend.Provider>
  )
}
