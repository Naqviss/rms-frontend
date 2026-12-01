/**
 * Phase 3B purchasing — `/api/purchase-orders` with goods receipts, vendor returns and the
 * purchases report. Every purchase-order call needs exactly one X-Branch-Id: lists run per branch
 * in scope, and follow-up calls use the order's own `branch_id`.
 *
 * The server prices lines (vendor-item price when none is sent), allocates delivery cost into the
 * landed cost and tracks open quantities; the UI shows those figures and never recomputes them.
 */
import { api } from '@/services/api/client'
import { acrossBranches } from '@/services/api/adapter'
import type {
  CreatePurchaseOrderDto,
  GoodsReceiptResponseDto,
  PurchaseOrderDecisionDto,
  PurchaseOrderResponseDto,
  PurchaseReportRowResponseDto,
  ReceiveGoodsDto,
  ReceiveGoodsResponseDto,
  ReturnGoodsDto,
  VendorResponseDto,
  VendorReturnResponseDto,
} from '@/services/api/generated/schemas'

export type PurchaseOrder = PurchaseOrderResponseDto
export type PurchaseOrderStatus = PurchaseOrder['status']
export type GoodsReceipt = GoodsReceiptResponseDto
export type VendorReturn = VendorReturnResponseDto

export const PO_STATUSES: PurchaseOrderStatus[] = ['draft', 'submitted', 'approved', 'partially_received', 'received', 'closed', 'cancelled']

export const listPurchaseOrders = () => acrossBranches((branchId) => api.listAll<PurchaseOrder>('/purchase-orders', { branchId }, 5))

export const getPurchaseOrder = (po: Pick<PurchaseOrder, 'id' | 'branch_id'>) =>
  api.get<PurchaseOrder>(`/purchase-orders/${po.id}`, { branchId: po.branch_id })

/** `body.id` is generated once per form so a resubmitted create returns the same order. */
export const createPurchaseOrder = (branchId: string, body: CreatePurchaseOrderDto) =>
  api.post<PurchaseOrder>('/purchase-orders', body, { branchId })

export type PurchaseDecision = 'submit' | 'approve' | 'cancel' | 'close'
export function decidePurchaseOrder(po: PurchaseOrder, decision: PurchaseDecision, reason?: string) {
  const body: PurchaseOrderDecisionDto = { expected_version: po.version, ...(reason ? { reason_code: reason } : {}) }
  return api.post<PurchaseOrder>(`/purchase-orders/${po.id}/${decision}`, body, { branchId: po.branch_id })
}

export const listReceipts = (po: PurchaseOrder) =>
  api.get<GoodsReceipt[]>(`/purchase-orders/${po.id}/receipts`, { branchId: po.branch_id })

export const receiveGoods = (po: PurchaseOrder, body: ReceiveGoodsDto) =>
  api.post<ReceiveGoodsResponseDto>(`/purchase-orders/${po.id}/receipts`, body, { branchId: po.branch_id })

export const listReturns = (po: PurchaseOrder) =>
  api.get<VendorReturn[]>(`/purchase-orders/${po.id}/returns`, { branchId: po.branch_id })

export const returnGoods = (po: PurchaseOrder, body: ReturnGoodsDto) =>
  api.post<VendorReturn>(`/purchase-orders/${po.id}/returns`, body, { branchId: po.branch_id })

export const purchaseReport = (branchId: string, from: string, to: string) =>
  api.get<PurchaseReportRowResponseDto[]>('/purchase-orders/reports/purchases', { branchId, query: { from, to } })

/** Vendor with its supplied items (purchase unit and price per item), for the order form. */
export const getVendor = (id: string) => api.get<VendorResponseDto>(`/vendors/${id}`, { branchId: null })
