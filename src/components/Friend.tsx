import { createContext, useContext } from 'react'
import { Pressable, Text, View } from 'react-native'
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg'
import { ME, photoUrl, type Member } from '../lib/api'
import { font, palette as c } from '../lib/theme'

// every friend gets a colour and a shape, in join order, so the clique reads at a glance
export const FRIEND_COLORS = ['#3EE0A6', '#FF8F45', '#FF79BF', '#7A9BFF', '#C8F04A', '#FFD166', '#F2A7FF', '#5EE7F2']
export type Shape = 'cookie' | 'flower' | 'clover' | 'gem' | 'sun' | 'circle'
const SHAPES: Shape[] = ['cookie', 'flower', 'clover', 'gem', 'sun']

export function friendLook(who: Member | undefined, members: Member[]): { color: string; shape: Shape } {
  if (!who) return { color: c.raised, shape: 'circle' }
  // you are always the violet circle; friends take colours in join order, the same as on the home-screen widgets
  if (who.wallet === ME) return { color: '#9B85FF', shape: 'circle' }
  const others = members.filter((m) => m.wallet !== ME)
  const i = Math.max(0, others.findIndex((m) => m.wallet === who.wallet))
  return { color: FRIEND_COLORS[i % FRIEND_COLORS.length], shape: SHAPES[i % SHAPES.length] }
}

function radius(shape: Shape, a: number) {
  if (shape === 'cookie') return 0.93 + 0.07 * Math.cos(9 * a)
  if (shape === 'flower') return 0.84 + 0.16 * Math.cos(6 * a)
  if (shape === 'clover') return 0.78 + 0.22 * Math.abs(Math.cos(2 * a))
  if (shape === 'gem') return 0.9 + 0.1 * Math.cos(4 * a + Math.PI / 4)
  if (shape === 'sun') return 0.9 + 0.1 * Math.cos(12 * a)
  return 1
}
const cache = new Map<string, string>()
export function shapePath(shape: Shape, size: number) {
  const key = shape + size
  const hit = cache.get(key)
  if (hit) return hit
  const n = 96, h = size / 2
  let d = ''
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    const r = radius(shape, a) * h
    d += `${i ? 'L' : 'M'}${(h + r * Math.cos(a)).toFixed(2)} ${(h + r * Math.sin(a)).toFixed(2)}`
  }
  d += 'Z'
  cache.set(key, d)
  return d
}

/** a friend as their own coloured shape: their photo cut to that shape, or their initial on it */
/** set by the app: tapping any friend's shape opens their profile */
export const OpenFriend = createContext<((wallet: string) => void) | null>(null)

export function FriendShape(props: { who?: Member; members: Member[]; size?: number; invert?: boolean; photoUri?: string; still?: boolean }) {
  const open = useContext(OpenFriend)
  const { who, still } = props
  if (!open || !who || still) return <Shape {...props} />
  return (
    <Pressable onPress={() => open(who.wallet)} accessibilityLabel={`Open ${who.name}'s profile`} hitSlop={6}>
      <Shape {...props} />
    </Pressable>
  )
}

function Shape({ who, members, size = 44, invert, photoUri }: { who?: Member; members: Member[]; size?: number; invert?: boolean; photoUri?: string }) {
  const look = friendLook(who, members)
  const fill = invert ? c.onColor : look.color
  const ink = invert ? look.color : c.onColor
  const uri = photoUri ?? (who?.photo ? photoUrl(who.wallet, who.photo) : null)
  if (uri) {
    // a thin ring of the friend's colour keeps the shape readable on busy photos
    const inset = Math.max(2, size * 0.06), inner = size - inset * 2, id = `clip-${who?.wallet ?? 'me'}-${size}`
    return (
      <Svg width={size} height={size}>
        <Path d={shapePath(look.shape, size)} fill={fill} />
        <Defs><ClipPath id={id}><Path d={shapePath(look.shape, inner)} transform={`translate(${inset} ${inset})`} /></ClipPath></Defs>
        <SvgImage href={{ uri }} x={inset} y={inset} width={inner} height={inner} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
      </Svg>
    )
  }
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}><Path d={shapePath(look.shape, size)} fill={fill} /></Svg>
      <Text style={{ fontFamily: font.black, fontSize: size * 0.4, color: ink }}>{(who?.name ?? '?').slice(0, 1)}</Text>
    </View>
  )
}
