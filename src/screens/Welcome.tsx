import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { font, palette as c } from '../lib/theme'
import { Mascot } from '../components/Mascot'
import { KeyboardSpace } from '../components/ui'

function Button({ label, onPress, busy, kind = 'main', icon }: { label: string; onPress: () => void; busy?: boolean; kind?: 'main' | 'quiet'; icon?: keyof typeof Ionicons.glyphMap }) {
  const main = kind === 'main'
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" style={({ pressed }) => ({ height: 56, borderRadius: 28, backgroundColor: main ? c.ink : c.raised, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed || busy ? 0.75 : 1 })}>
      {busy ? <ActivityIndicator color={main ? c.bg : c.ink} /> : icon ? <Ionicons name={icon} size={19} color={main ? c.bg : c.ink} /> : null}
      <Text style={{ fontFamily: font.heavy, fontSize: 17, color: main ? c.bg : c.ink }}>{label}</Text>
    </Pressable>
  )
}

/** first screen: connect the Seeker wallet, or look around a demo clique */
export function Welcome({ onConnect, onDemo, busy, error }: { onConnect: () => void; onDemo: () => void; busy: boolean; error: string | null }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#6B54E1' }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
        <Mascot pose="happy" size={260} />
        <Text style={{ fontFamily: font.black, fontSize: 46, color: '#fff', letterSpacing: -1.5, marginTop: 6 }}>Clique</Text>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 18, lineHeight: 24, color: 'rgba(255,255,255,0.88)', textAlign: 'center', marginTop: 8, maxWidth: 320 }}>
          Your closest friends' trades, verified on Solana. A loud ping only when someone calls it.
        </Text>
      </View>
      <View style={{ padding: 20, gap: 10, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        {error ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: '#fff', backgroundColor: 'rgba(14,12,19,0.5)', padding: 12, borderRadius: 16, overflow: 'hidden' }}>{error}</Text> : null}
        <Button label="Connect Seeker wallet" icon="wallet" onPress={onConnect} busy={busy} />
        <Button label="Look around a demo clique" kind="quiet" onPress={onDemo} />
        <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginTop: 4 }}>Signing in costs nothing. Your wallet only signs a message.</Text>
      </View>
    </SafeAreaView>
  )
}

function Field({ label, value, onChange, placeholder, autoCaps = 'words', max = 32 }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; autoCaps?: 'words' | 'characters' | 'none'; max?: number }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted, marginBottom: 6, marginLeft: 4 }}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.faint} autoCapitalize={autoCaps} autoCorrect={false} maxLength={max}
        style={{ height: 54, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, paddingHorizontal: 16, color: c.ink, fontFamily: font.bodyBold, fontSize: 17 }} />
    </View>
  )
}

/** signed in, not in a clique yet: pick your name, then start one or join with a code */
export function StartClique({ initialName, onCreate, onJoin, onSignOut, later, onLater, onDemo }: {
  initialName: string
  /** look around the made-up demo clique first, still signed in */
  onDemo?: () => void
  /** skipped for now: a calm screen to come back from, not a wall */
  later: boolean; onLater: (v: boolean) => void
  onCreate: (you: string, clique: string) => Promise<string | null>
  onJoin: (you: string, code: string) => Promise<string | null>
  onSignOut: () => void
}) {
  const [you, setYou] = useState(initialName)
  useEffect(() => { if (!you && initialName) setYou(initialName) }, [initialName])
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = async (what: 'create' | 'join') => {
    setError(null)
    if (!you.trim()) return setError('Add the name your friends know you by')
    if (what === 'create' && !name.trim()) return setError('Give your clique a name')
    if (what === 'join' && !code.trim()) return setError('Paste the invite code a friend sent you')
    setBusy(what)
    const e = what === 'create' ? await onCreate(you.trim(), name.trim()) : await onJoin(you.trim(), code.trim())
    setBusy(null)
    if (e) setError(e)
  }
  if (later) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flex: 1, padding: 24, justifyContent: 'center', maxWidth: 520, width: '100%', alignSelf: 'center' }}>
          <View style={{ alignItems: 'center' }}><Mascot pose="calm" size={170} /></View>
          <Text style={{ fontFamily: font.black, fontSize: 30, color: c.ink, letterSpacing: -0.8, marginTop: 8, textAlign: 'center' }}>No clique yet</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, marginTop: 6, lineHeight: 21, textAlign: 'center' }}>You're signed in. When a friend sends you an invite code, join their clique here. Or start your own whenever you like.</Text>
          <View style={{ marginTop: 28, gap: 10 }}>
            <Button label="Join with a code" icon="enter-outline" onPress={() => onLater(false)} />
            <Button label="Start a clique" kind="quiet" icon="add" onPress={() => onLater(false)} />
            {onDemo ? <Button label="Look around a demo clique" kind="quiet" icon="eye-outline" onPress={onDemo} /> : null}
          </View>
          <Pressable onPress={onSignOut} style={{ marginTop: 18, alignSelf: 'center', padding: 8 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted }}>Use a different wallet</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    )
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center' }}><Mascot pose="calm" size={170} /></View>
          <Text style={{ fontFamily: font.black, fontSize: 30, color: c.ink, letterSpacing: -0.8, marginTop: 4 }}>Get your clique together</Text>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, marginTop: 4, lineHeight: 21 }}>A clique is a few close friends. Up to 25 people see each other's trades and pings.</Text>
          {onDemo ? (
            <Pressable onPress={onDemo} style={({ pressed }) => ({ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 14, opacity: pressed ? 0.8 : 1 })}>
              <Ionicons name="eye-outline" size={22} color={c.ink} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>See a clique in action first</Text>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 2 }}>A demo clique with trades, chat and pings. You stay signed in</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </Pressable>
          ) : null}

          <Field label="Your name" value={you} onChange={setYou} placeholder="What friends call you" />

          <View style={{ marginTop: 22, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 16 }}>
            <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.ink }}>Start a new clique</Text>
            <Field label="Clique name" value={name} onChange={setName} placeholder="Moon Squad" />
            <View style={{ marginTop: 14 }}><Button label="Start clique" onPress={() => run('create')} busy={busy === 'create'} /></View>
          </View>

          <View style={{ marginTop: 12, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 16 }}>
            <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.ink }}>Join a friend's clique</Text>
            <Field label="Invite code" value={code} onChange={setCode} placeholder="Paste the code" autoCaps="none" />
            <View style={{ marginTop: 14 }}><Button label="Join" kind="quiet" onPress={() => run('join')} busy={busy === 'join'} /></View>
          </View>

          {error ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad, marginTop: 14, textAlign: 'center' }}>{error}</Text> : null}
          <Pressable onPress={() => onLater(true)} style={{ marginTop: 18, alignSelf: 'center', padding: 8 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.ink }}>Not now</Text>
          </Pressable>
          <Pressable onPress={onSignOut} style={{ marginTop: 4, alignSelf: 'center', padding: 8 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted }}>Use a different wallet</Text>
          </Pressable>
        </ScrollView>
        <KeyboardSpace />
      </View>
    </SafeAreaView>
  )
}
