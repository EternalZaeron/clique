// Notifications on the phone: three Android channels, each with its own sound, and the phone's push token for our server.
// The channels themselves are created natively at app start (plugins/withNotificationChannels.js), so the sounds play on
// Xiaomi too; the ids here must match the ones there and the ones the server sends to.
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { api } from './api'

export const CHANNELS = { pings: 'clique_pings_v3', chat: 'clique_chat_v3', moments: 'clique_moments_v3' } as const

/** kept for the call sites: the native side has already made the channels by the time JS runs */
export async function setupChannels() {
  if (Platform.OS !== 'android') return
}

// the clique on screen right now; its chat and trades already show up live, so they don't pop up on top
let onScreen: string | null = null
export function setOnScreen(id: string | null) { onScreen = id }

// inside the app a ping always pops up; news from another clique pops up quietly
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const d = n.request.content.data ?? {}
    const loud = d.kind === 'pings'
    const show = loud || (typeof d.circle === 'string' && d.circle !== onScreen)
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: loud, shouldSetBadge: false }
  },
})

export type PushState = 'on' | 'denied' | 'unavailable'

/** asks for permission once, then hands the phone's push token to our server */
export async function registerForPush(): Promise<PushState> {
  if (Platform.OS !== 'android') return 'unavailable'
  await setupChannels()
  let { status } = await Notifications.getPermissionsAsync()
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
  if (status !== 'granted') return 'denied'
  try {
    const { data } = await Notifications.getDevicePushTokenAsync()
    await api.updateMe({ pushToken: String(data) })
    return 'on'
  } catch {
    return 'unavailable' // no Firebase config in this build yet
  }
}

/** tapping a notification opens the chat */
export function onNotificationTap(open: (circle: string | null) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const c = r.notification.request.content.data?.circle
    open(typeof c === 'string' ? c : null)
  })
  // the tap that launched the app from closed
  Notifications.getLastNotificationResponseAsync().then((r) => {
    const c = r?.notification.request.content.data?.circle
    if (r) open(typeof c === 'string' ? c : null)
  }).catch(() => {})
  return () => sub.remove()
}
