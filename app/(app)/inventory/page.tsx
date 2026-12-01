'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, AlertTriangleIcon, BoxesIcon, PackageXIcon, WalletIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatCard } from '@/components/common/stat-card'
import { StatusBadge } from '@/components/common/status-badge'
import { useCostSummary, useReorderInsights, useValuation } from '@/hooks/use-stock-ops'
import { useScope } from '@/hooks/use-scope'
import { useT } from '@/lib/i18n/use-t'
import { formatMoney, formatNumber, formatQty } from '@/lib/utils/format'
import { branchName } from '@/lib/directory'
import { errorMessage } from '@/services/api/client'
import { periodBounds } from '@/services/api/modules/stock-control'
import type { CostSummaryRowResponseDto, ReorderInsightResponseDto } from '@/services/api/generated/schemas'

type Insight = ReorderInsightResponseDto & { id: string }

const INSIGHT_STATUS: Record<Insight['status'], { label: string; tone: 'danger' | 'warning' | 'info' | 'success' }> = {
  out_of_stock: { label: 'Out of stock', tone: 'danger' },
  below_reorder: { label: 'Below reorder level', tone: 'warning' },
  low_cover: { label: 'Low cover', tone: 'info' },
  ok: { label: 'OK', tone: 'success' },
}

const MOVEMENT_LABEL: Record<CostSummaryRowResponseDto['type'], string> = {
  opening: 'Opening stock',
  adjustment_in: 'Adjustment in',
  adjustment_out: 'Adjustment out',
  count_correction: 'Count correction',
  sale: 'Cost of goods sold',
  sale_reversal: 'Sale reversal',
  purchase_receipt: 'Purchase receipts',
  purchase_return: 'Vendor returns',
  waste: 'Waste',
  transfer_in: 'Transfers in',
  transfer_out: 'Transfers out',
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/**
 * Stock readouts of one branch, all computed by the server: valuation at weighted average cost
 * (per currency, uncosted items excluded), reorder insights and the 30-day cost summary.
 */
export default function InventoryOverviewPage() {
  const { t } = useT()
  const { branchIds, primaryBranch } = useScope()
  const [picked, setPicked] = useState<string | null>(null)
  const branchId = picked && branchIds.includes(picked) ? picked : (primaryBranch ?? null)

  const period = useMemo(() => {
    const today = new Date()
    const from = new Date(today)
    from.setDate(today.getDate() - 29)
    return periodBounds(isoDay(from), isoDay(today))
  }, [])

  const val = useValuation(branchId)
  const reorder = useReorderInsights(branchId)
  const cost = useCostSummary(branchId, period.from, period.to)

  const insights = useMemo<Insight[]>(() => (reorder.data ?? []).map((r) => ({ ...r, id: r.inventory_item_id })), [reorder.data])
  const counts = useMemo(() => {
    const c = { out_of_stock: 0, below_reorder: 0, low_cover: 0, ok: 0 }
    for (const r of insights) c[r.status]++
    return c
  }, [insights])
  const attention = useMemo(() => insights.filter((r) => r.status !== 'ok'), [insights])

  const columns = useMemo<ColumnDef<Insight, unknown>[]>(
    () => [
      { accessorKey: 'name', header: t('common.name'), cell: ({ row }) => <span className="font-medium">{row.original.name || row.original.sku || 'Unnamed item'}</span> },
      { accessorKey: 'status', header: t('common.status'), cell: ({ row }) => <StatusBadge status={row.original.status} {...INSIGHT_STATUS[row.original.status]} /> },
      { accessorKey: 'quantity', header: 'On hand', cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.quantity, row.original.base_unit)}</span> },
      { accessorKey: 'reorder_level', header: 'Reorder level', cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.reorder_level, row.original.base_unit)}</span> },
      { accessorKey: 'average_daily_usage', header: 'Daily usage', cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.average_daily_usage, row.original.base_unit)}</span> },
      { accessorKey: 'days_of_cover', header: 'Days of cover', cell: ({ row }) => <span className="tabular-nums">{row.original.days_of_cover == null ? 'No usage' : formatQty(row.original.days_of_cover)}</span> },
      {
        accessorKey: 'suggested_order_quantity',
        header: 'Suggested order',
        cell: ({ row }) => <span className="tabular-nums font-medium">{formatQty(row.original.suggested_order_quantity, row.original.base_unit)}</span>,
      },
    ],
    [t],
  )

  const valueLabel = val.data?.totals.length ? val.data.totals.map((x) => formatMoney(x.value_minor, x.currency)).join(' · ') : '—'

  return (
    <>
      <PageHeader
        title={t('inventory.title')}
        description={t('inventory.subtitle')}
        actions={
          <>
            {branchIds.length > 1 && (
              <OptionSelect
                className="h-9 w-48"
                aria-label={t('common.branch')}
                value={branchId ?? ''}
                onValueChange={setPicked}
                options={branchIds.map((id) => ({ value: id, label: branchName(id) }))}
              />
            )}
            <Button render={<Link href="/inventory/items" />} nativeButton={false} variant="outline">
              {t('inventory.stockList')}
            </Button>
          </>
        }
      />

      {(val.error || reorder.error) && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load stock readouts</AlertTitle>
          <AlertDescription>{errorMessage(val.error ?? reorder.error)}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {val.isLoading ? (
          <Skeleton className="h-24" />
        ) : (
          <StatCard
            label={t('inventory.totalValue')}
            value={valueLabel}
            icon={WalletIcon}
            hint={val.data?.uncosted_items ? `${val.data.uncosted_items} item(s) without a cost are not included` : 'At weighted average cost'}
          />
        )}
        <StatCard label={t('inventory.totalItems')} value={val.data ? formatNumber(val.data.rows.length) : '—'} icon={BoxesIcon} />
        <StatCard label="Below reorder level" value={reorder.data ? String(counts.below_reorder) : '—'} icon={AlertTriangleIcon} tone="warning" />
        <StatCard label={t('inventory.outItems')} value={reorder.data ? String(counts.out_of_stock) : '—'} icon={PackageXIcon} tone="danger" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Reorder suggestions</CardTitle>
            <CardDescription>Most urgent first. Suggested quantities bring stock to the target cover and at least the reorder level.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={columns}
              data={attention}
              isLoading={reorder.isLoading}
              cardTitle="name"
              exportName="reorder-suggestions"
              defaultPageSize={10}
              emptyTitle="Nothing to reorder"
              emptyDescription="Every active item has enough stock and cover."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last 30 days</CardTitle>
            <CardDescription>Movements and their cost value, per type and currency.</CardDescription>
          </CardHeader>
          <CardContent>
            {cost.isLoading ? (
              <Skeleton className="h-48" />
            ) : cost.error ? (
              <p className="text-sm text-destructive">{errorMessage(cost.error)}</p>
            ) : !cost.data?.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('common.noData')}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('common.type')}</TableHead>
                    <TableHead className="text-right">Count</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cost.data.map((r) => (
                    <TableRow key={`${r.type}:${r.currency ?? ''}`}>
                      <TableCell>{MOVEMENT_LABEL[r.type] ?? r.type}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(r.movements)}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.value_minor == null ? 'Uncosted' : formatMoney(r.value_minor, r.currency ?? undefined)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
