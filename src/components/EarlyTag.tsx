import { Ionicons } from '@expo/vector-icons'
import { Text, View } from 'react-native'
import { early } from '../lib/format'
import { font } from '../lib/theme'

/** "Early": the friend bought in the coin's first day, by the pool's opening time on CoinGecko */
export function EarlyTag({ m }: { m: Parameters<typeof early>[0] }) {
  const t = early(m)
  if (!t) return null
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,196,61,0.14)' }}>
      <Ionicons name="flash" size={13} color="#FFC43D" />
      <Text style={{ fontFamily: font.bodyBold, fontSize: 13, color: '#FFD978' }}>{t}</Text>
    </View>
  )
}

