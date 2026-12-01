/**
 * Phase 3A stock control — counts, transfers, waste, recipes and the stock readouts
 * (valuation, cost summary, reorder insights).
 *
 *  - Counts, waste, valuation and reports need exactly one X-Branch-Id; lists run per branch in
 *    scope (`acrossBranches`) and every row carries its own branch id for follow-up calls.
 *  - Transfers are listed per branch, so one moving between two branches in scope arrives twice;
 *    rows are de-duplicated by id. Each action is sent from the branch that owns that step.
 *  - Quantities stay exact decimal strings end to end. Every write carries the version the user
 *    reviewed and, where the API offers one, a client id / operation_id so a retry is a replay.
 */
import { api } from '@/services/api/client'
import { acrossBranches } from '@/services/api/adapter'
import { currentBranchIds } from '@/lib/directory'
import { text } from '@/services/api/mappers'
import type {
  CostSummaryRowResponseDto,
  CreateStockCountDto,
  CreateStockTransferDto,
  CreateWasteReasonDto,
  InventoryItemResponseDto,
  MovementResponseDto,
  RecipeResponseDto,
  RecordStockCountDto,
  RecordWasteDto,
  ReorderInsightResponseDto,
  SaveRecipeDto,
  StockCountDecisionDto,
  StockCountEntryDto,
  StockCountResponseDto,
  StockTransferDecisionDto,
  StockTransferMovementDto,
  StockTransferQuantityInputDto,
  StockTransferResponseDto,
  UpdateWasteReasonDto,
  ValuationResponseDto,
  WasteReasonResponseDto,
  WasteReportResponseDto,
} from '@/services/api/generated/schemas'

export type StockCount = StockCountResponseDto
export type StockCountStatus = StockCount['status']
export type Transfer = StockTransferResponseDto
export type TransferStatus = Transfer['status']
export type WasteReason = WasteReasonResponseDto
export type Recipe = RecipeResponseDto
export type InventoryItemDto = InventoryItemResponseDto
export type Unit = NonNullable<RecordWasteDto['unit']>

export const UNITS: Unit[] = ['g', 'kg', 'ml', 'l', 'pcs', 'dozen']

const tenantWide = { branchId: null } as const

/** A positive (or, with `allowZero`, non-negative) decimal the API accepts as a quantity string. */
export function isQuantity(value: string, allowZero = false) {
  const v = value.trim()
  if (!/^\d+(\.\d{1,6})?$/.test(v)) return false
  return allowZero || Number(v) > 0
}

/** `[from, to]` as ISO instants covering whole local days `fromDay`..`toDay` (YYYY-MM-DD). */
export function periodBounds(fromDay: string, toDay: string) {
  return { from: new Date(`${fromDay}T00:00:00`).toISOString(), to: new Date(`${toDay}T23:59:59.999`).toISOString() }
}

/* ---------------------------------------------------------------- items */

/** Every item, inactive included, so historic lines still resolve a name. */
export const listItems = () => api.listAll<InventoryItemResponseDto>('/inventory/items', tenantWide)

export const itemLabel = (i: InventoryItemResponseDto | undefined) => (i ? i.name || text(i.name_i18n) || i.sku || 'Unnamed item' : 'Unknown item')

/* --------------------------------------------------------------- counts */

export const listCounts = () => acrossBranches((branchId) => api.listAll<StockCount>('/inventory/counts', { branchId }, 5))

export const getCount = (c: Pick<StockCount, 'id' | 'branch_id'>) => api.get<StockCount>(`/inventory/counts/${c.id}`, { branchId: c.branch_id })

/** `id` is generated once per dialog so a resubmitted start returns the same count. */
export function startCount(branchId: string, input: { id: string; note?: string; itemIds?: string[] }) {
  const body: CreateStockCountDto = {
    id: input.id,
    ...(input.note ? { note: input.note } : {}),
    ...(input.itemIds?.length ? { inventory_item_ids: input.itemIds } : {}),
  }
  return api.post<StockCount>('/inventory/counts', body, { branchId })
}

export function recordCountLines(c: StockCount, lines: StockCountEntryDto[]) {
  const body: RecordStockCountDto = { lines }
  return api.put<StockCount>(`/inventory/counts/${c.id}/lines`, body, { branchId: c.branch_id })
}

export type CountDecision = 'submit' | 'approve' | 'reject' | 'cancel'
export function decideCount(c: StockCount, decision: CountDecision, reason?: string) {
  const body: StockCountDecisionDto = { expected_version: c.version, ...(reason ? { reason_code: reason } : {}) }
  return api.post<StockCount>(`/inventory/counts/${c.id}/${decision}`, body, { branchId: c.branch_id })
}

/* ------------------------------------------------------------ transfers */

