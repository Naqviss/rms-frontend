/**
 * Phase 4F/4G site address and custom domains — the tenant slug (`GET /api/tenant`; not editable
 * through PATCH /api/tenant), slug availability, and `/api/cms/domains`.
 *
 * A domain moves pending_verification → verified → provisioning_tls → active. Ownership, routing
 * and certificate are separate facts: the UI shows `status`, `tls_status` and each DNS record as
 * returned and never calls a domain live (or HTTPS ready) before the server does.
 */
import { api } from '@/services/api/client'
import type { AddDomainDto, SlugAvailabilityResponseDto, TenantDomainResponseDto, TenantResponseDto } from '@/services/api/generated/schemas'

export type TenantDomain = TenantDomainResponseDto
export type DomainStatus = TenantDomain['status']

const tenantWide = { branchId: null } as const

export const getTenantProfile = () => api.get<TenantResponseDto>('/tenant', tenantWide)

export const slugAvailability = (slug: string) =>
  api.get<SlugAvailabilityResponseDto>('/public/tenants/slug-availability', { anonymous: true, branchId: null, query: { slug } })

export const listDomains = () => api.get<TenantDomain[]>('/cms/domains', tenantWide)

export const addDomain = (body: AddDomainDto) => api.post<TenantDomain>('/cms/domains', body, tenantWide)

/** Check DNS and certificate now; the domain moves as far along as it can. */
export const verifyDomain = (d: TenantDomain) => api.post<TenantDomain>(`/cms/domains/${d.id}/verify`, undefined, tenantWide)

export const makePrimaryDomain = (d: TenantDomain) => api.post<TenantDomain>(`/cms/domains/${d.id}/primary`, undefined, tenantWide)

/** Stops serving the tenant at once; the hostname is free again. */
export const removeDomain = (d: TenantDomain) => api.delete(`/cms/domains/${d.id}`, tenantWide)

/** Loose hostname check before sending; the server has the final say. */
export const isHostname = (v: string) => /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(v.trim())
