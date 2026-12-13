// Money moves from the phone's own wallet: a $1 USDC tip to a friend, and buying a coin through Jupiter.
// Clique never holds funds; every transfer is a transaction the Seeker wallet shows and the owner approves.
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'
import {
  address, appendTransactionMessageInstructions, compileTransaction, createTransactionMessage, getBase58Decoder, getBase64Encoder,
  getBase64EncodedWireTransaction, getTransactionDecoder, pipe, setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash,
  type Address, type Instruction, type Transaction,
} from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useCallback } from 'react'
import { ME } from './api'

export const USDC = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
export const SOL = address('So11111111111111111111111111111111111111112')
const JUP = 'https://lite-api.jup.ag/swap/v1'

export interface Quote { inAmount: string; outAmount: string; priceImpactPct: string; inputMint: string; outputMint: string; [k: string]: unknown }

/** what Jupiter would give right now for `amount` (in the input coin's smallest units) */
export async function quote(inputMint: string, outputMint: string, amount: bigint, slippageBps = 100): Promise<Quote> {
  const r = await fetch(`${JUP}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`)
  const j = await r.json()
  if (!r.ok || j.error) throw new Error(j.error === 'Could not find any route' || /route/i.test(String(j.error)) ? 'Jupiter has no route for this coin right now' : 'Could not get a price from Jupiter')
  return j as Quote
}

