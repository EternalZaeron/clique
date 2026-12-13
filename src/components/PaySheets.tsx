// Tipping a friend $1 and buying the coin they bought. Both end in the Seeker wallet, where the owner approves.
// In the demo nothing can be signed, so the sheets show the real price and say what would happen.
import { Ionicons } from '@expo/vector-icons'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from 'react-native'
import { api, type Moment } from '../lib/api'
import { decimals, quote, SOL, USDC, usePay, type Quote } from '../lib/pay'
import { errorText, isCancel } from '../lib/session'
import { short } from '../lib/format'
import { font, palette as c } from '../lib/theme'
import { Press, thud, tick } from './motion'
import { Sheet } from './ui'

type Step = { s: 'idle' } | { s: 'wallet' } | { s: 'chain' } | { s: 'done'; sig: string; note?: string } | { s: 'error'; msg: string }

const fmt = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString('en-US') : n >= 1 ? n.toFixed(2) : n.toPrecision(3))
const solscan = (sig: string) => Linking.openURL(`https://solscan.io/tx/${sig}`).catch(() => {})

function Big({ label, onPress, busy, disabled, tone = 'ink' }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; tone?: 'ink' | 'good' }) {
  return (
    <Press onPress={onPress} disabled={disabled || busy} label={label}
      style={{ height: 54, borderRadius: 27, backgroundColor: disabled ? c.raised : tone === 'good' ? c.good : c.ink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, marginTop: 18 }}>
      {busy ? <ActivityIndicator color={c.bg} /> : null}
      <Text style={{ fontFamily: font.heavy, fontSize: 17, color: disabled ? c.muted : c.bg }}>{label}</Text>
    </Press>
  )
}

function Progress({ step, what }: { step: Step; what: string }) {
  if (step.s === 'wallet') return <Line icon="wallet-outline" text="Approve it in your wallet" />
  if (step.s === 'chain') return <Line icon="time-outline" text={`Waiting for Solana to confirm the ${what}…`} spin />
  if (step.s === 'error') return <Line icon="alert-circle-outline" text={step.msg} tone={c.bad} />
  return null
}
function Line({ icon, text, tone = c.muted, spin }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; tone?: string; spin?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
      {spin ? <ActivityIndicator size="small" color={tone} /> : <Ionicons name={icon} size={18} color={tone} />}
      <Text style={{ flex: 1, fontFamily: font.bodyBold, fontSize: 14, color: tone }}>{text}</Text>
    </View>
  )
}
function Done({ title, body, sig, onClose }: { title: string; body: string; sig: string; onClose: () => void }) {
  return (
    <View>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.goodSoft, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 4 }}>
        <Ionicons name="checkmark" size={30} color={c.good} />
      </View>
      <Text style={{ fontFamily: font.heavy, fontSize: 20, color: c.ink, textAlign: 'center', marginTop: 12 }}>{title}</Text>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, textAlign: 'center', marginTop: 6, lineHeight: 21 }}>{body}</Text>
      <Pressable onPress={() => solscan(sig)} style={{ alignSelf: 'center', paddingVertical: 10, marginTop: 4 }}>
        <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.violet }}>View on Solscan</Text>
      </Pressable>
      <Big label="Done" onPress={onClose} />
    </View>
  )
}

/** $1 in USDC to the friend who shared this moment */
// dollars the wallet already sent, by moment: reopening the sheet must never send a second one
const sentTips = new Map<string, string>()

