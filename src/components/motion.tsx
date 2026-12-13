// Small motion kit: things squish a little when pressed, pop when they change, and the phone ticks under your finger.
import * as Haptics from 'expo-haptics'
import { useEffect, type ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated'

export const tick = () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}) }
export const thud = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}) }

const SPRING = { damping: 15, stiffness: 320, mass: 0.6 }

/** a Pressable that springs down to `to` while held and ticks on press */
export function Press({ style, children, to = 0.96, haptic = true, onPress, label, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode; to?: number; haptic?: boolean; label?: string }) {
  const s = useSharedValue(1)
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }))
  return (
    // the outer press area takes the same share of a row as the button itself, or flex: 1 would spill out of it
    <Pressable accessibilityRole="button" accessibilityLabel={label} {...rest} style={outer(style)}
      onPressIn={() => { s.value = withSpring(to, SPRING) }}
      onPressOut={() => { s.value = withSpring(1, SPRING) }}
      onPress={(e) => { if (haptic) tick(); onPress?.(e) }}>
      <Animated.View style={[style, a]}>{children}</Animated.View>
    </Pressable>
  )
}

function outer(style: StyleProp<ViewStyle>) {
  const f = StyleSheet.flatten(style) ?? {}
  return { flex: f.flex, flexGrow: f.flexGrow, flexShrink: f.flexShrink, alignSelf: f.alignSelf }
}

/** a quick pop, for a reaction being added */
export function usePop() {
  const s = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }))
  const pop = () => { s.value = withSequence(withSpring(1.25, { damping: 8, stiffness: 500 }), withSpring(1, SPRING)) }
  return { style, pop }
}

/**
 * Fades its children in on mount, rising `rise` px. Plain animated styles rather than Reanimated's
 * entering animations: on web those pin the view with position:absolute a moment later, and it overlaps its neighbours.
 */
export function Appear({ children, style, ms = 220, delay = 0, rise = 10, off = false }: { children?: ReactNode; style?: StyleProp<ViewStyle>; ms?: number; delay?: number; rise?: number; off?: boolean }) {
  const t = useSharedValue(off ? 1 : 0)
  useEffect(() => { if (!off) t.value = withDelay(delay, withTiming(1, { duration: ms, easing: Easing.out(Easing.cubic) })) }, [])
  const a = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * rise }] }))
  return <Animated.View style={[style, a]}>{children}</Animated.View>
}
