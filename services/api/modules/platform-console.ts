/**
 * Phase 4 platform-operator console — operator accounts and roles (4C), support access requests
 * (4D, platform side), tenant entitlements (4E), tenant custom domains (4G, platform side) and
 * operations signals (4J). Platform routes take no branch; the backend checks the caller's
 * platform role on every call.
 *
 *   GET/POST /api/platform/accounts, PATCH …/{id}/status, PUT …/{id}/roles, GET /api/platform/roles
 *   GET /api/platform/support/scopes, GET/POST /api/platform/support/requests, POST …/{id}/cancel
 *   GET /api/platform/tenants/{id}/entitlements, POST …/overrides, POST …/overrides/{id}/revoke
 *   GET /api/platform/tenants/{id}/domains, DELETE …/domains/{domainId}
 *   GET /api/health/ready, /api/ops/observability, /api/ops/jobs/definitions, /api/ops/jobs/runs,
 *       /api/ops/messaging, /api/ops/messaging/dead-letters, POST …/dead-letters/{id}/replay
 */
import { api } from '@/services/api/client'
import type {
  AssignPlatformRolesDto,
  CreateFeatureOverrideDto,
  CreateSupportRequestDto,
  DeadLetterResponseDto,
  EntitlementViewResponseDto,
  HealthResponseDto,
  InvitePlatformAccountDto,
  JobDefinitionResponseDto,
  JobRunResponseDto,
  MessagingStatsResponseDto,
  OperationalReportResponseDto,
  PlatformAccountResponseDto,
  PlatformRoleResponseDto,
  RevokeFeatureOverrideDto,
  SetPlatformAccountStatusDto,
  SupportAccessResponseDto,
  SupportScopeResponseDto,
  TenantDomainResponseDto,
} from '@/services/api/generated/schemas'

const noBranch = { branchId: null } as const

export type PlatformAccount = PlatformAccountResponseDto
export type PlatformRoleCode = PlatformAccount['roles'][number]
export type SupportAccess = SupportAccessResponseDto
export type DeadLetter = DeadLetterResponseDto

export const PLATFORM_ROLES: PlatformRoleCode[] = ['super_admin', 'operations_admin', 'support_agent', 'billing_admin']

/* ------------------------------------------------------------ accounts (4C) */

export const listPlatformAccounts = () => api.listAll<PlatformAccount>('/platform/accounts', noBranch)
export const listPlatformRoles = () => api.get<PlatformRoleResponseDto[]>('/platform/roles', noBranch)
export const invitePlatformAccount = (body: InvitePlatformAccountDto) => api.post<PlatformAccount>('/platform/accounts', body, noBranch)

export const setPlatformAccountStatus = (a: PlatformAccount, status: SetPlatformAccountStatusDto['status']) =>
  api.patch<PlatformAccount>(`/platform/accounts/${a.id}/status`, { status } satisfies SetPlatformAccountStatusDto, noBranch)

export const assignPlatformRoles = (a: PlatformAccount, roles: AssignPlatformRolesDto['roles']) =>
  api.put<PlatformAccount>(`/platform/accounts/${a.id}/roles`, { roles } satisfies AssignPlatformRolesDto, noBranch)

/* -------------------------------------------------------------- support (4D) */

export const listSupportScopes = () => api.get<SupportScopeResponseDto[]>('/platform/support/scopes', noBranch)
export const listMySupportRequests = () => api.listAll<SupportAccess>('/platform/support/requests', noBranch)
export const createSupportRequest = (body: CreateSupportRequestDto) => api.post<SupportAccess>('/platform/support/requests', body, noBranch)
export const cancelSupportRequest = (r: SupportAccess) => api.post<SupportAccess>(`/platform/support/requests/${r.id}/cancel`, undefined, noBranch)

/* --------------------------------------------------------- entitlements (4E) */

export const getEntitlements = (tenantId: string) => api.get<EntitlementViewResponseDto>(`/platform/tenants/${tenantId}/entitlements`, noBranch)

export const createFeatureOverride = (tenantId: string, body: CreateFeatureOverrideDto) =>
  api.post<EntitlementViewResponseDto>(`/platform/tenants/${tenantId}/entitlements/overrides`, body, noBranch)

export const revokeFeatureOverride = (tenantId: string, overrideId: string, reason: string) =>
  api.post<EntitlementViewResponseDto>(
    `/platform/tenants/${tenantId}/entitlements/overrides/${overrideId}/revoke`,
    { reason } satisfies RevokeFeatureOverrideDto,
    noBranch,
  )

/* -------------------------------------------------------------- domains (4G) */

export const listTenantDomains = (tenantId: string) => api.get<TenantDomainResponseDto[]>(`/platform/tenants/${tenantId}/domains`, noBranch)
export const removeTenantDomain = (tenantId: string, domainId: string) => api.delete(`/platform/tenants/${tenantId}/domains/${domainId}`, noBranch)

/* ----------------------------------------------------------- operations (4J) */

export const getReadiness = () => api.get<HealthResponseDto>('/health/ready', noBranch)
export const getObservability = () => api.get<OperationalReportResponseDto>('/ops/observability', noBranch)
export const listJobDefinitions = () => api.listAll<JobDefinitionResponseDto>('/ops/jobs/definitions', noBranch, 3)
export const listJobRuns = () => api.page<JobRunResponseDto>('/ops/jobs/runs', { ...noBranch, query: { page: 1, page_size: 100 } })
export const getMessagingStats = () => api.get<MessagingStatsResponseDto>('/ops/messaging', noBranch)
export const listDeadLetters = (status: 'open' | 'resolved') =>
  api.page<DeadLetter>('/ops/messaging/dead-letters', { ...noBranch, query: { status, page: 1, page_size: 100 } })
export const replayDeadLetter = (d: DeadLetter) => api.post<DeadLetter>(`/ops/messaging/dead-letters/${d.id}/replay`, undefined, noBranch)
