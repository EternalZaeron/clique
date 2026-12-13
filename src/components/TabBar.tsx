// The floating menu. Picking a tab fades its highlight in while the old one fades out, and its name
// opens up while the old one closes: one 220 ms movement, with no layout animation that could squash icons.
import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { font, palette as c } from '../lib/theme'
import type { IconName } from './ui'

const MS = 220

function Tab({ label, icon, iconOn, on, onPress, badge = 0 }: { label: string; icon: IconName; iconOn: IconName; on: boolean; onPress: () => void; badge?: number }) {
  const lit = useSharedValue(on ? 1 : 0)
  useEffect(() => { lit.value = withTiming(on ? 1 : 0, { duration: MS }) }, [on])
  const [labelW, setLabelW] = useState(0)
  const glow = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.9 + lit.value * 0.1 }] }))
  // the name opens up to its own width; the row re-centres every frame, so the other tabs slide aside
  const name = useAnimatedStyle(() => ({ width: lit.value * labelW, marginLeft: lit.value * 6, opacity: lit.value * lit.value }))
  return (
    <View>
      <Pressable onPress={onPress} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}
        style={{ height: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', alignItems: 'center' }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, backgroundColor: '#3A2F55' }, glow]} />
        <View>
          <Ionicons name={on ? iconOn : icon} size={22} color={on ? c.ink : c.muted} />
          {/* unread count, e.g. new chat messages since you last looked */}
          {badge > 0 && !on ? (
            <View style={{ position: 'absolute', top: -6, right: -10, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: c.ping, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.raised }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 10, color: '#fff' }}>{badge > 99 ? '99+' : badge}</Text>
            </View>
          ) : null}
        </View>
        {labelW ? (
          <Animated.View style={[{ overflow: 'hidden', alignItems: 'flex-start' }, name]}>
            <View style={{ width: labelW, flexDirection: 'row' }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink, flexShrink: 0 }}>{label}</Text>
            </View>
          </Animated.View>
        ) : on ? (
          // until the name has been measured (the first frame after launch), it sits in the row as plain text
          <Text style={{ fontFamily: font.heavy, fontSize: 15, color: c.ink, marginLeft: 6 }}>{label}</Text>
        ) : null}
        {/* measures the name once, off to the side */}
        <Text onLayout={(e) => { const w = Math.ceil(e.nativeEvent.layout.width); if (w > 0) setLabelW(w) }} style={{ position: 'absolute', opacity: 0, left: -1000, fontFamily: font.heavy, fontSize: 15 }}>{label}</Text>
      </Pressable>
    </View>
  )
}

export function TabBar<T extends string>({ tabs, value, onChange, badges = {} }: { tabs: { id: T; label: string; icon: IconName; iconOn: IconName }[]; value: T; onChange: (t: T) => void; badges?: Partial<Record<T, number>> }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', padding: 8, borderRadius: 32, backgroundColor: c.raised }}>
      {tabs.map((t) => (
        <Tab key={t.id} label={t.label} icon={t.icon} iconOn={t.iconOn} on={t.id === value} badge={badges[t.id] ?? 0} onPress={() => { if (t.id !== value) onChange(t.id) }} />
      ))}
    </View>
  )
}
