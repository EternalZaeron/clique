// Your cliques: switch between them, join one with a friend's invite code, or start a new one.
import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import type { Circle } from '../lib/api'
import { font, palette as c } from '../lib/theme'
import { tick } from './motion'
import { Sheet } from './ui'

type Mode = 'list' | 'join' | 'new' | 'leave'

export function CliqueSheet({ visible, start = 'list', circles, current, live, onPick, onJoin, onCreate, onLeave, onClose }: {
  visible: boolean; start?: 'list' | 'leave'; circles: Circle[]; current: string; live: boolean
  onPick: (id: string) => void; onJoin: (code: string) => Promise<string | null>; onCreate: (name: string) => Promise<string | null>; onLeave: () => Promise<string | null>; onClose: () => void
}) {
  const [mode, setMode] = useState<Mode>(start)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { if (visible) { setMode(start); setText(''); setErr(null) } }, [visible])
  const full = circles.length >= 10

  const submit = async () => {
    const t = text.trim()
    if (!t || busy) return
    setBusy(true); setErr(null)
    const e = mode === 'join' ? await onJoin(t) : await onCreate(t)
    setBusy(false)
    if (e) setErr(e); else onClose()
  }

  const leave = async () => {
    setBusy(true); setErr(null)
    const e = await onLeave()
    setBusy(false)
    if (e) setErr(e); else onClose()
  }
  const here = circles.find((x) => x.id === current)
  const title = mode === 'join' ? 'Join a clique' : mode === 'new' ? 'Start a clique' : mode === 'leave' ? `Leave ${here?.name ?? 'this clique'}?` : 'Your cliques'
  return (
    <Sheet visible={visible} footer={false} onClose={() => !busy && onClose()} title={title}>
      {mode === 'list' ? (
        <View>
          {circles.map((x) => {
            const on = x.id === current
            return (
              <Pressable key={x.id} onPress={() => { tick(); if (!on) onPick(x.id); onClose() }} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.line, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.ink }}>{x.name}</Text>
                  <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 2 }}>{x.members.length} {x.members.length === 1 ? 'person' : 'people'}</Text>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={24} color={c.violet} /> : <Ionicons name="chevron-forward" size={18} color={c.muted} />}
              </Pressable>
            )
          })}
          {live ? (
            <View style={{ gap: 10, marginTop: 18 }}>
              <Action icon="enter-outline" label="Join with a code" onPress={() => setMode('join')} disabled={full} />
              <Action icon="add" label="Start a new one" onPress={() => setMode('new')} disabled={full} />
            </View>
          ) : (
            <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted, marginTop: 16, lineHeight: 20 }}>With your wallet you can be in up to 10 cliques, join one with a friend's invite code, or start your own.</Text>
          )}
          {live ? (
            <Pressable onPress={() => setMode('leave')} style={{ alignSelf: 'center', paddingVertical: 12, marginTop: 8 }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 15, color: c.muted }}>Leave {here?.name ?? 'this clique'}</Text>
            </Pressable>
          ) : null}
          {live && full ? <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.muted, marginTop: 10 }}>You are in 10 cliques, the most there can be. Leave one to join another.</Text> : null}
        </View>
      ) : mode === 'leave' ? (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>You stop seeing its moments and chat, and your friends stop seeing yours. You can come back with an invite code.</Text>
          {err ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad, marginTop: 10 }}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Pressable onPress={() => (start === 'leave' ? onClose() : setMode('list'))} disabled={busy} style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>Stay</Text>
            </Pressable>
            <Pressable onPress={leave} disabled={busy} style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.bad, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
              {busy ? <ActivityIndicator color="#fff" /> : null}
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: '#fff' }}>Leave</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>
            {mode === 'join' ? 'Type the invite code a friend sent you.' : 'Give it a name your friends will recognise. You can invite them next.'}
          </Text>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={submit} autoFocus autoCapitalize={mode === 'join' ? 'none' : 'words'} autoCorrect={false} maxLength={mode === 'join' ? 20 : 32}
            placeholder={mode === 'join' ? 'Invite code' : 'Clique name'} placeholderTextColor={c.muted}
            style={{ marginTop: 14, height: 52, borderRadius: 26, backgroundColor: c.raised, paddingHorizontal: 20, color: c.ink, fontFamily: font.bodyBold, fontSize: 17 }} />
          {err ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad, marginTop: 10, marginLeft: 6 }}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <Pressable onPress={() => { setMode('list'); setErr(null) }} disabled={busy} style={{ height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: c.raised, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>Back</Text>
            </Pressable>
            <Pressable onPress={submit} disabled={busy || !text.trim()} style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: text.trim() ? c.ink : c.raised, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
              {busy ? <ActivityIndicator color={c.bg} /> : null}
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: text.trim() ? c.bg : c.muted }}>{mode === 'join' ? 'Join' : 'Start it'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Sheet>
  )
}

function Action({ icon, label, onPress, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => { tick(); onPress() }} disabled={disabled} style={({ pressed }) => ({ height: 52, borderRadius: 26, paddingHorizontal: 16, backgroundColor: c.raised, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={18} color={c.ink} />
      <Text numberOfLines={1} style={{ fontFamily: font.bodyBold, fontSize: 16, color: c.ink, flexShrink: 1 }}>{label}</Text>
    </Pressable>
  )
}
