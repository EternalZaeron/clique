// Change the name your friends see. It updates in every clique you are in.
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { font, palette as c } from '../lib/theme'
import { Sheet } from './ui'

export function NameSheet({ visible, name, onSave, onClose }: { visible: boolean; name: string; onSave: (name: string) => Promise<string | null>; onClose: () => void }) {
  const [text, setText] = useState(name)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { if (visible) { setText(name); setErr(null) } }, [visible])
  const t = text.trim()
  const ok = !!t && t !== name
  const save = async () => {
    if (!ok || busy) return
    setBusy(true); setErr(null)
    const e = await onSave(t)
    setBusy(false)
    if (e) setErr(e); else onClose()
  }
  return (
    <Sheet visible={visible} footer={false} onClose={() => !busy && onClose()} title="Your name">
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>This is what your friends see in every clique you are in.</Text>
      <TextInput value={text} onChangeText={setText} onSubmitEditing={save} autoFocus autoCapitalize="words" autoCorrect={false} maxLength={24} placeholder="Your name" placeholderTextColor={c.muted}
        style={{ marginTop: 14, height: 52, borderRadius: 26, backgroundColor: c.raised, paddingHorizontal: 20, color: c.ink, fontFamily: font.bodyBold, fontSize: 17 }} />
      {err ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad, marginTop: 10, marginLeft: 6 }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        <Pressable onPress={onClose} disabled={busy} style={{ height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: c.raised, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>Cancel</Text>
        </Pressable>
        <Pressable onPress={save} disabled={!ok || busy} style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: ok ? c.ink : c.raised, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
          {busy ? <ActivityIndicator color={c.bg} /> : null}
          <Text style={{ fontFamily: font.heavy, fontSize: 16, color: ok ? c.bg : c.muted }}>Save</Text>
        </Pressable>
      </View>
    </Sheet>
  )
}
