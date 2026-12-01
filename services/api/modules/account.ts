/**
 * Accounts, sign-in and onboarding over the RMS API (Phase 4B/4F/4M).
 *
 *   Sign-in     POST /api/auth/login | refresh | logout | logout-all
 *   Setup/reset POST /api/auth/otp → /api/auth/otp/verify (proof) → /api/auth/password (session)
 *   Contact     POST /api/auth/contact/otp → /api/auth/contact/confirm
 *   Onboarding  POST /api/onboarding/otp → /api/onboarding/otp/verify → /api/onboarding
 *   Invitations POST /api/onboarding/invitations/accept (owner, by emailed token)
 *               POST /api/me/invitations/{membershipId}/accept (signed-in account)
 *   Routing     GET /api/public/tenants/slug-availability, /api/public/tenants/by-slug/{slug}
 *
 * Every pre-session call is anonymous. `tenant` (slug or id) only selects the tenant's data; it
 * never authorizes anything. Sessions returned here are stored by `adoptSession`.
 */
import { api } from '@/services/api/client'
import { adoptSession, type AccountType, type Realm } from '@/services/api/auth'
import type {
  AcceptOwnerInvitationDto,
  LoginDto,
  MemberResponseDto,
  OnboardingOtpRequestDto,
  OnboardingOtpVerifyDto,
  OnboardingResponseDto,
  OnboardTenantDto,
  OtpChallengeResponseDto,
  OwnerSessionResponseDto,
  ProofResponseDto,
  PublicTenantResponseDto,
  RequestOtpDto,
  SessionResponseDto,
  SetPasswordDto,
  SlugAvailabilityResponseDto,
} from '@/services/api/generated/schemas'

const anon = { anonymous: true, branchId: null } as const

/** Which account types sign in within a tenant (and so need its slug). */
export const needsTenant = (t: AccountType) => t !== 'platform_admin'

/** Password policy from the API: 12–128 characters and at most 72 bytes of UTF-8. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 12) return 'Use at least 12 characters.'
  if (pw.length > 128) return 'Use at most 128 characters.'
  if (new TextEncoder().encode(pw).length > 72) return 'Too long: non-English characters count as several, keep it under 72 bytes.'
  return null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const E164 = /^\+[1-9]\d{7,14}$/
export const isContact = (v: string) => EMAIL.test(v.trim()) || E164.test(v.trim().replace(/[\s-]/g, ''))
export const normalizeContact = (v: string) => (v.includes('@') ? v.trim().toLowerCase() : v.trim().replace(/[\s-]/g, ''))

interface Who {
  accountType: AccountType
  tenant?: string
}
const who = ({ accountType, tenant }: Who) => ({ account_type: accountType, ...(needsTenant(accountType) && tenant ? { tenant: tenant.trim() } : {}) })

/* -------------------------------------------------------------- sign in */

export async function login(input: Who & { contact: string; password: string }) {
  const contact = normalizeContact(input.contact)
  const body: LoginDto = { ...who(input), contact, password: input.password }
  const res = await api.post<SessionResponseDto>('/auth/login', body, anon)
  return adoptSession(res, contact)
}

/** End every session of the signed-in account (all devices). */
export const logoutAll = (realm: Realm = 'staff') => api.post<void>('/auth/logout-all', undefined, { branchId: null, realm })

/* ----------------------------------------------- account setup / recovery */

export type OtpPurpose = RequestOtpDto['purpose']

export function requestOtp(input: Who & { contact: string; purpose: OtpPurpose }) {
  const body: RequestOtpDto = { ...who(input), contact: normalizeContact(input.contact), purpose: input.purpose }
  return api.post<OtpChallengeResponseDto>('/auth/otp', body, anon)
}

export const verifyOtp = (input: Who & { challengeId: string; code: string }) =>
  api.post<ProofResponseDto>('/auth/otp/verify', { ...who(input), challenge_id: input.challengeId, code: input.code.trim() }, anon)

/** Set the password with a verified proof; the server signs the account in. */
export async function setPassword(input: Who & { proof: string; password: string; contact: string }) {
  const body: SetPasswordDto = { ...who(input), proof: input.proof, password: input.password }
  const res = await api.post<SessionResponseDto>('/auth/password', body, anon)
  return adoptSession(res, normalizeContact(input.contact))
}

/* -------------------------------------------------------- contact change */

export const requestContactChange = (contact: string, realm: Realm = 'staff') =>
  api.post<OtpChallengeResponseDto>('/auth/contact/otp', { contact: normalizeContact(contact) }, { branchId: null, realm })

export const confirmContactChange = (challengeId: string, code: string, realm: Realm = 'staff') =>
  api.post<void>('/auth/contact/confirm', { challenge_id: challengeId, code: code.trim() }, { branchId: null, realm })

/* ------------------------------------------------------------ onboarding */

export const onboardingOtp = (body: OnboardingOtpRequestDto) => api.post<OtpChallengeResponseDto>('/onboarding/otp', body, anon)

export const onboardingVerify = (body: OnboardingOtpVerifyDto) => api.post<ProofResponseDto>('/onboarding/otp/verify', body, anon)

/**
 * Create the tenant. Repeating with the same tenant id and proof returns the same tenant
 * (`created: false`, no session), so a lost response is retried safely with the same body.
 */
export async function onboard(body: OnboardTenantDto, email: string) {
  const res = await api.post<OnboardingResponseDto>('/onboarding', body, anon)
  if (res.session) adoptSession(res.session, email, 'staff')
  return res
}

/* ----------------------------------------------------------- invitations */

/** Owner invitation from the emailed token: choose the password and sign in. */
export async function acceptOwnerInvitation(token: string, password: string) {
  const body: AcceptOwnerInvitationDto = { token, password }
  const res = await api.post<OwnerSessionResponseDto>('/onboarding/invitations/accept', body, anon)
  adoptSession(res.session, null, 'staff')
  return res
}

/** Accept a pending tenant membership as the signed-in account. */
export const acceptMembership = (membershipId: string) =>
  api.post<MemberResponseDto>(`/me/invitations/${membershipId}/accept`, undefined, { branchId: null })

/* --------------------------------------------------------------- routing */

export const slugAvailability = (slug: string) =>
  api.get<SlugAvailabilityResponseDto>('/public/tenants/slug-availability', { ...anon, query: { slug } })

export const tenantBySlug = (slug: string) => api.get<PublicTenantResponseDto>(`/public/tenants/by-slug/${encodeURIComponent(slug.trim().toLowerCase())}`, anon)
