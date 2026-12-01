'use client'

import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useScope } from '@/hooks/use-scope'
import { useVendors } from '@/hooks/use-data'
import { useInventoryItems, usePurchaseHistory, usePurchaseOrder, usePurchaseOrders, usePurchaseReport } from '@/hooks/use-stock-ops'
import { branchName } from '@/lib/directory'
import { useT } from '@/lib/i18n/use-t'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { offered } from '@/services/api/mappers'
import { PO_STATUSES, type PurchaseDecision, type PurchaseOrder, type PurchaseOrderStatus } from '@/services/api/modules/purchasing'
import { itemLabel, periodBounds } from '@/services/api/modules/stock-control'
import type { PurchaseReportRowResponseDto } from '@/services/api/generated/schemas'
import { CreatePurchaseOrderDialog, DecisionDialog, ErrorAlert, ReceiveDialog, ReturnDialog } from './dialogs'

const STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  approved: 'Approved',
  partially_received: 'Partially received',
  received: 'Received',
  closed: 'Closed',
  cancelled: 'Cancelled',
}

const STATUS_TONE: Record<PurchaseOrderStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  draft: 'neutral',
  submitted: 'warning',
  approved: 'info',
  partially_received: 'warning',
  received: 'success',
  closed: 'neutral',
  cancelled: 'danger',
}

type PoAction = PurchaseDecision | 'receive' | 'return'
const PO_ACTIONS: readonly PoAction[] = ['submit', 'approve', 'receive', 'return', 'cancel', 'close']

const ACTION_LABEL: Record<PoAction, string> = {
  submit: 'Submit',
  approve: 'Approve',
  receive: 'Receive goods',
  return: 'Return goods',
  cancel: 'Cancel',
  close: 'Close',
}

const hasReceived = (po: PurchaseOrder) => po.lines.some((l) => Number(l.received_base_quantity) > 0)

/** Status rules from the endpoint docs, used when `allowed_actions` names none of these actions. */
function byStatus(po: PurchaseOrder, a: PoAction): boolean {
  switch (a) {
    case 'submit':
      return po.status === 'draft'
    case 'approve':
      return po.status === 'submitted'
    case 'receive':
      return po.status === 'approved' || po.status === 'partially_received'
    case 'return':
      return ['partially_received', 'received', 'closed'].includes(po.status) && hasReceived(po)
    case 'cancel':
      return ['draft', 'submitted', 'approved'].includes(po.status) && !hasReceived(po)
    case 'close':
      return po.status === 'partially_received'
  }
}

const actionsFor = (po: PurchaseOrder, canEdit: boolean) =>
  canEdit ? PO_ACTIONS.filter((a) => offered(po.allowed_actions, PO_ACTIONS, a, byStatus(po, a))) : []

type StatusTab = 'all' | PurchaseOrderStatus
type View = 'orders' | 'report'

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function PurchaseOrdersPage() {
  const { t } = useT()
  const { can } = useAccess()
  const canCreate = can('inventory', 'create')
  const canEdit = can('inventory', 'edit')
  const { branchIds, primaryBranch } = useScope()
  const [view, setView] = useState<View>('orders')
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Pick<PurchaseOrder, 'id' | 'branch_id'> | null>(null)

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Order from vendors, approve, receive goods at landed cost and return what is not right."
        actions={
          view === 'orders' && canCreate ? (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" />
              New purchase order
            </Button>
          ) : null
        }
      />
      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="report">Purchases report</TabsTrigger>
        </TabsList>
      </Tabs>
      {view === 'orders' ? (
        <OrdersView branchIds={branchIds} canEdit={canEdit} selected={selected} onSelect={setSelected} />
      ) : (
        <ReportView branchIds={branchIds} defaultBranchId={primaryBranch} />
      )}
      <CreatePurchaseOrderDialog
        open={creating}
        onClose={() => setCreating(false)}
        branchIds={branchIds}
        defaultBranchId={primaryBranch}
        onCreated={(po) => setSelected({ id: po.id, branch_id: po.branch_id })}
      />
    </>
  )
}

/* ---------------------------------------------------------------- orders */

type Selection = Pick<PurchaseOrder, 'id' | 'branch_id'>

