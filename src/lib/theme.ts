// Clique: a dark stage where every friend has their own colour and shape.
const brand = {
  bg: '#0E0C13',
  card: '#17141E',
  raised: '#221E2A',
  ink: '#F6F3FA',
  muted: '#9C95AB',
  faint: '#5E5870',
  line: '#26222E',
  chip: '#221E2A',
  violet: '#9B85FF',
  coral: '#FF5B3A',
  primary: '#9B85FF',
  primarySoft: '#2E2750',
  hero: ['#9B85FF', '#FF79BF'] as readonly [string, string],
  ping: '#FF5B3A',
  pingSoft: '#3A1A12',
  good: '#2FE0A0',
  goodSoft: '#12301F',
  bad: '#FF5C72',
  badSoft: '#33141B',
  warn: '#FFB35C',
  warnSoft: '#2C200E',
  gold: '#F2C14E',
  goldSoft: '#2A2210',
  violetSoft: '#2E2750',
  border: '#26222E',
  shadow: 'rgba(0, 0, 0, 0)',
  /** ink on top of a friend's colour */
  onColor: '#140F1C',
}
export type Palette = typeof brand
export function usePalette(): Palette {
  return brand
}
export const palette = brand

/** Figtree throughout: friendly, round, heavy weights for numbers */
export const font = {
  mono: 'Figtree_700Bold',
  monoBold: 'Figtree_800ExtraBold',
  body: 'Figtree_500Medium',
  bodyMedium: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
  heavy: 'Figtree_800ExtraBold',
  black: 'Figtree_900Black',
  /** prices and percentages: tabular mono, like an exchange */
  num: 'GeistMono_600SemiBold',
  numBold: 'GeistMono_700Bold',
}

/** digits that line up in columns */
export const num = { fontVariant: ['tabular-nums' as const] }

/** a small secondary label, sentence case */
export const caps = (size = 11, color = brand.muted) => ({ fontFamily: font.body, fontSize: size + 2, color })

export function tokenColors(symbol: string): [string, string] {
  let h = 0
  for (const ch of symbol) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const pairs: [string, string][] = [['#7B61FF', '#FF7A59'], ['#5B8CFF', '#7B61FF'], ['#FF7A59', '#FF5C7A'], ['#4BE3A0', '#5B8CFF']]
  return pairs[h % pairs.length]
}