export function TipSheet({ m, name, live, circleId, onClose, onTipped }: { m: Moment | null; name: string; live: boolean; circleId: string; onClose: () => void; onTipped: (momentId: string, usd: number, tx: string) => void }) {
  const pay = usePay()
  const [step, setStep] = useState<Step>({ s: 'idle' })
  const [bal, setBal] = useState<{ sol: number | null; usdc: number | null } | null>(null)
  // once the wallet has sent the dollar, a retry only records it; it never sends a second one
  const [sent, setSent] = useState<string | null>(null)
  useEffect(() => {
    if (!m) return
    setStep({ s: 'idle' }); setBal(null); setSent(sentTips.get(m.id) ?? null)
    if (live) pay.balances().then(setBal).catch(() => {})
  }, [m?.id])
  if (!m) return null
  const busy = step.s === 'wallet' || step.s === 'chain'
  const close = () => { if (!busy) onClose() }
  const usdc = bal?.usdc ?? null
  const lack = sent ? null : usdc !== null && usdc < 1 ? 'Not enough USDC' : bal?.sol != null && bal.sol < 0.003 ? 'Need a little SOL for fees' : null

  const send = async () => {
    let sig = sent
    try {
      if (!sig) {
        setStep({ s: 'wallet' })
        sig = await pay.tip(m.wallet, 1)
        sentTips.set(m.id, sig); setSent(sig)
      }
      setStep({ s: 'chain' })
      await pay.confirmed(sig).catch(() => false) // the server checks the chain itself; this just gives it a head start
      await api.tip(circleId, m.id, 1, sig)
      sentTips.delete(m.id); onTipped(m.id, 1, sig); thud()
      setStep({ s: 'done', sig })
    } catch (e) {
      setStep(isCancel(e) && !sig ? { s: 'idle' } : { s: 'error', msg: sig ? `Your $1 was sent, but the clique hasn't seen it yet. ${errorText(e)}` : errorText(e) })
    }
  }

  return (
    <Sheet visible footer={false} onClose={close} title={step.s === 'done' ? 'Tip sent' : `Tip ${name} $1`}>
      {step.s === 'done' ? (
        <Done title={`${name} got your $1`} body="The tip is in the clique chat, and it's theirs on Solana now." sig={step.sig} onClose={onClose} />
      ) : (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 15, color: c.muted, lineHeight: 21 }}>
            {live ? `1 USDC goes straight from your wallet to ${name}'s (${short(m.wallet)}) on Solana. Clique never holds it.` : 'In the app, your wallet opens to approve sending 1 USDC on Solana, and the tip shows up in the clique chat. The demo has no wallet, so nothing is sent here.'}
          </Text>
          {live ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: c.raised }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted }}>Your USDC</Text>
              <Text style={{ fontFamily: font.mono, fontSize: 14, color: usdc !== null && usdc < 1 ? c.bad : c.ink }}>{usdc === null ? '…' : `$${usdc.toFixed(2)}`}</Text>
            </View>
          ) : null}
          <Progress step={step} what="tip" />
          {live ? <Big label={sent ? 'Try recording it again' : lack ?? 'Send $1'} onPress={send} busy={busy} disabled={!!lack} tone="good" /> : <Big label="Got it" onPress={onClose} />}
        </View>
      )}
    </Sheet>
  )
}

const AMOUNTS = [5, 10, 25]
const MIN_BUY = 1, MAX_BUY = 5000

