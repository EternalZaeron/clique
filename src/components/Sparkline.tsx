import { useId } from 'react'
import { Text, View } from 'react-native'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import { num } from '../lib/theme'

/**
 * A line chart scaled to its own range: soft gradient fill under the line, a haloed dot on the latest value,
 * optional low/high labels on the left and a dashed zero line when the values cross zero.
 */
export function Sparkline({ values, width, height, color, muted, zeroColor, format, labels = true, fillOpacity = 0.22, stroke = 2.5, dot = true }: {
  values: number[]; width: number; height: number; color: string; muted?: string; zeroColor?: string; format?: (v: number) => string
  labels?: boolean; fillOpacity?: number; stroke?: number; dot?: boolean
}) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  const lo = Math.min(...values), hi = Math.max(...values)
  const pad = (hi - lo) * 0.18 || Math.abs(hi) * 0.05 || 0.1
  const min = lo - pad, max = hi + pad
  const gutter = labels && format ? 50 : 0
  const right = dot ? 8 : 1
  const top = dot ? 8 : 2
  const h = height - top
  const x = (i: number) => gutter + (i / (values.length - 1)) * (width - gutter - right)
  const y = (v: number) => top + h - ((v - min) / (max - min)) * h
  // smooth the line with a simple cardinal curve
  const pts = values.map((v, i) => [x(i), y(v)] as const)
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
  }
  const area = `${d} L${pts[pts.length - 1][0].toFixed(1)},${height} L${pts[0][0].toFixed(1)},${height} Z`
  const [lx, ly] = pts[pts.length - 1]
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={fillOpacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {zeroColor && min < 0 && max > 0 ? <Line x1={gutter} x2={width} y1={y(0)} y2={y(0)} stroke={zeroColor} strokeWidth={1} strokeDasharray="3 4" /> : null}
        {fillOpacity > 0 ? <Path d={area} fill={`url(#f${id})`} /> : null}
        <Path d={d} stroke={color} strokeWidth={stroke} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {dot ? <Circle cx={lx} cy={ly} r={9} fill={color} opacity={0.2} /> : null}
        {dot ? <Circle cx={lx} cy={ly} r={4.5} fill={color} /> : null}
      </Svg>
      {labels && format && muted ? (
        <>
          <Text style={[{ position: 'absolute', left: 0, top: y(hi) - 8, color: muted, fontSize: 11, fontWeight: '500' }, num]}>{format(hi)}</Text>
          <Text style={[{ position: 'absolute', left: 0, top: y(lo) - 8, color: muted, fontSize: 11, fontWeight: '500' }, num]}>{format(lo)}</Text>
        </>
      ) : null}
    </View>
  )
}
