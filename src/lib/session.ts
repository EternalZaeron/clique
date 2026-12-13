// Signing in: the Seeker wallet signs a one-time message from our server, and the server hands back a session token.
// The token is kept on the phone so the app opens straight into your clique next time.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { getBase58Decoder } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useCallback, useEffect, useState } from 'react'
import { api, DEMO_ME, setMe, setToken, type Profile } from './api'

const KEY = 'clique.session.v1'
export interface Session { token: string; wallet: string }

/** the token carries its own expiry: "<wallet>.<expiresAtMs>.<sig>" */
const fresh = (t: string) => Number(t.split('.')[1] ?? 0) > Date.now() + 60_000

export function isCancel(error: unknown) {
  const code = error !== null && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
  const message = error instanceof Error ? error.message : ''
  return code === 'ERROR_ASSOCIATION_CANCELLED' || message.includes('CancellationException') || message.includes('cancelled by user') || message.includes('declined')
}

export function errorText(error: unknown) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message)
  return typeof error === 'string' && error ? error : 'Something went wrong'
}

export function useSession() {
  const wallet = useMobileWallet()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const s = raw ? (JSON.parse(raw) as Session) : null
        if (s && fresh(s.token)) { setToken(s.token); setMe(s.wallet); setSession(s) }
      })
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  /** returns the profile on success, null if the person backed out of the wallet */
  const signIn = useCallback(async (): Promise<Profile | null> => {
    setBusy(true)
    try {
      const account = wallet.account ?? (await wallet.connect())
      const address = String(account.address)
      const { message } = await api.authMessage(address)
      const sig = await wallet.signMessages(new TextEncoder().encode(message))
      const { token, profile } = await api.authVerify(address, message, getBase58Decoder().decode(sig))
      const s = { token, wallet: address }
      setToken(token); setMe(address); setSession(s)
      await AsyncStorage.setItem(KEY, JSON.stringify(s))
      return profile
    } catch (e) {
      if (isCancel(e)) return null
      throw e
    } finally {
      setBusy(false)
    }
  }, [wallet])

  const signOut = useCallback(async () => {
    // this phone stops getting the wallet's notifications before the session is gone
    await api.updateMe({ pushToken: '' }).catch(() => {})
    await AsyncStorage.removeItem(KEY)
    setToken(null); setMe(DEMO_ME); setSession(null)
    try { await wallet.disconnect() } catch { /* already gone */ }
  }, [wallet])

  return { session, ready, busy, signIn, signOut }
}
