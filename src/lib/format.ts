export const pct = (v: number, digits = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}%`

export function usd(v: number) {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`
  if (v >= 1e4) return `$${(v / 1e3).toFixed(0)}k`
  if (v >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  return `$${v.toFixed(2)}`
}

export function price(v: number) {
  if (!v || !isFinite(v)) return '—'
  if (v >= 100) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  if (v >= 1) return `$${v.toFixed(2)}`
  if (v >= 0.01) return `$${v.toFixed(4)}`
  const s = v.toPrecision(3)
  return `$${Number(s).toFixed(Math.min(12, Math.max(4, -Math.floor(Math.log10(v)) + 2)))}`
}

export function ago(t: number) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000))
  if (s < 60) return '1m' // shown as "1m ago"; never "now ago"
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.round(h / 24)}d`
}

export const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`

/** a buy in the first day of the coin's main pool, or before that pool existed (still on a launchpad) */
export function early(m: { kind: string; at: number; card?: { launchedAt?: number | null } }): string | null {
  const l = m.card?.launchedAt
  if (m.kind !== 'buy' || !l) return null
  const h = (m.at - l) / 3600_000
  if (h < 0) return 'Early: bought before it hit the big DEXes'
  if (h > 24) return null
  return `Early: bought ${h < 1 ? 'in the first hour' : `${Math.floor(h)}h after launch`}`
}
