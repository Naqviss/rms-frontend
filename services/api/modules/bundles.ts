/**
 * Phase 4H bundle deals — `/api/menu/bundles`. A bundle has a fixed price and numbered slots,
 * each with a default menu item (and variant), free variant alternatives and priced
 * substitutions. The server allocates the price across the lines when one is sold and keeps that
 * snapshot on the order; the UI never computes an allocation. Tenant-wide; PUT is version-checked.
 */
import { api } from '@/services/api/client'
import { text } from '@/services/api/mappers'
import type { BundleResponseDto, CreateBundleDto, UpdateBundleDto } from '@/services/api/generated/schemas'

export type Bundle = BundleResponseDto

const tenantWide = { branchId: null } as const

export const listBundles = () => api.listAll<Bundle>('/menu/bundles', tenantWide)

export const getBundle = (id: string) => api.get<Bundle>(`/menu/bundles/${id}`, tenantWide)

export const createBundle = (body: CreateBundleDto) => api.post<Bundle>('/menu/bundles', body, tenantWide)

export const updateBundle = (b: Bundle, body: Omit<UpdateBundleDto, 'expected_version'>) =>
  api.put<Bundle>(`/menu/bundles/${b.id}`, { ...body, expected_version: b.version } satisfies UpdateBundleDto, tenantWide)

export const bundleName = (b: Pick<Bundle, 'name' | 'name_i18n' | 'code'>) => b.name || text(b.name_i18n) || b.code
