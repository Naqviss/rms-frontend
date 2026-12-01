/**
 * Customer accounts and loyalty (Phase 4I).
 *
 *   Staff     GET /api/customers/{id}/loyalty, /loyalty/entries?currency=…,
 *             POST /api/customers/{id}/loyalty/adjustments (audited, idempotent per operation_id)
 *   Customer  GET/PATCH /api/customer/profile, GET /api/customer/orders[/{id}],
 *             GET /api/customer/loyalty, POST /api/customer/loyalty/enrolment,
 *             GET /api/customer/loyalty/entries?currency=…
 *
 * Customer routes run on the customer realm's token, which already names the tenant; staff
 * tenant/branch headers are never attached to them. Points and balances are the server's.
 */
import { api } from '@/services/api/client'
import type {
  AdjustLoyaltyPointsDto,
  CustomerSelfResponseDto,
  LoyaltyEntryResponseDto,
  LoyaltySummaryResponseDto,
  MyOrderResponseDto,
  UpdateCustomerSelfDto,
} from '@/services/api/generated/schemas'

export type LoyaltySummary = LoyaltySummaryResponseDto
export type LoyaltyEntry = LoyaltyEntryResponseDto
export type CustomerSelf = CustomerSelfResponseDto
export type MyOrder = MyOrderResponseDto

const tenantWide = { branchId: null } as const
const customer = { realm: 'customer' } as const

export const ENTRY_LABEL: Record<LoyaltyEntry['type'], string> = {
  earn: 'Earned',
  earn_reversal: 'Earn reversed',
  redeem: 'Redeemed',
  redeem_reversal: 'Redemption reversed',
  expire: 'Expired',
  adjust: 'Adjustment',
}

/* ---------------------------------------------------------------- staff */

export const customerLoyalty = (customerId: string) => api.get<LoyaltySummary>(`/customers/${customerId}/loyalty`, tenantWide)

export const customerLoyaltyEntries = (customerId: string, currency: string) =>
  api.listAll<LoyaltyEntry>(`/customers/${customerId}/loyalty/entries`, { ...tenantWide, query: { currency } }, 3)

/** `body.operation_id` is generated once per dialog so a resubmit replays instead of adding twice. */
export const adjustPoints = (customerId: string, body: AdjustLoyaltyPointsDto) =>
  api.post<LoyaltyEntry>(`/customers/${customerId}/loyalty/adjustments`, body, tenantWide)

/* ------------------------------------------------------------- customer */

export const myProfile = () => api.get<CustomerSelf>('/customer/profile', customer)

export const updateMyProfile = (p: CustomerSelf, patch: Omit<UpdateCustomerSelfDto, 'expected_version'>) =>
  api.patch<CustomerSelf>('/customer/profile', { expected_version: p.version, ...patch } satisfies UpdateCustomerSelfDto, customer)

export const myOrders = () => api.listAll<MyOrder>('/customer/orders', customer, 3)

export const myOrder = (id: string) => api.get<MyOrder>(`/customer/orders/${id}`, customer)

export const myLoyalty = () => api.get<LoyaltySummary>('/customer/loyalty', customer)

export const enrolLoyalty = () => api.post<LoyaltySummary>('/customer/loyalty/enrolment', undefined, customer)

export const myLoyaltyEntries = (currency: string) => api.listAll<LoyaltyEntry>('/customer/loyalty/entries', { ...customer, query: { currency } }, 3)
