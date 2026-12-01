'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, ArrowRightIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useScope } from '@/hooks/use-scope'
import { useInventoryItems, useStockWrite, useTransfer, useTransfers } from '@/hooks/use-stock-ops'
import { branchName, currentTenantBranches } from '@/lib/directory'
import { useT } from '@/lib/i18n/use-t'
import { cn } from '@/lib/utils'
import { formatDateTime, formatMoney, formatQty } from '@/lib/utils/format'
import { ApiError, errorMessage, operationId, wasReported } from '@/services/api/client'
import { offered } from '@/services/api/mappers'
import {
  decideTransfer,
  isQuantity,
  itemLabel,
  moveTransfer,
  requestTransfer,
  UNITS,
  type InventoryItemDto,
  type Transfer,
  type TransferAction,
  type TransferStatus,
  type Unit,
} from '@/services/api/modules/stock-control'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'
type View = 'branch' | 'chain'

const STATUSES: TransferStatus[] = ['requested', 'approved', 'dispatched', 'received', 'rejected', 'cancelled']
const STATUS_LABEL: Record<TransferStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  dispatched: 'Dispatched',
  received: 'Received',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const STATUS_TONE: Record<TransferStatus, Tone> = {
  requested: 'warning',
  approved: 'info',
  dispatched: 'info',
  received: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

const ACTIONS: readonly TransferAction[] = ['approve', 'reject', 'cancel', 'dispatch', 'receive']
/** Documented status rule per action, used when `allowed_actions` names none of them. */
const BY_STATUS: Record<TransferAction, TransferStatus[]> = {
  approve: ['requested'],
  reject: ['requested'],
  cancel: ['requested', 'approved'],
  dispatch: ['approved'],
  receive: ['dispatched'],
}
const ACTION_LABEL: Record<TransferAction, string> = { approve: 'Approve', reject: 'Reject', cancel: 'Cancel transfer', dispatch: 'Dispatch', receive: 'Receive' }

const available = (t: Transfer, a: TransferAction) => offered(t.allowed_actions, ACTIONS, a, BY_STATUS[a].includes(t.status))

/** Received less than dispatched: the shortage is known only after the receipt. */
const hasShortage = (t: Transfer) => t.lines.some((l) => l.shortage_quantity != null && Number(l.shortage_quantity) > 0)

export default function TransfersPage() {
  const { t } = useT()
  const { can } = useAccess()
  const canCreate = can('inventory', 'create')
  const canEdit = can('inventory', 'edit')
  const [view, setView] = useState<View>('branch')
  const [status, setStatus] = useState('all')
  const list = useTransfers(view)
  const [requesting, setRequesting] = useState(false)
  const [viewing, setViewing] = useState<Transfer | null>(null)

  const rows = useMemo(() => (list.data ?? []).filter((x) => status === 'all' || x.status === status), [list.data, status])
  const chainForbidden = view === 'chain' && list.error instanceof ApiError && list.error.status === 403

  const columns = useMemo<ColumnDef<Transfer, unknown>[]>(
    () => [
      {
        id: 'route',
        accessorFn: (x) => `${branchName(x.source_branch_id)} ${branchName(x.destination_branch_id)}`,
        header: 'From → To',
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 font-medium">
            {branchName(row.original.source_branch_id)}
            <ArrowRightIcon className="size-3.5 text-muted-foreground" aria-label="to" />
            {branchName(row.original.destination_branch_id)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('common.status'),
        cell: ({ row }) => (
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={row.original.status} label={STATUS_LABEL[row.original.status]} tone={STATUS_TONE[row.original.status]} />
            {row.original.status === 'received' && hasShortage(row.original) && <StatusBadge status="shortage" label="Shortage" tone="danger" />}
          </span>
        ),
      },
      { id: 'lines', accessorFn: (x) => x.lines.length, header: t('common.items'), cell: ({ row }) => <span className="tabular-nums">{row.original.lines.length}</span> },
      {
        id: 'value',
        accessorFn: (x) => x.estimated_value_minor ?? -1,
        header: 'Est. value',
        cell: ({ row }) =>
          row.original.estimated_value_minor == null ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <span className="tabular-nums">{formatMoney(row.original.estimated_value_minor, row.original.value_currency ?? undefined)}</span>
          ),
      },
      {
        id: 'ho',
        accessorFn: (x) => (x.requires_head_office ? 1 : 0),
        header: 'Approval',
        cell: ({ row }) => (row.original.requires_head_office ? <Badge variant="outline">Head office</Badge> : <span className="text-muted-foreground">Branch</span>),
      },
      { id: 'created', accessorFn: (x) => x.created_at, header: 'Requested', cell: ({ row }) => formatDateTime(row.original.created_at) },
    ],
    [t],
  )

  return (
    <>
      <PageHeader
        title="Stock transfers"
        description="Move stock between branches: request, approve, dispatch from the source and receive at the destination."
        actions={
          canCreate && (
            <Button onClick={() => setRequesting(true)}>
              <PlusIcon data-icon="inline-start" />
              Request transfer
            </Button>
          )
        }
      />

      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <TabsList>
          <TabsTrigger value="branch">My branches</TabsTrigger>
          <TabsTrigger value="chain">Chain</TabsTrigger>
        </TabsList>
      </Tabs>

      {chainForbidden ? (
        <Alert>
          <AlertCircleIcon />
          <AlertDescription>Only head office or regional managers can see chain transfers.</AlertDescription>
        </Alert>
      ) : list.error && !list.data ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlertCircleIcon />
            </EmptyMedia>
            <EmptyTitle>Transfers could not be loaded</EmptyTitle>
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
        <DataTable
          columns={columns}
          data={rows}
          isLoading={list.isLoading}
          onRowClick={setViewing}
          cardTitle="route"
          initialSort={[{ id: 'created', desc: true }]}
          exportName={`transfers-${view}`}
          exportRows={(r) =>
            r.map((x) => ({
              from: branchName(x.source_branch_id),
              to: branchName(x.destination_branch_id),
              status: x.status,
              lines: x.lines.length,
              estimated_value_minor: x.estimated_value_minor ?? '',
              currency: x.value_currency ?? '',
              head_office: x.requires_head_office ? 'yes' : 'no',
              requested: x.created_at,
            }))
          }
          emptyTitle="No transfers"
          emptyDescription={canCreate ? 'Request a transfer to move stock between branches.' : undefined}
          filters={
            <OptionSelect
              className="h-9 w-44"
              value={status}
              onValueChange={setStatus}
              aria-label={t('common.status')}
              options={[{ value: 'all', label: `${t('common.status')}: ${t('common.all')}` }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
            />
          }
        />
      )}

      <RequestDialog open={requesting} onClose={() => setRequesting(false)} onCreated={setViewing} />
      <TransferSheet target={viewing} onClose={() => setViewing(null)} canEdit={canEdit} />
    </>
  )
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

const BASE = '__base__'
const unitOptions = (item: InventoryItemDto | undefined) => [
  { value: BASE, label: item ? `${item.base_unit} (base)` : 'Base unit' },
  ...UNITS.filter((u) => u !== item?.base_unit).map((u) => ({ value: u, label: u })),
]

/* -------------------------------------------------------------- request */

interface DraftLine {
  key: string
  itemId: string
  quantity: string
  unit: string
}
const blankLine = (): DraftLine => ({ key: operationId(), itemId: '', quantity: '', unit: BASE })

function RequestDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (t: Transfer) => void }) {
  const { t } = useT()
  const { run } = useStockWrite()
  const { branchIds } = useScope()
  const items = useInventoryItems()
  const [transferId, setTransferId] = useState('')
  const [source, setSource] = useState('')
  const [destination, setDestination] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([blankLine()])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    // One client id per opening: resubmitting after a lost response returns the same transfer.
    setTransferId(operationId())
    setSource(branchIds[0] ?? '')
    setDestination(currentTenantBranches.find((b) => b.id !== branchIds[0])?.id ?? '')
    setLines([blankLine()])
    setNote('')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const branchOptions = currentTenantBranches.map((b) => ({ value: b.id, label: b.name }))
  const itemOptions = items.active.map((i) => ({ value: i.id, label: itemLabel(i) }))
  const setLine = (key: string, patch: Partial<DraftLine>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!source || !destination) return setError('Choose both branches.')
    if (source === destination) return setError('The source and destination must be different branches.')
    const filled = lines.filter((l) => l.itemId || l.quantity.trim())
    if (!filled.length) return setError('Add at least one item.')
    if (filled.some((l) => !l.itemId || !isQuantity(l.quantity))) return setError('Every line needs an item and a quantity greater than zero.')
    if (new Set(filled.map((l) => l.itemId)).size !== filled.length) return setError('Each item can appear only once.')
    setBusy(true)
    setError(null)
    try {
      const created = await run(() =>
        requestTransfer({
          id: transferId,
          source_branch_id: source,
          destination_branch_id: destination,
          ...(note.trim() ? { note: note.trim() } : {}),
          lines: filled.map((l) => ({ inventory_item_id: l.itemId, quantity: l.quantity.trim(), ...(l.unit !== BASE ? { unit: l.unit as Unit } : {}) })),
        }),
      )
      toast[created.duplicate ? 'info' : 'success'](created.duplicate ? 'This transfer was already requested — showing it.' : 'Transfer requested')
      onClose()
      onCreated(created)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Request transfer</DialogTitle>
          <DialogDescription>Large transfers above the tenant threshold go to head office for approval.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="tr-src">From</FieldLabel>
              <OptionSelect id="tr-src" value={source} onValueChange={setSource} options={branchOptions} />
            </Field>
            <Field>
              <FieldLabel htmlFor="tr-dst">To</FieldLabel>
              <OptionSelect id="tr-dst" value={destination} onValueChange={setDestination} options={branchOptions.map((o) => ({ ...o, disabled: o.value === source }))} />
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('common.items')}</span>
            {lines.map((l, idx) => {
              const item = items.byId.get(l.itemId)
              return (
                <div key={l.key} className="grid grid-cols-[1fr_6rem_6rem_auto] items-center gap-2">
                  <OptionSelect value={l.itemId} onValueChange={(v) => setLine(l.key, { itemId: v, unit: BASE })} options={itemOptions} placeholder="Item" aria-label={`Item ${idx + 1}`} />
                  <Input inputMode="decimal" placeholder="Qty" aria-label={`Quantity ${idx + 1}`} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                  <OptionSelect value={l.unit} onValueChange={(v) => setLine(l.key, { unit: v })} options={unitOptions(item)} aria-label={`Unit ${idx + 1}`} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove line ${idx + 1}`}
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              )
            })}
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setLines((prev) => [...prev, blankLine()])}>
              <PlusIcon data-icon="inline-start" />
              Add item
            </Button>
          </div>
          <Field>
            <FieldLabel htmlFor="tr-note">{t('common.notes')} (optional)</FieldLabel>
            <Textarea id="tr-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </Field>
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Request transfer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* --------------------------------------------------------------- detail */

function TransferSheet({ target, onClose, canEdit }: { target: Transfer | null; onClose: () => void; canEdit: boolean }) {
  const { t } = useT()
  const items = useInventoryItems()
  const detail = useTransfer(target)
  const x = detail.data ?? target
  const [action, setAction] = useState<TransferAction | null>(null)

  const shortage = x ? hasShortage(x) : false
  const actions = x && canEdit ? ACTIONS.filter((a) => available(x, a)) : []

  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {!x ? (
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-40" />
          </div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-1.5">
                {branchName(x.source_branch_id)}
                <ArrowRightIcon className="size-4 text-muted-foreground" aria-label="to" />
                {branchName(x.destination_branch_id)}
              </SheetTitle>
              <SheetDescription>Requested {formatDateTime(x.created_at)}</SheetDescription>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={x.status} label={x.status === 'received' && shortage ? 'Received with shortage' : STATUS_LABEL[x.status]} tone={x.status === 'received' && shortage ? 'warning' : STATUS_TONE[x.status]} />
                {x.requires_head_office && <Badge variant="outline">Head office approval</Badge>}
                {x.estimated_value_minor != null && (
                  <span className="text-muted-foreground">Est. {formatMoney(x.estimated_value_minor, x.value_currency ?? undefined)}</span>
                )}
                {detail.isValidating && <Spinner className="size-3.5 text-muted-foreground" />}
              </div>
              {detail.error && <ErrorAlert message={errorMessage(detail.error)} />}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-end">Requested</TableHead>
                    <TableHead className="text-end">Dispatched</TableHead>
                    <TableHead className="text-end">Received</TableHead>
                    <TableHead className="text-end">Shortage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {x.lines.map((l) => {
                    const item = items.byId.get(l.inventory_item_id)
                    const short = l.shortage_quantity != null && Number(l.shortage_quantity) > 0
                    return (
                      <TableRow key={l.line_no} className={cn(short && 'bg-destructive/5')}>
                        <TableCell className="font-medium">{itemLabel(item)}</TableCell>
                        <TableCell className="text-end tabular-nums">{formatQty(l.requested_quantity, item?.base_unit)}</TableCell>
                        <TableCell className="text-end tabular-nums">{formatQty(l.dispatched_quantity)}</TableCell>
                        <TableCell className="text-end tabular-nums">{formatQty(l.received_quantity)}</TableCell>
                        <TableCell className={cn('text-end tabular-nums', short && 'font-medium text-destructive')}>{formatQty(l.shortage_quantity)}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              {(x.note || x.reason_code || x.receive_note) && (
                <dl className="grid gap-2">
                  {(
                    [
                      [t('common.notes'), x.note],
                      ['Reason', x.reason_code],
                      ['Receipt note', x.receive_note],
                    ] as const
                  )
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-xs text-muted-foreground">{k}</dt>
                        <dd className="whitespace-pre-wrap">{v}</dd>
                      </div>
                    ))}
                </dl>
              )}
              <Separator />
              <dl className="grid grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ['Approved', x.approved_at],
                    ['Dispatched', x.dispatched_at],
                    ['Received', x.received_at],
                    ['Closed', x.closed_at],
                  ] as const
                )
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd>{formatDateTime(v!)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
            {actions.length > 0 && (
              <SheetFooter className="flex-row flex-wrap">
                {actions.map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant={a === 'reject' || a === 'cancel' ? 'destructive' : a === 'approve' || a === 'dispatch' || a === 'receive' ? 'default' : 'outline'}
                    onClick={() => setAction(a)}
                  >
                    {ACTION_LABEL[a]}
                  </Button>
                ))}
              </SheetFooter>
            )}
          </>
        )}
      </SheetContent>
      {x && (action === 'approve' || action === 'reject' || action === 'cancel') && (
        <DecisionDialog transfer={x} action={action} onClose={() => setAction(null)} onDone={() => (setAction(null), void detail.mutate())} />
      )}
      {x && (action === 'dispatch' || action === 'receive') && (
        <MovementDialog transfer={x} action={action} items={items.byId} onClose={() => setAction(null)} onDone={() => (setAction(null), void detail.mutate())} />
      )}
    </Sheet>
  )
}

const DECISION_COPY: Record<'approve' | 'reject' | 'cancel', { title: string; body: string; reason: boolean }> = {
  approve: { title: 'Approve transfer', body: 'The source branch can then dispatch the stock.', reason: false },
  reject: { title: 'Reject transfer', body: 'The request is closed; no stock moves.', reason: true },
  cancel: { title: 'Cancel transfer', body: 'The transfer is closed before dispatch; no stock moves.', reason: true },
}

function DecisionDialog({
  transfer,
  action,
  onClose,
  onDone,
}: {
  transfer: Transfer
  action: 'approve' | 'reject' | 'cancel'
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useT()
  const { run } = useStockWrite()
  const copy = DECISION_COPY[action]
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (copy.reason && !reason.trim()) return setError('Enter a reason.')
    setBusy(true)
    setError(null)
    try {
      // Sends the version on screen; if the transfer moved on, the server refuses and the lists reload.
      const next = await run(() => decideTransfer(transfer, action, copy.reason ? reason.trim() : undefined))
      toast[next.duplicate ? 'info' : 'success'](next.duplicate ? 'Already applied.' : `Transfer ${STATUS_LABEL[next.status].toLowerCase()}`)
      onDone()
    } catch (err) {
      if (!wasReported(err)) toast.error(errorMessage(err))
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            {branchName(transfer.source_branch_id)} → {branchName(transfer.destination_branch_id)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-muted-foreground">{copy.body}</p>
          {copy.reason && (
            <Field data-invalid={(!!error && !reason.trim()) || undefined}>
              <FieldLabel htmlFor="tr-reason">Reason</FieldLabel>
              <Input id="tr-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. not_needed" />
            </Field>
          )}
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant={copy.reason ? 'destructive' : 'default'} disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              {ACTION_LABEL[action]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MovementDialog({
  transfer,
  action,
  items,
  onClose,
  onDone,
}: {
  transfer: Transfer
  action: 'dispatch' | 'receive'
  items: Map<string, InventoryItemDto>
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useT()
  const { run } = useStockWrite()
  const dispatching = action === 'dispatch'
  /** Expected quantity per line: requested on dispatch, dispatched on receipt. */
  const expected = (l: Transfer['lines'][number]) => (dispatching ? l.requested_quantity : (l.dispatched_quantity ?? '0'))
  // One operation id per opening: a resubmit after a lost response replays, never moves stock twice.
  const [opId] = useState(operationId)
  const [asExpected, setAsExpected] = useState(true)
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(transfer.lines.map((l) => [l.inventory_item_id, expected(l)])))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!asExpected && transfer.lines.some((l) => !isQuantity(qty[l.inventory_item_id] ?? '', true)))
      return setError('Enter a quantity of zero or more for every line.')
    setBusy(true)
    setError(null)
    try {
      const next = await run(() =>
        moveTransfer(transfer, action, {
          operationId: opId,
          lines: asExpected ? undefined : transfer.lines.map((l) => ({ inventory_item_id: l.inventory_item_id, quantity: qty[l.inventory_item_id].trim() })),
          note: note.trim() || undefined,
        }),
      )
      if (next.duplicate) toast.info('Already recorded — showing the recorded result.')
      else if (!dispatching && hasShortage(next)) toast.warning('Received with a shortage')
      else toast.success(dispatching ? 'Transfer dispatched' : 'Transfer received')
      onDone()
    } catch (err) {
      if (!wasReported(err)) toast.error(errorMessage(err))
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{dispatching ? 'Dispatch transfer' : 'Receive transfer'}</DialogTitle>
          <DialogDescription>
            {dispatching
              ? `Stock leaves ${branchName(transfer.source_branch_id)} now.`
              : `Stock enters ${branchName(transfer.destination_branch_id)}. Receiving less than was dispatched records a shortage.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field orientation="horizontal">
            <Switch id="tr-as-expected" checked={asExpected} onCheckedChange={setAsExpected} />
            <FieldLabel htmlFor="tr-as-expected">{dispatching ? 'Dispatch as requested' : 'Received everything dispatched'}</FieldLabel>
          </Field>
          <ul className="flex flex-col divide-y rounded-md border">
            {transfer.lines.map((l) => {
              const item = items.get(l.inventory_item_id)
              const exp = expected(l)
              const v = qty[l.inventory_item_id] ?? ''
              const short = !dispatching && !asExpected && isQuantity(v, true) && Number(v) < Number(exp)
              return (
                <li key={l.line_no} className="flex flex-col gap-1 px-3 py-2 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium">{itemLabel(item)}</span>
                    <span className="text-xs text-muted-foreground">
                      {dispatching ? 'Requested' : 'Dispatched'} {formatQty(exp, item?.base_unit)}
                    </span>
                    {!asExpected && (
                      <Input
                        inputMode="decimal"
                        className="h-8 w-24 text-end tabular-nums"
                        aria-label={`${dispatching ? 'Dispatch' : 'Received'} quantity of ${itemLabel(item)}`}
                        value={v}
                        onChange={(e) => setQty((prev) => ({ ...prev, [l.inventory_item_id]: e.target.value }))}
                      />
                    )}
                  </div>
                  {short && (
                    <p className="text-xs text-destructive">
                      Will be recorded as a shortage of {formatQty(String(Math.round((Number(exp) - Number(v)) * 1e6) / 1e6), item?.base_unit)}.
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          {!dispatching && (
            <Field>
              <FieldLabel htmlFor="tr-rnote">Receipt note (optional)</FieldLabel>
              <Textarea id="tr-rnote" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              <FieldDescription>e.g. what was damaged or missing.</FieldDescription>
            </Field>
          )}
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              {dispatching ? 'Dispatch' : 'Receive'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
