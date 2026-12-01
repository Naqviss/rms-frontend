/**
 * RMS-managed sessions (Phase 4B/4M): the backend issues the access and refresh tokens itself
 * (`/api/auth/*`); Supabase Auth is no longer involved in identity.
 *
 *  - Two realms are kept apart: `staff` (tenant admins, employees, platform operators) and
 *    `customer` (storefront accounts). A customer token is never sent to staff routes.
 *  - Refresh tokens rotate on every use. Refreshes are serialized per realm so concurrent
 *    requests never present an already-rotated token (which the server treats as reuse and
 *    answers by revoking the whole family).
 *  - Tokens live in localStorage so a reload restores the session; they never go into URLs,
 *    logs or error messages.
 */
import { config } from '@/lib/config'
import type { AuthAccountResponseDto, SessionResponseDto } from '@/services/api/generated/schemas'

export type AccountType = AuthAccountResponseDto['account_type']
export type Realm = 'staff' | 'customer'

export interface AuthSession {
  access_token: string
  refresh_token: string
  /** Unix seconds. */
  expires_at: number
  refresh_expires_at: string
  account: AuthAccountResponseDto
  /** The email or phone the user signed in with (display only). */
  contact: string | null
}

const keyFor = (realm: Realm) => `${config.storagePrefix}${realm === 'staff' ? 'session' : 'customer-session'}`
const current: Record<Realm, AuthSession | null> = { staff: null, customer: null }
const loaded: Record<Realm, boolean> = { staff: false, customer: false }
const refreshing: Record<Realm, Promise<boolean> | null> = { staff: null, customer: null }
const listeners = new Set<(realm: Realm) => void>()

function load(realm: Realm): AuthSession | null {
  if (loaded[realm]) return current[realm]
  if (typeof window === 'undefined') return null
  loaded[realm] = true
  try {
    const raw = window.localStorage.getItem(keyFor(realm))
    const parsed = raw ? (JSON.parse(raw) as AuthSession) : null
    // Sessions stored by the old Supabase sign-in have no RMS account: drop them.
    current[realm] = parsed?.account?.account_type ? parsed : null
  } catch {
    current[realm] = null
  }
  return current[realm]
}

function save(realm: Realm, s: AuthSession | null) {
  current[realm] = s
  loaded[realm] = true
  if (typeof window !== 'undefined') {
    try {
      if (s) window.localStorage.setItem(keyFor(realm), JSON.stringify(s))
      else window.localStorage.removeItem(keyFor(realm))
    } catch {
      // storage unavailable: session lives for this tab only
    }
  }
  listeners.forEach((fn) => fn(realm))
}

/** Notified whenever a realm's session is stored or cleared (sign-in, refresh, sign-out, revocation). */
export function onSessionChange(fn: (realm: Realm) => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Keep a session the server just issued (login, password setup, onboarding, invitation). */
export function adoptSession(res: SessionResponseDto, contact: string | null, realm: Realm = res.account.account_type === 'customer' ? 'customer' : 'staff') {
  const session: AuthSession = {
    access_token: res.access_token,
    refresh_token: res.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + res.expires_in,
    refresh_expires_at: res.refresh_expires_at,
    account: res.account,
    contact: contact ?? load(realm)?.contact ?? null,
  }
  save(realm, session)
  return session
}

export const getSession = (realm: Realm = 'staff') => load(realm)
export const hasSession = (realm: Realm = 'staff') => Boolean(load(realm))
export const clearAuth = (realm: Realm = 'staff') => save(realm, null)

const base = () => config.apiBaseUrl.replace(/\/$/, '')

/**
 * Rotate the refresh token. Only one refresh per realm is in flight; callers share its result.
 * Any refusal (expired, revoked, reused family, password reset) ends the local session.
 */
export function refreshSession(realm: Realm = 'staff'): Promise<boolean> {
  const s = load(realm)
  if (!s) return Promise.resolve(false)
  refreshing[realm] ??= (async () => {
    try {
      const res = await fetch(`${base()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-API-Version': config.apiVersion },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      })
      const json = (await res.json().catch(() => null)) as { success?: boolean; data?: SessionResponseDto } | null
      if (res.ok && json?.data?.access_token) {
        adoptSession(json.data, s.contact, realm)
        return true
      }
      // A definite refusal: the refresh family is gone.
      if (res.status === 400 || res.status === 401 || res.status === 403) save(realm, null)
      return false
    } catch {
      // Network failure: keep the tokens, the next request will try again.
      return false
    } finally {
      refreshing[realm] = null
    }
  })()
  return refreshing[realm]!
}

/** Current access token, refreshed when it is within a minute of expiring. */
export async function getAccessToken(realm: Realm = 'staff'): Promise<string | null> {
  const s = load(realm)
  if (!s) return null
  if (s.expires_at - 60 < Date.now() / 1000) {
    await refreshSession(realm)
    return load(realm)?.access_token ?? null
  }
  return s.access_token
}

/** End this session's refresh family on the server (best effort) and forget it locally. */
export async function signOut(realm: Realm = 'staff') {
  const s = load(realm)
  save(realm, null)
  if (!s) return
  await fetch(`${base()}/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${s.access_token}`, 'X-API-Version': config.apiVersion },
  }).catch(() => undefined)
}
