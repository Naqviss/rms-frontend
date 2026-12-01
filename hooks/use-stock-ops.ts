'use client'

/**
 * Phase 3A/3B stock operations over the RMS API: counts, transfers, waste, recipes, stock
 * readouts and purchase orders. SWR keys carry the tenant and top-bar branch selection like
 * hooks/use-resource.ts, so switching either refetches.
 *
 * Writes go through `useStockWrite().run`: it sends once (no automatic retry), and afterwards —
 * success or failure — revalidates every stock list plus the stock and movement repositories,
 * because a count approval, waste entry, transfer or receipt all move balances. Failures are
 * toasted once and rethrown so dialogs stay open with what the user typed.
 */
import useSWR, { useSWRConfig } from 'swr'
import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/stores/app-store'
import { useSession } from '@/services/api/session'
import { errorMessage, markReported, NetworkError } from '@/services/api/client'
import {
  costSummary,
  getCount,
  getRecipe,
  getTransfer,
  listChainTransfers,
  listCounts,
  listItems,
  listRecipes,
  listTransfers,
  listWasteReasons,
  reorderInsights,
  valuation,
  wasteReport,
  type InventoryItemDto,
  type Recipe,
  type StockCount,
  type Transfer,
  type WasteReason,
} from '@/services/api/modules/stock-control'
import { getPurchaseOrder, getVendor, listPurchaseOrders, listReceipts, listReturns, purchaseReport, type PurchaseOrder } from '@/services/api/modules/purchasing'

const PREFIX = 'stock'
/** Pages show load errors inline. */
const quiet = { revalidateOnFocus: false, onError: () => undefined }

/** Shown when a write's outcome is unknown; resubmitting the same dialog replays its operation id. */
export const UNKNOWN_OUTCOME = 'Connection lost: the outcome is unknown. Reload before trying again — resubmitting this same form will not apply it twice.'

function useKey(name: string, ...parts: (string | number | null | undefined)[]) {
  const branchIds = useAppStore((s) => s.branchIds)
  const tenantId = useSession((s) => s.tenant?.id)
  if (!tenantId || parts.some((p) => p === null || p === undefined)) return null
  return `${PREFIX}:${name}:${tenantId}:${branchIds.join(',')}:${parts.join(':')}`
}

export function useStockWrite() {
  const { mutate } = useSWRConfig()
  const refresh = useCallback(
    () =>
      mutate(
        (key) =>
          typeof key === 'string' &&
          (key.startsWith(`${PREFIX}:`) || key.startsWith('resource:inventory:') || key.startsWith('resource:stock-movements:')),
        undefined,
        { revalidate: true },
      ),
    [mutate],
  )
  const run = useCallback(
    async <R>(write: () => Promise<R>): Promise<R> => {
      try {
        return await write()
      } catch (err) {
        toast.error(err instanceof NetworkError ? UNKNOWN_OUTCOME : errorMessage(err))
        markReported(err)
        throw err
      } finally {
        void refresh()
      }
    },
    [refresh],
  )
  return { run, refresh }
}

/* ---------------------------------------------------------------- items */

export function useInventoryItems() {
  const { data, ...rest } = useSWR<InventoryItemDto[]>(useKey('items'), listItems, quiet)
  const byId = useMemo(() => new Map((data ?? []).map((i) => [i.id, i])), [data])
  const active = useMemo(() => (data ?? []).filter((i) => i.is_active), [data])
  return { data, byId, active, ...rest }
}

/* --------------------------------------------------------------- counts */

export const useCounts = () => useSWR<StockCount[]>(useKey('counts'), listCounts, { ...quiet, keepPreviousData: true })

export function useCount(c: Pick<StockCount, 'id' | 'branch_id'> | null) {
  return useSWR<StockCount>(useKey('count', c?.id), () => getCount(c!), quiet)
}

/* ------------------------------------------------------------ transfers */

export function useTransfer(t: Transfer | null) {
  return useSWR<Transfer>(useKey('transfer', t?.id), () => getTransfer(t!), quiet)
}

export function useTransfers(view: 'branch' | 'chain') {
  return useSWR<Transfer[]>(useKey('transfers', view), view === 'chain' ? listChainTransfers : listTransfers, { ...quiet, keepPreviousData: true })
}

/* ---------------------------------------------------------------- waste */

export const useWasteReasons = () => useSWR<WasteReason[]>(useKey('waste-reasons'), listWasteReasons, quiet)

export function useWasteReport(branchId: string | null, from: string, to: string) {
  return useSWR(useKey('waste-report', branchId, from, to), () => wasteReport(branchId!, from, to), { ...quiet, keepPreviousData: true })
}

/* -------------------------------------------------------------- recipes */

export const useRecipes = () => useSWR<Recipe[]>(useKey('recipes'), listRecipes, quiet)

export const useRecipe = (id: string | null) => useSWR<Recipe>(useKey('recipe', id), () => getRecipe(id!), quiet)

/* ------------------------------------------------------------- readouts */

export const useValuation = (branchId: string | null) => useSWR(useKey('valuation', branchId), () => valuation(branchId!), quiet)

export const useReorderInsights = (branchId: string | null) => useSWR(useKey('reorder', branchId), () => reorderInsights(branchId!), quiet)

export function useCostSummary(branchId: string | null, from: string, to: string) {
  return useSWR(useKey('cost-summary', branchId, from, to), () => costSummary(branchId!, from, to), { ...quiet, keepPreviousData: true })
}

/* ------------------------------------------------------ purchase orders */

export const usePurchaseOrders = () => useSWR<PurchaseOrder[]>(useKey('pos'), listPurchaseOrders, { ...quiet, keepPreviousData: true })

export function usePurchaseOrder(po: Pick<PurchaseOrder, 'id' | 'branch_id'> | null) {
  return useSWR<PurchaseOrder>(useKey('po', po?.id), () => getPurchaseOrder(po!), quiet)
}

export function usePurchaseHistory(po: PurchaseOrder | null) {
  const receipts = useSWR(useKey('po-receipts', po?.id), () => listReceipts(po!), quiet)
  const returns = useSWR(useKey('po-returns', po?.id), () => listReturns(po!), quiet)
  return { receipts, returns }
}

/** Vendor with its supplied items (purchase unit, default price), for the order form. */
export const useVendorDetail = (vendorId: string | null) => useSWR(useKey('vendor', vendorId || null), () => getVendor(vendorId!), quiet)

export function usePurchaseReport(branchId: string | null, from: string, to: string) {
  return useSWR(useKey('po-report', branchId, from, to), () => purchaseReport(branchId!, from, to), { ...quiet, keepPreviousData: true })
}
