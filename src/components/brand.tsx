import type { ReactNode } from 'react'
import { Image, Text, View, type ViewStyle } from 'react-native'
import Svg, { Circle, Defs, Pattern, RadialGradient, Rect, Stop, LinearGradient as SvgLinear } from 'react-native-svg'
import { caps, font, palette as c } from '../lib/theme'

/** the mark: three friends leaning in, three overlapping glowing circles */
export function LogoMark({ size = 28 }: { size?: number }) {
  const r = size * 0.27
  const cx = size / 2, cy = size / 2
  const pts = [0, 1, 2].map((i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3
    return [cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62]
  })
  return (
    <Svg width={size} height={size}>
      <Defs>
        <SvgLinear id="lm" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.violet} />
          <Stop offset="1" stopColor={c.coral} />
        </SvgLinear>
      </Defs>
      {pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={r} fill="url(#lm)" opacity={0.72} />)}
      <Circle cx={cx} cy={cy} r={r * 0.32} fill="#fff" opacity={0.95} />
    </Svg>
  )
}

export function Wordmark({ size = 15 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <LogoMark size={size * 1.9} />
      <Text style={{ fontFamily: font.monoBold, fontSize: size, color: c.ink, letterSpacing: 1.5 }}>HUDDLE</Text>
    </View>
  )
}

/** a soft glowing orb: a radial gradient that fades to nothing */
export function Aura({ size, color, intensity = 0.9, style }: { size: number; color: string; intensity?: number; style?: ViewStyle }) {
  const id = `a${color.replace('#', '')}${Math.round(intensity * 100)}`
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={intensity} />
            <Stop offset="0.45" stopColor={color} stopOpacity={intensity * 0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  )
}

/** a fine dot screen laid over glowing areas, like print halftone */
export function Halftone({ width, height, opacity = 0.18, gap = 5 }: { width: number; height: number; opacity?: number; gap?: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Svg width={width} height={height}>
        <Defs>
          <Pattern id={`ht${gap}`} x="0" y="0" width={gap} height={gap} patternUnits="userSpaceOnUse">
            <Rect x="0" y="0" width={gap} height={gap} fill={c.bg} />
            <Circle cx={gap / 2} cy={gap / 2} r={gap * 0.32} fill={c.bg} opacity={0} />
          </Pattern>
          <Pattern id={`hd${gap}`} x="0" y="0" width={gap} height={gap} patternUnits="userSpaceOnUse">
            <Circle cx={gap / 2} cy={gap / 2} r={gap * 0.22} fill="#000" />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill={`url(#hd${gap})`} opacity={opacity} />
      </Svg>
    </View>
  )
}

/** a coin's own colours, taken by blurring its logo into a glow */
export function CoinGlow({ uri, size, style, square }: { uri: string | null; size: number; style?: ViewStyle; square?: boolean }) {
  if (!uri) return <Aura size={size} color={c.violet} intensity={0.7} style={style} />
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: square ? 0 : size / 2, overflow: 'hidden', opacity: 0.85 }, style]}>
      <Image source={{ uri }} blurRadius={size / 5} style={{ width: size, height: size, transform: [{ scale: 1.4 }] }} />
    </View>
  )
}

/** a section label in the brand caps */
export function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <Text style={[caps(11), { flex: 1 }]}>{children}</Text>
      {right}
    </View>
  )
}
