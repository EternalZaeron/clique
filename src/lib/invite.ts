// An invite link (huddle://join/CODE, opened from the https page) waits here until the app can use it:
// right away when signed in, or right after sign-in.
let pending: string | null = null
const subs = new Set<(code: string | null) => void>()
export const INVITE_PAGE = (api: string, code: string) => `${api}/join/${encodeURIComponent(code)}`
export function setPendingInvite(code: string | null) { pending = code && /^[A-Za-z0-9]{4,20}$/.test(code) ? code : null; subs.forEach((f) => f(pending)) }
export function takePendingInvite() { const c = pending; pending = null; return c }
export function onPendingInvite(f: (code: string | null) => void) { subs.add(f); f(pending); return () => { subs.delete(f) } }