const places: Record<string, number> = { [USDC]: 6, [SOL]: 9 }
/** how many decimal places a coin has, so Jupiter's raw amounts can be shown as coins */
export async function decimals(mint: string): Promise<number | null> {
  if (places[mint] !== undefined) return places[mint]
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`).then((x) => x.json()).catch(() => [])
  const t = (r as { id: string; decimals: number }[]).find((x) => x.id === mint)
  if (t) places[mint] = t.decimals
  return t?.decimals ?? null
}

// a priority fee, so a busy network doesn't drop the transaction: 50,000 micro-lamports per unit is a fraction of a cent here
const PRIORITY = 50_000n
const CB = address('ComputeBudget111111111111111111111111111111')
const cuLimit = (units: number): Instruction => { const d = new Uint8Array(5); d[0] = 2; new DataView(d.buffer).setUint32(1, units, true); return { programAddress: CB, accounts: [], data: d } }
const cuPrice = (micro: bigint): Instruction => { const d = new Uint8Array(9); d[0] = 3; new DataView(d.buffer).setBigUint64(1, micro, true); return { programAddress: CB, accounts: [], data: d } }

export function usePay() {
  const w = useMobileWallet()

  /**
   * The wallet signs; we send it ourselves through our RPC and keep re-sending every 2 s until Solana confirms it.
   * A wallet that can only sign-and-send does it its own way instead. Returns the signature.
   */
  const submit = useCallback(async (tx: Transaction, owner: Address, lastValid?: bigint): Promise<string> => {
    let signed: Transaction
    try {
      signed = await w.signTransactions(tx)
    } catch (e) {
      // only fall back when the wallet doesn't offer plain signing; a cancel stays a cancel
      if (!/support|implement|not found|-32601/i.test(String((e as Error)?.message ?? e))) throw e
      const { context: { slot } } = await w.client.rpc.getLatestBlockhash().send()
      const [sig] = await w.signAndSendTransactions([tx], slot)
      return getBase58Decoder().decode(sig)
    }
    const raw = signed.signatures[owner]
    if (!raw) throw new Error('The wallet did not sign this')
    const sig = getBase58Decoder().decode(raw)
    const wire = getBase64EncodedWireTransaction(signed)
    const dropped = new Error('It did not go through and nothing was charged. Try again')
    for (let i = 0; i < 45; i++) {
      await w.client.rpc.sendTransaction(wire, { encoding: 'base64', skipPreflight: true, maxRetries: 0n }).send().catch(() => null)
      await new Promise((r) => setTimeout(r, 2000))
      const s = await w.client.rpc.getSignatureStatuses([sig as never], { searchTransactionHistory: false }).send().catch(() => null)
      const v = s?.value[0]
      if (v?.err) throw new Error('The swap failed on Solana, usually because the price moved. Only the network fee was charged. Try again')
      if (v && (v.confirmationStatus === 'confirmed' || v.confirmationStatus === 'finalized')) return sig
      // past its blockhash and still unseen: it can never land now
      if (!v && lastValid && i % 3 === 2) {
        const h = await w.client.rpc.getBlockHeight().send().catch(() => null)
        if (h !== null && h > lastValid) throw dropped
      }
    }
    return sig // not confirmed within a minute: the caller checks once more and tells the person to look on Solscan
  }, [w])

  /** the wallet's address, asking the wallet to reconnect if this session lost it */
  const me = useCallback(async (): Promise<Address> => {
    const a = (w.account ?? (await w.connect())).address
    // money only ever leaves the wallet you signed in with
    if (a !== ME) throw new Error('Your wallet is on a different account than the one you signed in with. Sign out and sign in again')
    return a
  }, [w])

  /** SOL and USDC on hand, for showing what you can spend; null when the network couldn't say */
  const balances = useCallback(async () => {
    const owner = await me()
    const [sol, usdc] = await Promise.all([
      w.client.rpc.getBalance(owner).send().then((r) => Number(r.value) / 1e9).catch(() => null),
      w.client.rpc.getTokenAccountsByOwner(owner, { mint: USDC }, { encoding: 'jsonParsed' }).send()
        .then((r) => r.value.reduce((s, a) => s + Number((a.account.data as { parsed: { info: { tokenAmount: { uiAmount: number } } } }).parsed.info.tokenAmount.uiAmount ?? 0), 0) as number | null)
        .catch(() => null),
    ])
    return { sol, usdc }
  }, [w, me])

  /** send `usd` USDC to a friend; creates their USDC account first if they never had one. Returns the signature */
  const tip = useCallback(async (to: string, usd: number) => {
    const owner = await me()
    const { value: blockhash } = await w.client.rpc.getLatestBlockhash().send()
    const signer = { address: owner } as never
    const [from] = await findAssociatedTokenPda({ owner, mint: USDC, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    const [dest] = await findAssociatedTokenPda({ owner: address(to), mint: USDC, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => appendTransactionMessageInstructions([
        cuLimit(60_000), cuPrice(PRIORITY),
        getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: dest, owner: address(to), mint: USDC }),
        getTransferCheckedInstruction({ source: from, mint: USDC, destination: dest, authority: signer, amount: BigInt(Math.round(usd * 1e6)), decimals: 6 }),
      ], m),
      (m) => setTransactionMessageFeePayer(owner, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    )
    return submit(compileTransaction(msg), owner, blockhash.lastValidBlockHeight)
  }, [w, me, submit])

  /** turn a Jupiter quote into a swap the wallet signs and sends. Returns the signature */
  const swap = useCallback(async (q: Quote, want: string) => {
    // only ever sign a swap into the coin the person chose, at the slippage the sheet shows
    if (q.outputMint !== want) throw new Error('The price changed coins. Close and try again')
    const owner = await me()
    const r = await fetch(`${JUP}/swap`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      // an explicit priority fee: Jupiter's "auto" leaves it out here, and transactions without one get dropped when Solana is busy
      body: JSON.stringify({ quoteResponse: q, userPublicKey: owner, dynamicComputeUnitLimit: true, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'veryHigh' } } }),
    })
    const j = await r.json()
    if (!r.ok || !j.swapTransaction) throw new Error('Jupiter could not build this swap. Try again')
    const tx = getTransactionDecoder().decode(getBase64Encoder().encode(j.swapTransaction))
    return submit(tx, owner, j.lastValidBlockHeight ? BigInt(j.lastValidBlockHeight) : undefined)
  }, [w, me, submit])

  /** wait until the network has confirmed a transaction, up to ~40 s */
  const confirmed = useCallback(async (sig: string) => {
    for (let i = 0; i < 20; i++) {
      const s = await w.client.rpc.getSignatureStatuses([sig as never]).send().catch(() => null)
      const v = s?.value[0]
      if (v?.err) throw new Error('The transaction failed on Solana')
      if (v && (v.confirmationStatus === 'confirmed' || v.confirmationStatus === 'finalized')) return true
      await new Promise((res) => setTimeout(res, 2000))
    }
    return false
  }, [w])

  /** coins the wallet holds right now, straight from the chain (both token programs), with raw amounts for selling */
  const holdings = useCallback(async () => {
    const owner = await me()
    const programs = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
    const lists = await Promise.all(programs.map((p) => w.client.rpc.getTokenAccountsByOwner(owner, { programId: address(p) }, { encoding: 'jsonParsed' }).send()))
    const by = new Map<string, { mint: string; raw: bigint; decimals: number; amount: number }>()
    for (const l of lists) for (const a of l.value) {
      const info = (a.account.data as { parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmount: number | null } } } }).parsed.info
      const raw = BigInt(info.tokenAmount.amount)
      if (raw === 0n || info.mint === USDC) continue
      const prev = by.get(info.mint)
      by.set(info.mint, { mint: info.mint, raw: (prev?.raw ?? 0n) + raw, decimals: info.tokenAmount.decimals, amount: (prev?.amount ?? 0) + (info.tokenAmount.uiAmount ?? 0) })
    }
    return [...by.values()]
  }, [w, me])

  return { tip, swap, balances, confirmed, holdings }
}