function OrdersView({
  branchIds,
  canEdit,
  selected,
  onSelect,
}: {
  branchIds: string[]
  canEdit: boolean
  selected: Selection | null
  onSelect: (s: Selection | null) => void
}) {
  const { t } = useT()
  const list = usePurchaseOrders()
  const { data: vendors } = useVendors()
  const [tab, setTab] = useState<StatusTab>('all')

  const vendorName = (id: string) => vendors?.find((v) => v.id === id)?.name ?? '…'
  const multiBranch = branchIds.length > 1

  const rows = useMemo(() => list.data ?? [], [list.data])
  const counts = useMemo(() => {
    const c: Partial<Record<StatusTab, number>> = { all: rows.length }
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])
  const shown = useMemo(() => (tab === 'all' ? rows : rows.filter((r) => r.status === tab)), [rows, tab])

  const columns = useMemo<ColumnDef<PurchaseOrder, unknown>[]>(() => {
    const cols: ColumnDef<PurchaseOrder, unknown>[] = [
      { id: 'created', accessorFn: (r) => r.created_at, header: 'Created', cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.created_at)}</span> },
      {
        id: 'vendor',
        accessorFn: (r) => vendorName(r.vendor_id),
        header: t('common.vendor'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium">{vendorName(row.original.vendor_id)}</p>
            {row.original.reference && <p className="text-xs text-muted-foreground">{row.original.reference}</p>}
          </div>
        ),
      },
      { id: 'lines', accessorFn: (r) => r.lines.length, header: 'Lines', cell: ({ row }) => <span className="tabular-nums">{row.original.lines.length}</span> },
      {
        id: 'subtotal',
        accessorFn: (r) => r.subtotal_minor,
        header: 'Subtotal',
        cell: ({ row }) => <span className="tabular-nums">{formatMoney(row.original.subtotal_minor, row.original.currency)}</span>,
      },
      { id: 'expected', accessorFn: (r) => r.expected_on ?? '', header: 'Expected', cell: ({ row }) => (row.original.expected_on ? formatDate(row.original.expected_on) : '-') },
    ]
    if (multiBranch) cols.push({ id: 'branch', accessorFn: (r) => branchName(r.branch_id), header: t('common.branch') })
    cols.push({
      id: 'status',
      accessorFn: (r) => r.status,
      header: t('common.status'),
      cell: ({ row }) => <StatusBadge status={row.original.status} label={STATUS_LABEL[row.original.status]} tone={STATUS_TONE[row.original.status]} />,
    })
    return cols
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, multiBranch, vendors])

  const fromList = selected ? rows.find((r) => r.id === selected.id) : undefined

  return (
    <>
      <div className="-mx-1 overflow-x-auto px-1">
        <Tabs value={tab} onValueChange={(v) => setTab(v as StatusTab)}>
          <TabsList>
            {(['all', ...PO_STATUSES] as StatusTab[]).map((s) => (
              <TabsTrigger key={s} value={s} className="px-2.5">
                {s === 'all' ? t('common.all') : STATUS_LABEL[s]}
                <Badge variant="secondary" className="ms-1 h-4 min-w-4 px-1 text-[10px] tabular-nums">
                  {counts[s] ?? 0}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {list.error && !list.data ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlertCircleIcon />
            </EmptyMedia>
            <EmptyTitle>Purchase orders could not be loaded</EmptyTitle>
            <EmptyDescription>{errorMessage(list.error)}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => list.mutate()} disabled={list.isValidating}>
              <RefreshCwIcon data-icon="inline-start" />
              Retry
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          {list.error && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Showing the last loaded list</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center gap-2">
                {errorMessage(list.error)}
                <Button size="sm" variant="outline" onClick={() => list.mutate()} disabled={list.isValidating}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <DataTable
            cardTitle="vendor"
            columns={columns}
            data={shown}
            isLoading={list.isLoading}
            onRowClick={(r) => onSelect({ id: r.id, branch_id: r.branch_id })}
            defaultPageSize={25}
            initialSort={[{ id: 'created', desc: true }]}
            exportName="purchase-orders"
            exportRows={(r) =>
              r.map((x) => ({
                created: x.created_at,
                vendor: vendorName(x.vendor_id),
                reference: x.reference ?? '',
                branch: branchName(x.branch_id),
                status: x.status,
                currency: x.currency,
                subtotal: x.subtotal_minor / 100,
                expected_on: x.expected_on ?? '',
              }))
            }
            emptyTitle={tab === 'all' ? 'No purchase orders yet' : `No ${STATUS_LABEL[tab].toLowerCase()} purchase orders`}
          />
        </>
      )}

      <DetailSheet target={selected} fromList={fromList} onClose={() => onSelect(null)} vendorName={vendorName} canEdit={canEdit} />
    </>
  )
}

/* ---------------------------------------------------------------- detail */

function DetailSheet({
  target,
  fromList,
  onClose,
  vendorName,
  canEdit,
}: {
  target: Pick<PurchaseOrder, 'id' | 'branch_id'> | null
  fromList: PurchaseOrder | undefined
  onClose: () => void
  vendorName: (id: string) => string
  canEdit: boolean
}) {
  const { t } = useT()
  const detail = usePurchaseOrder(target)
  const po = detail.data ?? fromList
  const { receipts, returns } = usePurchaseHistory(po ?? null)
  const items = useInventoryItems()
  const [decision, setDecision] = useState<PurchaseDecision | null>(null)
  const [receiving, setReceiving] = useState(false)
  const [returning, setReturning] = useState(false)

  const run = (a: PoAction) => {
    if (a === 'receive') setReceiving(true)
    else if (a === 'return') setReturning(true)
    else setDecision(a)
  }

  const actions = po ? actionsFor(po, canEdit) : []

  return (
    <>
      <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full sm:max-w-lg">
          {!po ? (
            <div className="flex flex-col gap-3 p-4">
              {detail.error ? (
                <ErrorAlert message={errorMessage(detail.error)} />
              ) : (
                <>
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-24" />
                </>
              )}
            </div>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle>{vendorName(po.vendor_id)}</SheetTitle>
                <SheetDescription>
                  {branchName(po.branch_id)} · {po.currency}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 text-sm">
                <div className="flex items-center gap-2">
                  <StatusBadge status={po.status} label={STATUS_LABEL[po.status]} tone={STATUS_TONE[po.status]} />
                  {detail.isValidating && <Spinner className="size-3.5 text-muted-foreground" />}
                </div>
                {detail.error && <ErrorAlert message={`Showing the last loaded copy. ${errorMessage(detail.error)}`} />}
                <dl className="grid grid-cols-2 gap-3">
                  {(
                    [
                      [t('common.reference'), po.reference || '-'],
                      ['Expected on', po.expected_on ? formatDate(po.expected_on) : '-'],
                      ['Created', formatDateTime(po.created_at)],
                      ['Approved', po.approved_at ? formatDateTime(po.approved_at) : '-'],
                      ['Reason', po.reason_code || '-'],
                      ['Subtotal', formatMoney(po.subtotal_minor, po.currency)],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                {po.note && <p className="whitespace-pre-wrap text-muted-foreground">{po.note}</p>}

                <Separator />
                <section aria-label="Lines" className="flex flex-col gap-2">
                  <h3 className="font-medium">Lines</h3>
                  <ul className="divide-y rounded-lg border">
                    {po.lines.map((l) => {
                      const item = items.byId.get(l.inventory_item_id)
                      const unit = item?.base_unit
                      return (
                        <li key={l.line_no} className="flex flex-col gap-1 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium">{itemLabel(item)}</span>
                            <span className="tabular-nums">{formatMoney(l.line_total_minor, po.currency)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatQty(l.quantity, l.unit)} × {formatMoney(l.unit_price_minor, po.currency)}
                          </p>
                          <p className="text-xs tabular-nums text-muted-foreground">
                            Ordered {formatQty(l.base_quantity, unit)} · Received {formatQty(l.received_base_quantity, unit)} ·{' '}
                            <span className={Number(l.open_base_quantity) > 0 ? 'font-medium text-foreground' : ''}>Open {formatQty(l.open_base_quantity, unit)}</span>
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                </section>

                <History po={po} receipts={receipts} returns={returns} />
              </div>
              {actions.length > 0 && (
                <SheetFooter className="flex-row flex-wrap">
                  {actions.map((a) => (
                    <Button key={a} size="sm" variant={a === 'cancel' || a === 'close' ? 'destructive' : a === 'return' ? 'outline' : 'default'} onClick={() => run(a)}>
                      {ACTION_LABEL[a]}
                    </Button>
                  ))}
                </SheetFooter>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
      <DecisionDialog po={po} decision={decision} onClose={() => setDecision(null)} />
      <ReceiveDialog po={po} open={receiving} onClose={() => setReceiving(false)} />
      <ReturnDialog po={po} open={returning} onClose={() => setReturning(false)} />
    </>
  )
}

function History({ po, receipts, returns }: { po: PurchaseOrder } & ReturnType<typeof usePurchaseHistory>) {
  const items = useInventoryItems()
  if (!receipts.data?.length && !returns.data?.length && !receipts.error && !returns.error) return null
  return (
    <>
      <Separator />
      <section aria-label="Receipts" className="flex flex-col gap-2">
        <h3 className="font-medium">Goods receipts</h3>
        {receipts.error && <ErrorAlert message={errorMessage(receipts.error)} />}
        {!receipts.data?.length && !receipts.error && <p className="text-muted-foreground">Nothing received yet.</p>}
        {receipts.data?.map((r) => (
          <div key={r.id} className="rounded-lg border p-3">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{formatDateTime(r.received_at)}</span>
              <span className="tabular-nums">{formatMoney(r.goods_value_minor + r.delivery_cost_minor, r.currency)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Goods {formatMoney(r.goods_value_minor, r.currency)} · Delivery {formatMoney(r.delivery_cost_minor, r.currency)}
              {r.invoice_reference ? ` · Invoice ${r.invoice_reference}` : ''}
            </p>
            <ul className="mt-2 flex flex-col gap-0.5 text-xs">
              {r.lines.map((l) => {
                const item = items.byId.get(l.inventory_item_id)
                return (
                  <li key={l.inventory_item_id} className="flex justify-between gap-2 tabular-nums">
                    <span>
                      {itemLabel(item)} · {formatQty(l.base_quantity, item?.base_unit)}
                    </span>
                    <span className="text-muted-foreground">
                      landed {formatMoney(Math.round(Number(l.landed_cost_per_unit)), r.currency)}/{item?.base_unit ?? 'unit'}
                    </span>
                  </li>
                )
              })}
            </ul>
            {r.note && <p className="mt-1 text-xs text-muted-foreground">{r.note}</p>}
          </div>
        ))}
      </section>
      {(returns.data?.length || returns.error) && (
        <section aria-label="Returns" className="flex flex-col gap-2">
          <h3 className="font-medium">Vendor returns</h3>
          {returns.error && <ErrorAlert message={errorMessage(returns.error)} />}
          {returns.data?.map((r) => (
            <div key={r.id} className="rounded-lg border p-3">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{formatDateTime(r.returned_at)}</span>
                <span className="tabular-nums">Credit {formatMoney(r.credit_value_minor, r.currency)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {r.reason_code.replace(/_/g, ' ')}
                {r.credit_reference ? ` · Credit note ${r.credit_reference}` : ''}
              </p>
              <ul className="mt-2 flex flex-col gap-0.5 text-xs">
                {r.lines.map((l) => {
                  const item = items.byId.get(l.inventory_item_id)
                  return (
                    <li key={l.inventory_item_id} className="flex justify-between gap-2 tabular-nums">
                      <span>
                        {itemLabel(item)} · {formatQty(l.base_quantity, item?.base_unit)}
                      </span>
                      <span className="text-muted-foreground">{formatMoney(l.credit_value_minor, po.currency)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

/* ---------------------------------------------------------------- report */

type ReportRow = PurchaseReportRowResponseDto & { id: string }

function ReportView({ branchIds, defaultBranchId }: { branchIds: string[]; defaultBranchId: string | undefined }) {
  const { t } = useT()
  const { data: vendors } = useVendors()
  const items = useInventoryItems()
  const [branch, setBranch] = useState<string | null>(null)
  const branchId = branch && branchIds.includes(branch) ? branch : (defaultBranchId ?? branchIds[0] ?? null)
  const [fromDay, setFromDay] = useState(() => localDay(new Date(Date.now() - 29 * 86_400_000)))
  const [toDay, setToDay] = useState(() => localDay(new Date()))
  const validRange = !!fromDay && !!toDay && fromDay <= toDay
  const { from, to } = validRange ? periodBounds(fromDay, toDay) : { from: '', to: '' }
  const report = usePurchaseReport(validRange ? branchId : null, from, to)

  const vendorName = (id: string) => vendors?.find((v) => v.id === id)?.name ?? '…'
  const rows = useMemo<ReportRow[]>(
    () => (report.data ?? []).map((r) => ({ ...r, id: `${r.vendor_id}:${r.inventory_item_id}:${r.currency}` })),
    [report.data],
  )

  const columns = useMemo<ColumnDef<ReportRow, unknown>[]>(
    () => [
      { id: 'vendor', accessorFn: (r) => vendorName(r.vendor_id), header: t('common.vendor'), cell: ({ row }) => <span className="font-medium">{vendorName(row.original.vendor_id)}</span> },
      { id: 'item', accessorFn: (r) => itemLabel(items.byId.get(r.inventory_item_id)), header: 'Item' },
      { accessorKey: 'currency', header: 'Currency' },
      {
        id: 'received',
        accessorFn: (r) => Number(r.received_quantity),
        header: 'Received',
        cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.received_quantity, items.byId.get(row.original.inventory_item_id)?.base_unit)}</span>,
      },
      {
        id: 'returned',
        accessorFn: (r) => Number(r.returned_quantity),
        header: 'Returned',
        cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.returned_quantity, items.byId.get(row.original.inventory_item_id)?.base_unit)}</span>,
      },
      ...(
        [
          ['goods_value_minor', 'Goods'],
          ['delivery_cost_minor', 'Delivery'],
          ['return_credit_minor', 'Return credit'],
          ['net_cost_minor', 'Net cost'],
        ] as const
      ).map(
        ([k, label]): ColumnDef<ReportRow, unknown> => ({
          accessorKey: k,
          header: label,
          cell: ({ row }) => <span className={`tabular-nums ${k === 'net_cost_minor' ? 'font-medium' : ''}`}>{formatMoney(row.original[k], row.original.currency)}</span>,
        }),
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, vendors, items.byId],
  )

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        {branchIds.length > 1 && (
          <Field className="w-48">
            <FieldLabel htmlFor="po-report-branch">{t('common.branch')}</FieldLabel>
            <OptionSelect id="po-report-branch" value={branchId ?? ''} onValueChange={setBranch} options={branchIds.map((id) => ({ value: id, label: branchName(id) }))} />
          </Field>
        )}
        <Field className="w-40">
          <FieldLabel htmlFor="po-report-from">From</FieldLabel>
          <Input id="po-report-from" type="date" value={fromDay} max={toDay} onChange={(e) => setFromDay(e.target.value)} />
        </Field>
        <Field className="w-40">
          <FieldLabel htmlFor="po-report-to">To</FieldLabel>
          <Input id="po-report-to" type="date" value={toDay} min={fromDay} onChange={(e) => setToDay(e.target.value)} />
        </Field>
        {report.isValidating && !report.isLoading && <Spinner className="mb-2.5 size-4 text-muted-foreground" aria-label={t('common.loading')} />}
      </div>
      <p className="text-xs text-muted-foreground">Receipts net of returns, per vendor, item and currency. Amounts in different currencies are never added together.</p>
      {!validRange && <ErrorAlert message="Choose a start date on or before the end date." />}
      {report.error && <ErrorAlert message={errorMessage(report.error)} />}
      <DataTable
        cardTitle="vendor"
        columns={columns}
        data={rows}
        isLoading={report.isLoading}
        defaultPageSize={25}
        exportName={`purchases-${fromDay}-${toDay}`}
        exportRows={(r) =>
          r.map((x) => ({
            vendor: vendorName(x.vendor_id),
            item: itemLabel(items.byId.get(x.inventory_item_id)),
            currency: x.currency,
            received_quantity: x.received_quantity,
            returned_quantity: x.returned_quantity,
            goods: x.goods_value_minor / 100,
            delivery: x.delivery_cost_minor / 100,
            return_credit: x.return_credit_minor / 100,
            net_cost: x.net_cost_minor / 100,
          }))
        }
        emptyTitle="No purchases in this period"
      />
    </>
  )
}
