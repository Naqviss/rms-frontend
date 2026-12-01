/**
 * Phase 4D scoped support access, tenant side — `/api/support/requests`. A platform operator asks
 * for time-limited access to named areas; the tenant approves (a subset of) the scopes, decides
 * on write access and the end time, denies, or revokes an approved grant. Tenant-wide: no branch.
 */
import { api } from '@/services/api/client'
import type {
  ApproveSupportRequestDto,
  SupportAccessResponseDto,
  SupportDecisionNoteDto,
  SupportScopeResponseDto,
} from '@/services/api/generated/schemas'

export type SupportAccess = SupportAccessResponseDto
export type SupportStatus = SupportAccess['status']
export type SupportScope = SupportScopeResponseDto

export const SUPPORT_STATUSES: SupportStatus[] = ['requested', 'approved', 'denied', 'revoked', 'cancelled', 'expired']

const tenantWide = { branchId: null } as const

export const listSupportRequests = () => api.listAll<SupportAccess>('/support/requests', tenantWide, 5)

/**
 * What each named scope allows. The catalogue sits under /platform, so a tenant account may be
 * refused; callers fall back to the scope names on the request.
 */
export const listSupportScopes = () => api.get<SupportScope[]>('/platform/support/scopes', tenantWide)

export const approveSupport = (r: SupportAccess, body: ApproveSupportRequestDto) =>
  api.post<SupportAccess>(`/support/requests/${r.id}/approve`, body, tenantWide)

export function decideSupport(r: SupportAccess, decision: 'deny' | 'revoke', note?: string) {
  const body: SupportDecisionNoteDto = note ? { note } : {}
  return api.post<SupportAccess>(`/support/requests/${r.id}/${decision}`, body, tenantWide)
}

/** An approved grant that has not reached its end yet. */
export const isLiveGrant = (r: SupportAccess, now = Date.now()) =>
  r.status === 'approved' && (!r.ends_at || new Date(r.ends_at).getTime() > now)