function dedupe(rows: Transfer[]) {
  const byId = new Map<string, Transfer>()
  for (const r of rows) {
    const seen = byId.get(r.id)
    if (!seen || r.version > seen.version) byId.set(r.id, r)
  }
  return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export const listTransfers = async () => dedupe(await acrossBranches((branchId) => api.listAll<Transfer>('/inventory/transfers', { branchId }, 5)))

/** Head office sees every branch; regional managers the branches in reach. No branch header. */
export const listChainTransfers = async () => dedupe(await api.listAll<Transfer>('/inventory/transfers/chain', tenantWide, 5))

export type TransferAction = 'approve' | 'reject' | 'cancel' | 'dispatch' | 'receive'

/** Branch whose permission the step needs: the source decides and ships, the destination receives. */
export function transferBranch(t: Transfer, action: TransferAction | 'view') {
  if (action === 'receive') return t.destination_branch_id
  if (action === 'cancel' || action === 'view')
    return currentBranchIds.includes(t.source_branch_id) ? t.source_branch_id : t.destination_branch_id
  return t.source_branch_id
}

export const getTransfer = (t: Transfer) => api.get<Transfer>(`/inventory/transfers/${t.id}`, { branchId: transferBranch(t, 'view') })

export function requestTransfer(body: CreateStockTransferDto) {
  const branchId = currentBranchIds.includes(body.source_branch_id) ? body.source_branch_id : body.destination_branch_id
  return api.post<Transfer>('/inventory/transfers', body, { branchId })
}

export function decideTransfer(t: Transfer, action: 'approve' | 'reject' | 'cancel', reason?: string) {
  const body: StockTransferDecisionDto = { expected_version: t.version, ...(reason ? { reason_code: reason } : {}) }
  return api.post<Transfer>(`/inventory/transfers/${t.id}/${action}`, body, { branchId: transferBranch(t, action) })
}

/** Dispatch or receive. `lines` omitted: the requested (dispatch) or dispatched (receive) quantities. */
export function moveTransfer(
  t: Transfer,
  action: 'dispatch' | 'receive',
  input: { operationId: string; lines?: StockTransferQuantityInputDto[]; note?: string },
) {
  const body: StockTransferMovementDto = {
    operation_id: input.operationId,
    ...(input.lines ? { lines: input.lines } : {}),
    ...(input.note && action === 'receive' ? { note: input.note } : {}),
  }
  return api.post<Transfer>(`/inventory/transfers/${t.id}/${action}`, body, { branchId: transferBranch(t, action) })
}

/* ---------------------------------------------------------------- waste */

export const listWasteReasons = () => api.get<WasteReason[]>('/inventory/waste-reasons', tenantWide)

export const reasonLabel = (r: WasteReason) => r.name || text(r.name_i18n) || r.code

export function createWasteReason(code: string, name: string) {
  const body: CreateWasteReasonDto = { code, name: { en: name } }
  return api.post<WasteReason>('/inventory/waste-reasons', body, tenantWide)
}

export function updateWasteReason(r: WasteReason, patch: { name?: string; isActive?: boolean }) {
  const body: UpdateWasteReasonDto = {
    expected_version: r.version,
    ...(patch.name !== undefined ? { name: { en: patch.name } } : {}),
    ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
  }
  return api.patch<WasteReason>(`/inventory/waste-reasons/${r.id}`, body, tenantWide)
}

export function recordWaste(branchId: string, input: Omit<RecordWasteDto, 'operation_id' | 'client_occurred_at'> & { operationId: string }) {
  const { operationId: op, ...rest } = input
  const body: RecordWasteDto = { ...rest, operation_id: op, client_occurred_at: new Date().toISOString() }
  return api.post<MovementResponseDto>('/inventory/waste', body, { branchId })
}

export const wasteReport = (branchId: string, from: string, to: string) =>
  api.get<WasteReportResponseDto>('/inventory/waste/report', { branchId, query: { from, to } })

/* -------------------------------------------------------------- recipes */

export const listRecipes = () => api.listAll<Recipe>('/inventory/recipes', tenantWide)

/** With the portion cost at current unit costs (lists leave it null). */
export const getRecipe = (id: string) => api.get<Recipe>(`/inventory/recipes/${id}`, tenantWide)

export const saveRecipe = (body: SaveRecipeDto) => api.put<Recipe>('/inventory/recipes', body, tenantWide)

export const deleteRecipe = (id: string) => api.delete(`/inventory/recipes/${id}`, tenantWide)

/* ------------------------------------------------------------- readouts */

export const valuation = (branchId: string) => api.get<ValuationResponseDto>('/inventory/valuation', { branchId })

export const costSummary = (branchId: string, from: string, to: string) =>
  api.get<CostSummaryRowResponseDto[]>('/inventory/cost-summary', { branchId, query: { from, to } })

export const reorderInsights = (branchId: string) => api.get<ReorderInsightResponseDto[]>('/inventory/reorder-insights', { branchId })
