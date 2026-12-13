import { Ionicons } from '@expo/vector-icons'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Keyboard, Modal, Platform, Pressable, Text, View, type ViewStyle } from 'react-native'
import { usePalette } from '../lib/theme'
import { Appear, Press } from './motion'

export type IconName = ComponentProps<typeof Ionicons>['name']

export function Card({ children, style, padded = true }: { children: ReactNode; style?: ViewStyle; padded?: boolean }) {
  const c = usePalette()
  return (
    <View
      style={[
        { backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: c.border, padding: padded ? 18 : 0, marginTop: 14, shadowColor: '#000', shadowOpacity: 1, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
        { shadowColor: c.shadow },
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** a card title with an optional "?" that opens a plain-words explanation */
export function CardTitle({ title, onHelp, right }: { title: string; onHelp?: () => void; right?: ReactNode }) {
  const c = usePalette()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700', flex: 1 }}>{title}</Text>
      {right}
      {onHelp ? (
        <Pressable onPress={onHelp} hitSlop={12} accessibilityLabel={`What is ${title}?`} style={{ marginLeft: 8 }}>
          <Ionicons name="help-circle-outline" size={22} color={c.muted} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** round tinted icon button with a label under it, like the action row in banking apps */
export function Action({ icon, label, onPress, color, bg }: { icon: IconName; label: string; onPress: () => void; color?: string; bg?: string }) {
  const c = usePalette()
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Press onPress={onPress} label={label} style={{ alignItems: 'center' }}>
        <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: bg ?? c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={25} color={color ?? c.primary} />
        </View>
        <Text style={{ color: c.ink, fontSize: 13, marginTop: 8, fontWeight: '600' }} numberOfLines={1}>{label}</Text>
      </Press>
    </View>
  )
}

/** a status chip: colour, icon and words together, never colour alone */
export function Pill({ tone, icon, text, onDark }: { tone: 'good' | 'warn' | 'bad' | 'neutral'; icon: IconName; text: string; onDark?: boolean }) {
  const c = usePalette()
  const fg = onDark ? '#FFFFFF' : tone === 'good' ? c.good : tone === 'warn' ? c.warn : tone === 'bad' ? c.bad : c.muted
  const bg = onDark ? 'rgba(255,255,255,0.18)' : tone === 'good' ? c.goodSoft : tone === 'warn' ? c.warnSoft : tone === 'bad' ? c.badSoft : c.line
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, gap: 6 }}>
      <Ionicons name={icon} size={15} color={fg} />
      <Text style={{ color: fg, fontSize: 14, fontWeight: '600' }}>{text}</Text>
    </View>
  )
}

/** a row in a grouped list: round icon, title and note, value on the right */
export function Row({ icon, iconColor, iconBg, title, note, value, valueNote, last, onPress }: {
  icon: IconName | ReactNode; iconColor?: string; iconBg?: string; title: string; note?: string; value?: string; valueNote?: string; last?: boolean; onPress?: () => void
}) {
  const c = usePalette()
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: iconBg ?? c.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 12, overflow: 'hidden' }}>
        {typeof icon === 'string' ? <Ionicons name={icon as IconName} size={20} color={iconColor ?? c.primary} /> : icon}
      </View>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={{ color: c.ink, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>{title}</Text>
        {note ? <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }} numberOfLines={2}>{note}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {value ? <Text style={{ color: c.ink, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text> : null}
        {valueNote ? <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{valueNote}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={c.muted} style={{ marginLeft: 6 }} /> : null}
    </Pressable>
  )
}

/** bottom sheet with a short explanation in plain words */
export function Sheet({ visible, onClose, title, children, footer = true }: { visible: boolean; onClose: () => void; title: string; children: ReactNode; footer?: boolean }) {
  const c = usePalette()
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <Appear ms={260} rise={60} style={{ width: '100%' }}>
        <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginBottom: 16 }} />
          <Text style={{ color: c.ink, fontSize: 20, fontWeight: '700', marginBottom: 10 }}>{title}</Text>
          {children}
          {footer ? (
            <Pressable onPress={onClose} style={{ marginTop: 22, backgroundColor: c.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Got it</Text>
            </Pressable>
          ) : null}
        </Pressable>
        <KeyboardSpace />
        </Appear>
      </Pressable>
    </Modal>
  )
}

export function Para({ children }: { children: ReactNode }) {
  const c = usePalette()
  return <Text style={{ color: c.ink, fontSize: 16, lineHeight: 23, marginTop: 6 }}>{children}</Text>
}

/**
 * Empty space as tall as the part of the keyboard that covers this spot. Put it at the bottom of a screen or sheet.
 * Android draws apps under the system bars now, so the window no longer shrinks for the keyboard by itself.
 */
export function KeyboardSpace() {
  const ref = useRef<{ measureInWindow: (cb: (x: number, y: number) => void) => void } | null>(null)
  const [h, setH] = useState(0)
  const cur = useRef(0) // the space's own height, so a second measurement (the keyboard changing size) starts from the true bottom
  useEffect(() => {
    if (Platform.OS === 'web') return
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      ref.current?.measureInWindow((_x, y) => { const v = Math.max(0, Math.round(y + cur.current - e.endCoordinates.screenY)); cur.current = v; setH(v) })
    })
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => { cur.current = 0; setH(0) })
    return () => { show.remove(); hide.remove() }
  }, [])
  return <View ref={ref as never} pointerEvents="none" style={{ height: h }} />
}
