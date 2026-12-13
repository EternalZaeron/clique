// Seeker touches, both read from mainnet for a wallet that already proved itself at sign-in:
// does it hold a Seeker Genesis Token (one per Seeker phone), and has it picked a primary .skr name.
import { getPrimarySkrDomain, getSkrDomains } from '@solana-mobile/skr-domain'
import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token'
import { address, createSolanaRpc } from '@solana/kit'
import type { Env } from './lib'
import { kv } from './store'

export interface SeekerInfo { seeker: boolean; skr: string | null; at: number }

/** cached for 6 hours. A failed lookup keeps the last good answer instead of wiping it */
export async function seekerInfo(env: Env, wallet: string): Promise<SeekerInfo | null> {
  const key = `seeker:${wallet}`
  const hit = await kv(env).get<SeekerInfo>(key, 'json')
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit
  const rpc = createSolanaRpc(env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com')
  try {
    const w = address(wallet)
    // the name the owner chose, else the one they own (most Seeker owners keep the single name they got at setup).
    // Anyone can send a .skr to any wallet, so the app shows it beside the address, never in place of the person's name
    const [seeker, primary] = await Promise.all([hasSeekerGenesisToken(rpc, w), getPrimarySkrDomain(rpc, w)])
    const skr = primary ?? (await getSkrDomains(rpc, w))[0] ?? null
    const info: SeekerInfo = { seeker, skr, at: Date.now() }
    await kv(env).put(key, JSON.stringify(info), { expirationTtl: 30 * 86400 })
    return info
  } catch {
    return hit
  }
}