/** buy the coin from this moment through Jupiter, paying in USDC or SOL */
export function BuySheet({ m, live, onClose, onBought }: { m: Moment | null; live: boolean; onClose: () => void; onBought?: () => void }) {
  const pay = usePay()
  const [usd, setUsd] = useState(10)
  const [payWith, setPayWith] = useState<'USDC' | 'SOL'>('USDC')
  const [q, setQ] = useState<Quote | null>(null)
  const [qErr, setQErr] = useState<string | null>(null)
  const [solPrice, setSolPrice] = useState<number | null>(null)
  const [solFail, setSolFail] = useState(false)
  const [bal, setBal] = useState<{ sol: number | null; usdc: number | null } | null>(null)
  const [step, setStep] = useState<Step>({ s: 'idle' })
  const [dec, setDec] = useState<number | null>(null)
  // your own amount: typed in dollars, any value from $1 to $5,000
  const [custom, setCustom] = useState<string | null>(null)
  const typed = custom !== null ? Number(custom.replace(',', '.')) : null
  const typedOk = typed !== null && isFinite(typed) && typed >= MIN_BUY && typed <= MAX_BUY
  const seq = useRef(0)

  useEffect(() => {
    if (!m) return
    setStep({ s: 'idle' }); setQ(null); setBal(null); setDec(null); setUsd(10); setCustom(null); setPayWith('USDC'); setSolFail(false)
    decimals(m.token.address).then(setDec).catch(() => {})
    quote(SOL, USDC, 1_000_000_000n).then((r) => setSolPrice(Number(r.outAmount) / 1e6)).catch(() => setSolFail(true))
    if (live) pay.balances().then((b) => { setBal(b); if (b.usdc !== null && b.usdc < 5 && (b.sol ?? 0) > 0.05) setPayWith('SOL') }).catch(() => {})
  }, [m?.id])

  // a fresh Jupiter price whenever the amount or the coin you pay with changes
  useEffect(() => {
    if (!m) return
    const n = ++seq.current
    setQ(null); setQErr(null)
    if (custom !== null && !typedOk) { setQErr(custom.trim() ? `Enter an amount from $${MIN_BUY} to $${MAX_BUY.toLocaleString('en-US')}` : 'Enter an amount'); return }
    if (payWith === 'SOL' && !solPrice) { if (solFail) setQErr('Could not get the SOL price. Pay with USDC or try again'); return }
    const amount = payWith === 'USDC' ? BigInt(Math.round(usd * 1e6)) : BigInt(Math.round((usd / solPrice!) * 1e9))
    const input = payWith === 'USDC' ? USDC : SOL
    if (input === m.token.address) { setQErr(`You already pay in ${m.token.symbol}. Pick the other coin`); return }
    // while typing, wait for a pause before asking Jupiter
    const t = setTimeout(() => quote(input, m.token.address, amount).then((r) => n === seq.current && setQ(r)).catch((e) => n === seq.current && setQErr(errorText(e))), custom !== null ? 400 : 0)
    return () => clearTimeout(t)
  }, [m?.id, usd, payWith, solPrice, solFail, custom !== null && typedOk])

  if (!m) return null
  const busy = step.s === 'wallet' || step.s === 'chain'
  const close = () => { if (!busy) onClose() }
  const impact = q ? Number(q.priceImpactPct) * 100 : 0
  // exactly what Jupiter quotes, in coins; the price estimate only while the coin's decimals are loading
  const getAmt = q && dec !== null ? Number(q.outAmount) / 10 ** dec : m.token.priceUsd ? (usd * (1 - impact / 100)) / m.token.priceUsd : null
  // an unknown balance never blocks: the wallet itself will say if it's short
  const lack = !bal ? null
    : payWith === 'USDC' && bal.usdc !== null && bal.usdc < usd ? 'Not enough USDC'
    : payWith === 'SOL' && bal.sol !== null && solPrice && bal.sol < usd / solPrice + 0.01 ? 'Not enough SOL'
    : bal.sol !== null && bal.sol < 0.01 ? 'Need ~0.01 SOL for fees' : null

  const buy = async () => {
    if (!q) return
    setStep({ s: 'wallet' })
    try {
      const sig = await pay.swap(q, m.token.address)
      setStep({ s: 'chain' })
      if (!(await pay.confirmed(sig))) throw new Error('Solana is slow to confirm. Check Solscan in a minute')
      thud()
      setStep({ s: 'done', sig }); onBought?.()
    } catch (e) {
      setStep(isCancel(e) ? { s: 'idle' } : { s: 'error', msg: errorText(e) })
    }
  }

  return (
    <Sheet visible footer={false} onClose={close} title={step.s === 'done' ? `You bought ${m.token.symbol}` : `Buy ${m.token.symbol} too`}>
      {step.s === 'done' ? (
        <Done title={getAmt ? `About ${fmt(getAmt)} ${m.token.symbol} is yours` : 'The swap went through'} body="In a minute or two it shows up on your feed, ready to share with the clique, and in Your coins on the Me tab." sig={step.sig} onClose={onClose} />
      ) : (
        <View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {AMOUNTS.map((a) => {
              const on = custom === null && usd === a
              return (
                <Pressable key={a} onPress={() => { tick(); setCustom(null); setUsd(a) }} disabled={busy} accessibilityLabel={`$${a}`}
                  style={{ flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : c.raised }}>
                  <Text style={{ fontFamily: font.heavy, fontSize: 16, color: on ? c.bg : c.ink }}>${a}</Text>
                </Pressable>
              )
            })}
            <Pressable onPress={() => { tick(); if (custom === null) setCustom('') }} disabled={busy} accessibilityLabel="Your own amount"
              style={{ flex: 1.2, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: custom !== null ? c.ink : c.raised }}>
              <Text style={{ fontFamily: font.heavy, fontSize: 16, color: custom !== null ? c.bg : c.ink }}>Other</Text>
            </Pressable>
          </View>
          {custom !== null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, height: 52, borderRadius: 26, backgroundColor: c.raised, paddingHorizontal: 20 }}>
              <Text style={{ fontFamily: font.numBold, fontSize: 20, color: c.muted }}>$</Text>
              <TextInput value={custom} autoFocus keyboardType="decimal-pad" placeholder="0" placeholderTextColor={c.muted} editable={!busy} maxLength={7}
                onChangeText={(t) => { const v = t.replace(/[^0-9.,]/g, ''); setCustom(v); const nv = Number(v.replace(',', '.')); if (isFinite(nv) && nv >= MIN_BUY && nv <= MAX_BUY) setUsd(Math.round(nv * 100) / 100) }}
                style={{ flex: 1, minWidth: 0, marginLeft: 6, fontFamily: font.numBold, fontSize: 20, color: c.ink }} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted, marginRight: 4 }}>Pay with</Text>
            {(['USDC', 'SOL'] as const).map((p) => (
              <Pressable key={p} onPress={() => { tick(); setPayWith(p) }} disabled={busy}
                style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', borderWidth: 1.5, borderColor: payWith === p ? c.ink : c.line }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: payWith === p ? c.ink : c.muted }}>{p}{bal ? (p === 'USDC' ? (bal.usdc !== null ? `  $${bal.usdc.toFixed(2)}` : '') : (bal.sol !== null ? `  ${bal.sol.toFixed(3)}` : '')) : ''}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: c.raised, gap: 8 }}>
            {qErr ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad }}>{qErr}</Text> : (
              <>
                <Row k="You get about" v={q && getAmt ? `${fmt(getAmt)} ${m.token.symbol}` : '…'} />
                <Row k="Price impact" v={q ? `${impact < 0.01 ? '<0.01' : impact.toFixed(2)}%` : '…'} warn={impact > 3} />
                <Row k="Max slippage" v="1%" />
              </>
            )}
          </View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 8 }}>Best route by Jupiter. Prices by CoinGecko.</Text>

          <Progress step={step} what="swap" />
          {live
            ? <Big label={lack ?? `Buy for $${usd}`} onPress={buy} busy={busy} disabled={!q || !!lack || (custom !== null && !typedOk)} />
            : <><Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted, marginTop: 14, lineHeight: 20 }}>This is a live Jupiter price. In the app, your wallet opens to approve the swap. The demo has no wallet, so nothing is bought here.</Text><Big label="Got it" onPress={onClose} /></>}
        </View>
      )}
    </Sheet>
  )
}

