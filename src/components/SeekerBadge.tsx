// A small mark for people whose wallet holds a Seeker Genesis Token, checked on our server.
// Everyone else simply has no mark: a regular Android phone is just as welcome.
import { Ionicons } from '@expo/vector-icons'
import { Text, View } from 'react-native'
import { font, palette as c } from '../lib/theme'

export function SeekerBadge({ size = 'small' }: { size?: 'small' | 'label' }) {
  if (size === 'small') return <Ionicons name="phone-portrait" size={13} color={c.violet} accessibilityLabel="Seeker owner" />
  return (
    <View accessibilityLabel="Seeker owner" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: 'rgba(139,120,255,0.16)' }}>
      <Ionicons name="phone-portrait" size={11} color={c.violet} />
      <Text style={{ fontFamily: font.bodyBold, fontSize: 12, color: c.violet }}>Seeker</Text>
    </View>
  )
}
