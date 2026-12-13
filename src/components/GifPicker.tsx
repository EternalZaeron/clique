// Pick a GIF for the chat: trending first, search as you type. Results come through our server, which holds the GIPHY key.
import { Image } from 'expo-image'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { api, type Gif } from '../lib/api'
import { font, palette as c } from '../lib/theme'
import { errorText } from '../lib/session'
import { Appear, tick } from './motion'
import { KeyboardSpace } from './ui'

export function GifPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (g: Gif) => void }) {
  const [q, setQ] = useState('')
  const [gifs, setGifs] = useState<Gif[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)
  const { width, height } = useWindowDimensions()
  const col = (Math.min(width, 640) - 16 * 2 - 8) / 2

  useEffect(() => {
    if (!visible) return
    const n = ++seq.current
    const t = setTimeout(async () => {
      setBusy(true); setError(null)
      try { const r = await api.gifs(q.trim()); if (n === seq.current) setGifs(r) } catch (e) { if (n === seq.current) { setGifs([]); setError(errorText(e)) } } finally { if (n === seq.current) setBusy(false) }
    }, q ? 350 : 0)
    return () => clearTimeout(t)
  }, [q, visible])

  // two columns, each GIF at its own height, filled shortest-column first
  const cols: Gif[][] = [[], []], hs = [0, 0]
  for (const g of gifs) { const i = hs[0] <= hs[1] ? 0 : 1; cols[i].push(g); hs[i] += (col * g.h) / g.w + 8 }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <Appear ms={260} rise={60} style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, height: height * 0.72 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginBottom: 12 }} />
            <View style={{ paddingHorizontal: 16 }}>
              <TextInput value={q} onChangeText={setQ} placeholder="Search GIFs" placeholderTextColor={c.muted} autoCorrect={false}
                style={{ height: 46, borderRadius: 23, backgroundColor: c.raised, paddingHorizontal: 18, color: c.ink, fontFamily: font.bodyMedium, fontSize: 16 }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
              {error ? <Text style={{ fontFamily: font.bodyBold, color: c.muted, textAlign: 'center', marginTop: 24 }}>{error}</Text> : null}
              {busy && !gifs.length ? <ActivityIndicator color={c.violet} style={{ marginTop: 24 }} /> : null}
              {!busy && !error && q && !gifs.length ? <Text style={{ fontFamily: font.bodyBold, color: c.muted, textAlign: 'center', marginTop: 24 }}>Nothing found for "{q}"</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {cols.map((list, i) => (
                  <View key={i} style={{ width: col, gap: 8 }}>
                    {list.map((g) => (
                      <Pressable key={g.id ?? g.url} onPress={() => { tick(); onPick(g) }} accessibilityLabel={g.title || 'GIF'}>
                        <View style={{ width: col, height: (col * g.h) / g.w, borderRadius: 12, overflow: 'hidden', backgroundColor: c.raised }}>
                          <Image source={{ uri: g.url }} style={{ width: col, height: (col * g.h) / g.w }} contentFit="cover" autoplay />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ))}
              </View>
              {gifs.length ? <Text style={{ fontFamily: font.bodyBold, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 16 }}>Powered by GIPHY</Text> : null}
            </ScrollView>
          </Pressable>
          <KeyboardSpace />
        </Appear>
      </Pressable>
    </Modal>
  )
}
