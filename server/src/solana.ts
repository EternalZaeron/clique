// Reading Solana: checks that a tip really is a USDC transfer on chain before the clique hears about it.
import type { Env } from './lib'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

interface TokenBal { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string } }
interface ParsedTx { blockTime?: number | null; meta: { err: unknown; preTokenBalances?: TokenBal[]; postTokenBalances?: TokenBal[] } | null; transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[] } } }

async function rpc<T>(env: Env, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
  const j = (await r.json()) as { result?: T; error?: { message: string } }
  if (j.error) throw new Error(j.error.message)
  return j.result as T
}

/**
 * The USDC moved by transaction `sig` from `from` to `to`, in dollars, or an error saying what is wrong.
 * The app waits for confirmation before calling, but a node can lag a few seconds, so a missing transaction is retried.
 */
export async function usdcTransfer(env: Env, sig: string, from: string, to: string): Promise<number> {
  let tx: ParsedTx | null = null
  for (let i = 0; i < 6 && !tx; i++) {
    tx = await rpc<ParsedTx | null>(env, 'getTransaction', [sig, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]).catch(() => null)
    if (!tx) await new Promise((r) => setTimeout(r, 2000))
  }
  if (!tx || !tx.meta) throw new Error('That transaction is not on Solana yet. Try again in a moment')
  if (tx.meta.err) throw new Error('That transaction failed on Solana')
  // a tip is sent from the tip sheet and reported right away; an old payment between the two can't be passed off as one
  if (!tx.blockTime || Date.now() / 1000 - tx.blockTime > 15 * 60) throw new Error('That transaction is too old to count as a tip')
  if (!tx.transaction.message.accountKeys.some((k) => k.signer && k.pubkey === from)) throw new Error('That transaction was not signed by you')
  const delta = (owner: string) => {
    const sum = (l?: TokenBal[]) => (l ?? []).filter((b) => b.mint === USDC && b.owner === owner).reduce((s, b) => s + Number(b.uiTokenAmount.amount), 0)
    return (sum(tx!.meta!.postTokenBalances) - sum(tx!.meta!.preTokenBalances)) / 1e6
  }
  const got = delta(to), sent = -delta(from)
  if (got <= 0 || sent < got - 1e-6) throw new Error('That transaction does not send USDC to your friend')
  return Math.round(got * 100) / 100
}