function Row({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted }}>{k}</Text>
      <Text style={{ fontFamily: font.mono, fontSize: 14, color: warn ? c.bad : c.ink }}>{v}</Text>
    </View>
  )
}

export interface Holding { mint: string; raw: bigint; decimals: number; amount: number; symbol: string; image: string | null; priceUsd: number }
const PARTS = [25, 50, 100]

/** sell some or all of a coin you hold, for USDC or SOL, through Jupiter */
export function SellSheet({ h, onClose, onSold }: { h: Holding | null; onClose: () => void; onSold: () => void }) {
  const pay = usePay()
  const [part, setPart] = useState(100)
  const [to, setTo] = useState<'USDC' | 'SOL'>('USDC')
  const [q, setQ] = useState<Quote | null>(null)
  const [qErr, setQErr] = useState<string | null>(null)
  const [step, setStep] = useState<Step>({ s: 'idle' })
  const seq = useRef(0)
  useEffect(() => { if (h) { setPart(100); setTo('USDC'); setStep({ s: 'idle' }) } }, [h?.mint])
  useEffect(() => {
    if (!h) return
    const n = ++seq.current
    setQ(null); setQErr(null)
    const out = to === 'USDC' ? USDC : SOL
    if (out === h.mint) { setQErr('Pick the other coin to sell for'); return }
    const amount = part === 100 ? h.raw : (h.raw * BigInt(part)) / 100n
    if (amount <= 0n) { setQErr('Too little to sell'); return }
    quote(h.mint, out, amount).then((r) => n === seq.current && setQ(r)).catch((e) => n === seq.current && setQErr(errorText(e)))
  }, [h?.mint, part, to])
  if (!h) return null
  const busy = step.s === 'wallet' || step.s === 'chain'
  const outDec = to === 'USDC' ? 6 : 9
  const get = q ? Number(q.outAmount) / 10 ** outDec : null
  const impact = q ? Number(q.priceImpactPct) * 100 : 0
  const sell = async () => {
    if (!q) return
    setStep({ s: 'wallet' })
    try {
      const sig = await pay.swap(q, to === 'USDC' ? USDC : SOL)
      setStep({ s: 'chain' })
      if (!(await pay.confirmed(sig))) throw new Error('Solana is slow to confirm. Check Solscan in a minute')
      thud(); setStep({ s: 'done', sig }); onSold()
    } catch (e) {
      setStep(isCancel(e) ? { s: 'idle' } : { s: 'error', msg: errorText(e) })
    }
  }
  return (
    <Sheet visible footer={false} onClose={() => !busy && onClose()} title={step.s === 'done' ? `You sold ${h.symbol}` : `Sell ${h.symbol}`}>
      {step.s === 'done' ? (
        <Done title={get ? `About ${fmt(get)} ${to} is yours` : 'The swap went through'} body="Your balance updates in a few seconds." sig={step.sig} onClose={onClose} />
      ) : (
        <View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted }}>You have {fmt(h.amount)} {h.symbol}{h.priceUsd ? `, about $${fmt(h.amount * h.priceUsd)}` : ''}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {PARTS.map((p) => (
              <Pressable key={p} onPress={() => { tick(); setPart(p) }} disabled={busy}
                style={{ flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: part === p ? c.ink : c.raised }}>
                <Text style={{ fontFamily: font.heavy, fontSize: 16, color: part === p ? c.bg : c.ink }}>{p === 100 ? 'All' : `${p}%`}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
            <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.muted, marginRight: 4 }}>Get</Text>
            {(['USDC', 'SOL'] as const).map((p) => (
              <Pressable key={p} onPress={() => { tick(); setTo(p) }} disabled={busy}
                style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', borderWidth: 1.5, borderColor: to === p ? c.ink : c.line }}>
                <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: to === p ? c.ink : c.muted }}>{p}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: c.raised, gap: 8 }}>
            {qErr ? <Text style={{ fontFamily: font.bodyBold, fontSize: 14, color: c.bad }}>{qErr}</Text> : (
              <>
                <Row k="You get about" v={get !== null ? `${fmt(get)} ${to}` : '…'} />
                <Row k="Price impact" v={q ? `${impact < 0.01 ? '<0.01' : impact.toFixed(2)}%` : '…'} warn={impact > 3} />
                <Row k="Max slippage" v="1%" />
              </>
            )}
          </View>
          <Text style={{ fontFamily: font.bodyMedium, fontSize: 12, color: c.muted, marginTop: 8 }}>Best route by Jupiter. Prices by CoinGecko.</Text>
          <Progress step={step} what="swap" />
          <Big label={part === 100 ? `Sell all ${h.symbol}` : `Sell ${part}%`} onPress={sell} busy={busy} disabled={!q} />
        </View>
      )}
    </Sheet>
  )
}
