// Bring a friend in: the clique's code, big enough to read out, with copy and share.
import { Ionicons } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { Pressable, Share, Text, View } from 'react-native'
import { API } from '../lib/api'
import { INVITE_PAGE } from '../lib/invite'
import { font, palette as c } from '../lib/theme'
import { tick } from './motion'
import { Sheet } from './ui'

export function InviteSheet({ visible, name, code, live, onClose }: { visible: boolean; name: string; code: string; live: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => { if (visible) setCopied(false) }, [visible])
  const message = `Join my clique "${name}" on Clique: ${INVITE_PAGE(API, code)}\nOr enter the invite code ${code} in the app.`
  return (
    <Sheet visible={visible} footer={false} onClose={onClose} title={`Invite to ${name}`}>
      {live ? (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>Share the link: it opens Clique and joins your friend in one tap. Or they can type the code in the app.</Text>
          <Pressable onPress={async () => { tick(); await Clipboard.setStringAsync(code).catch(() => {}); setCopied(true) }} accessibilityLabel="Copy invite code"
            style={{ marginTop: 16, paddingVertical: 18, borderRadius: 20, backgroundColor: c.raised, alignItems: 'center' }}>
            <Text selectable style={{ fontFamily: font.numBold, fontSize: 30, color: c.ink, letterSpacing: 3 }}>{code}</Text>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: copied ? c.good : c.muted, marginTop: 6 }}>{copied ? 'Copied' : 'Tap to copy'}</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable onPress={async () => { tick(); await Clipboard.setStringAsync(code).catch(() => {}); setCopied(true) }}
              style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.raised, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color={c.ink} />
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.ink }}>{copied ? 'Copied' : 'Copy code'}</Text>
            </Pressable>
            <Pressable onPress={() => { tick(); Share.share({ message }).catch(() => {}) }}
              style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Ionicons name="share-outline" size={18} color={c.bg} />
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.bg }}>Share</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>In the app your clique has its own invite code. A friend connects their wallet, enters the code and joins. The demo clique is made up, so it has no code.</Text>
          <Pressable onPress={onClose} style={{ marginTop: 18, height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.heavy, fontSize: 16, color: c.bg }}>Got it</Text>
          </Pressable>
        </View>
      )}
    </Sheet>
  )
}
