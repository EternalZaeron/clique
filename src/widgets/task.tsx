// Feeds the home-screen widgets: the launcher wakes this up (added, resized, every 30 minutes),
// and the app calls refreshWidgets() whenever something new arrives.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget'
import { API } from '../lib/api'
import { WIDGETS, type WData, type WidgetName } from './HomeWidgets'

const SESSION = 'clique.session.v1'
const CACHE = 'clique.widgets.v1'

async function load(): Promise<WData> {
  let token: string | null = null
  try { const raw = await AsyncStorage.getItem(SESSION); token = raw ? (JSON.parse(raw) as { token: string }).token : null } catch { token = null }
  if (!token) return { signedOut: true }
  try {
    // the clique the app last had open
    const pick = await AsyncStorage.getItem('clique.pick.v1').catch(() => null)
    const r = await fetch(`${API}/v1/widgets${pick ? `?circle=${encodeURIComponent(pick)}` : ''}`, { headers: { authorization: `Bearer ${token}` } })
    if (r.status === 401) return { signedOut: true }
    if (!r.ok) throw new Error(String(r.status))
    const d = (await r.json()) as WData
    await AsyncStorage.setItem(CACHE, JSON.stringify(d)).catch(() => {})
    return d
  } catch {
    // offline: keep showing the last good picture rather than a blank widget
    try { const cached = await AsyncStorage.getItem(CACHE); if (cached) return JSON.parse(cached) as WData } catch { /* fall through */ }
    return { offline: true }
  }
}

const render = (name: string, d: WData, w: number, h: number) => {
  const W = WIDGETS[name as WidgetName] ?? WIDGETS.CliqueMood
  return <W d={d} w={w} h={h} />
}

export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return
  const d = await load()
  renderWidget(render(widgetInfo.widgetName, d, widgetInfo.width, widgetInfo.height))
}

/** redraw every Clique widget on the home screen with fresh data */
export async function refreshWidgets() {
  const d = await load()
  await Promise.all((Object.keys(WIDGETS) as WidgetName[]).map((name) =>
    requestWidgetUpdate({ widgetName: name, renderWidget: (info) => render(name, d, info.width, info.height) }).catch(() => {})))
}
