import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg'
import { palette as c } from '../lib/theme'

/**
 * A price line. With `at` (hours ago) it marks the moment a friend traded:
 * grey before, green or red after, depending on where the price went since.
 */
export function PriceChart({ values, width, height, at, color, label, tail }: {
  values: number[]; width: number; height: number; at?: number | null; color?: string; label?: string; tail?: number
}) {
  const s = tail ? values.slice(-tail) : values
  const n = s.length
  if (n < 2) return null
  const lo = Math.min(...s), hi = Math.max(...s)
  // a little room at both ends, so a trade made just now isn't cut in half at the edge
  const pad = 9
  const x = (i: number) => pad + (i / (n - 1)) * (width - pad * 2)
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (height - 12)
  const from = at != null && at < n ? n - 1 - at : 0
  const up = s[n - 1] >= s[from]
  const line = up ? c.good : c.bad
  const all = s.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const after = s.slice(from).map((v, j) => `${x(from + j).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const id = `pc${up ? 'u' : 'd'}`
  const marked = at != null && at < n
  const mx = x(from), my = y(s[from])
  const lw = label ? label.length * 6.4 + 22 : 0
  // the label sits right of the dot, or left of it when the trade is near the right edge
  const lx = mx + 12 + lw <= width ? mx + 12 : Math.max(0, mx - 12 - lw)
  const ly = my - 30 >= 1 ? my - 30 : Math.min(height - 23, my + 10)
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={line} stopOpacity={0.25} />
          <Stop offset="1" stopColor={line} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Polygon points={`${mx.toFixed(1)},${height} ${after} ${width},${height}`} fill={`url(#${id})`} />
      {marked ? <Polyline points={all} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={2} strokeLinejoin="round" /> : null}
      <Polyline points={marked ? after : all} fill="none" stroke={line} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      {marked ? (
        <>
          <Line x1={mx} x2={mx} y1={0} y2={height} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" />
          <Circle cx={mx} cy={my} r={6.5} fill={color ?? c.ink} stroke={c.card} strokeWidth={3} />
          {label ? (
            <>
              <Rect x={lx} y={ly} width={lw} height={22} rx={11} fill={color ?? c.ink} />
              <SvgText x={lx + lw / 2} y={ly + 15} textAnchor="middle" fontSize={11} fontWeight="800" fill={c.onColor}>{label}</SvgText>
            </>
          ) : null}
        </>
      ) : null}
    </Svg>
  )
}

/** hours since a moment, when it falls inside the chart's window */
export const hoursAgo = (at: number, points: number) => {
  const h = Math.round((Date.now() - at) / 3600_000)
  return h < points ? h : null
}
