import { kv } from './store'
// Push notifications, straight to Firebase Cloud Messaging (HTTP v1) with our own service account.
// Each kind goes to its own Android channel; the phone decides sound and vibration per channel:
//   pings  → loud: the long "soft glitch" sound, long vibration, over Do Not Disturb
//   chat   → an ordinary message pop, like any chat app
//   moments → a friend shared a trade, ordinary
// A friend who switched loud pings off still hears pings, just as ordinary chat notifications.
import type { Env } from './lib'

type Channel = 'pings' | 'moments' | 'chat'
interface Prefs { pushToken?: string; loudPings?: boolean; mutedChats?: string[] }

export async function push(env: Env, wallets: string[], n: { title: string; body: string; channel: Channel; data?: Record<string, unknown> }) {
  if (!wallets.length) return
  const circle = typeof n.data?.circle === 'string' ? n.data.circle : null
  const sends: Promise<unknown>[] = []
  for (const w of wallets) {
    const u = await kv(env).get<Prefs>(`user:${w}`, 'json')
    if (!u?.pushToken) continue
    if (n.channel === 'chat' && circle && u.mutedChats?.includes(circle)) continue
    const channel: Channel = n.channel === 'pings' && u.loudPings === false ? 'chat' : n.channel
    sends.push(send(env, w, u.pushToken, { ...n, channel }).catch(() => {}))
  }
  await Promise.all(sends)
}

/** one notification to one phone */
export async function send(env: Env, wallet: string, token: string, n: { title: string; body: string; channel: Channel; data?: Record<string, unknown> }) {
  const loud = n.channel === 'pings'
  const data = Object.fromEntries(Object.entries({ ...n.data, kind: n.channel }).map(([k, v]) => [k, String(v)]))
  if (token.startsWith('ExponentPushToken')) {
    await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: token, title: n.title, body: n.body, data, channelId: `clique_${n.channel}_v3`, priority: loud ? 'high' : 'default' }) })
    return
  }
  const sa = serviceAccount(env)
  if (!sa) return // Firebase not configured yet
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken(sa)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: n.title, body: n.body },
        data,
        android: {
          priority: 'HIGH',
          // a newer ping replaces an older one from the same clique instead of stacking
          collapse_key: loud ? `ping-${data.circle ?? ''}` : undefined,
          notification: { channel_id: `clique_${n.channel}_v3`, sound: loud ? 'clique_ping' : 'clique_message', notification_priority: loud ? 'PRIORITY_MAX' : 'PRIORITY_DEFAULT', visibility: 'PUBLIC', tag: loud ? `ping-${data.circle ?? ''}` : undefined },
        },
      },
    }),
  })
  // the app was uninstalled or the token rotated: forget it so we stop trying
  if (r.status === 404 || r.status === 400) {
    const err = await r.text()
    if (/UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT.*token/i.test(err)) {
      await kv(env).edit(`user:${wallet}`, { unsetIf: { pushToken: token } })
    }
  }
}

// ---- Google service-account auth: a signed JWT traded for a one-hour access token ----
interface ServiceAccount { project_id: string; client_email: string; private_key: string; token_uri?: string }
let cached: { token: string; exp: number } | null = null

function serviceAccount(env: Env): ServiceAccount | null {
  if (!env.FCM_SA) return null
  try { return JSON.parse(env.FCM_SA) as ServiceAccount } catch { return null }
}

const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b)
  let s = ''
  for (const x of bytes) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function accessToken(sa: ServiceAccount) {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const aud = sa.token_uri ?? 'https://oauth2.googleapis.com/token'
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud, iat: now, exp: now + 3600 }))}`
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
  const r = await fetch(aud, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${b64url(sig)}` })
  if (!r.ok) throw new Error(`Google auth ${r.status}`)
  const j = (await r.json()) as { access_token: string; expires_in: number }
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return cached.token
}
