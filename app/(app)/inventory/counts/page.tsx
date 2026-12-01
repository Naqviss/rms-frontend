'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, ClipboardListIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useScope } from '@/hooks/use-scope'
import { useCount, useCounts, useInventoryItems, useStockWrite } from '@/hooks/use-stock-ops'
import { branchName } from '@/lib/directory'
import { useT } from '@/lib/i18n/use-t'
import { cn } from '@/lib/utils'
import { formatDateTime, formatQty } from '@/lib/utils/format'
import { errorMessage, operationId, wasReported } from '@/services/api/client'
import {
  decideCount,
  isQuantity,
  itemLabel,
  recordCountLines,
  startCount,
  type CountDecision,
  type StockCount,
  type StockCountStatus,
} from '@/services/api/modules/stock-control'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const STATUSES: StockCountStatus[] = ['open', 'submitted', 'approved', 'rejected', 'cancelled']
const STATUS_LABEL: Record<StockCountStatus, string> = {
  open: 'Open',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const STATUS_TONE: Record<StockCountStatus, Tone> = {
  open: 'info',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

const DECISION: Record<CountDecision, { title: string; action: string; body: string; reason: boolean; destructive?: boolean }> = {
  submit: { title: 'Submit count', action: 'Submit for approval', body: 'Counting is locked and the count goes to a manager for approval.', reason: false },
  approve: {
    title: 'Approve variances',
    action: 'Approve',
    body: 'Posts a count_correction stock movement for every line whose counted quantity differs from the system quantity. Balances change immediately.',
    reason: false,
  },
  reject: { title: 'Reject count', action: 'Reject', body: 'The count is closed without changing any stock.', reason: true, destructive: true },
  cancel: { title: 'Cancel count', action: 'Cancel count', body: 'The count is closed without changing any stock.', reason: true, destructive: true },
}

const isVariance = (v: string | null | undefined) => v != null && v !== '' && Number(v) !== 0

export default function StockCountsPage() {
  const { t } = useT()
  const { can } = useAccess()
  const canCreate = can('inventory', 'create')
  const canEdit = can('inventory', 'edit')
  const { branchIds } = useScope()
  const list = useCounts()
  const [status, setStatus] = useState('all')
  const [starting, setStarting] = useState(false)
  const [viewing, setViewing] = useState<StockCount | null>(null)

  const rows = useMemo(
    () => (list.data ?? []).filter((c) => status === 'all' || c.status === status).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [list.data, status],
  )
  const multiBranch = branchIds.length > 1

  const columns = useMemo<ColumnDef<StockCount, unknown>[]>(() => {
    const cols: ColumnDef<StockCount, unknown>[] = [
      { id: 'created', accessorFn: (c) => c.created_at, header: 'Started', cell: ({ row }) => formatDateTime(row.original.created_at) },
      {
        accessorKey: 'status',
        header: t('common.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} label={STATUS_LABEL[row.original.status]} tone={STATUS_TONE[row.original.status]} />,
      },
      {
        id: 'progress',
        accessorFn: (c) => c.counted_lines,
        header: 'Counted',
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.counted_lines} / {row.original.line_count}
          </span>
        ),
      },
      {
        accessorKey: 'variance_lines',
        header: 'Variances',
        cell: ({ row }) => (
          <span className={cn('tabular-nums', row.original.variance_lines > 0 && 'font-medium text-warning-foreground dark:text-warning')}>
            {row.original.variance_lines}
          </span>
        ),
      },
      { accessorKey: 'note', header: t('common.notes'), cell: ({ row }) => <span className="text-muted-foreground">{row.original.note || '-'}</span> },
    ]
    if (multiBranch) cols.splice(1, 0, { id: 'branch', accessorFn: (c) => branchName(c.branch_id), header: t('common.branch') })
    return cols
  }, [t, multiBranch])

  return (
    <>
      <PageHeader
        title="Stock counts"
        description="Count what is on the shelf, review the variances against the system, and approve them into stock."
        actions={
          canCreate && (
            <Button onClick={() => setStarting(true)}>
              <PlusIcon data-icon="inline-start" />
              Start count
            </Button>
          )
        }
      />

      {list.error && !list.data ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AlertCircleIcon />
            </EmptyMedia>
            <EmptyTitle>Stock counts could not be loaded</EmptyTitle>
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
          cardTitle="created"
          exportName="stock-counts"
          exportRows={(r) =>
            r.map((c) => ({
              started: c.created_at,
              branch: branchName(c.branch_id),
              status: c.status,
              counted: c.counted_lines,
              lines: c.line_count,
              variances: c.variance_lines,
              note: c.note ?? '',
            }))
          }
          emptyTitle="No stock counts"
          emptyDescription={canCreate ? 'Start a count to check stock on hand against the system.' : undefined}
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

      <StartCountDialog open={starting} onClose={() => setStarting(false)} branchIds={branchIds} onStarted={setViewing} />
      <CountSheet target={viewing} onClose={() => setViewing(null)} canEdit={canEdit} />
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

/* ---------------------------------------------------------------- start */

function StartCountDialog({
  open,
  onClose,
  branchIds,
  onStarted,
}: {
  open: boolean
  onClose: () => void
  branchIds: string[]
  onStarted: (c: StockCount) => void
}) {
  const { t } = useT()
  const { run } = useStockWrite()
  const items = useInventoryItems()
  const [countId, setCountId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [note, setNote] = useState('')
  const [everything, setEverything] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    // One client id per opening: resubmitting after a lost response returns the same count.
    setCountId(operationId())
    setBranchId(branchIds[0] ?? '')
    setNote('')
    setEverything(true)
    setPicked(new Set())
    setSearch('')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.active.filter((i) => !q || itemLabel(i).toLowerCase().includes(q) || (i.sku ?? '').toLowerCase().includes(q))
  }, [items.active, search])

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!branchId) return setError('Choose a branch.')
    if (!everything && picked.size === 0) return setError('Pick at least one item, or count every active item.')
    if (!everything && picked.size > 500) return setError('A count can hold at most 500 items.')
    setBusy(true)
    setError(null)
    try {
      const c = await run(() => startCount(branchId, { id: countId, note: note.trim() || undefined, itemIds: everything ? undefined : [...picked] }))
      if (c.duplicate) toast.info('This count was already started — showing it.')
      else toast.success('Count started')
      onClose()
      onStarted(c)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start stock count</DialogTitle>
          <DialogDescription>The system quantity of each line is captured when you record it, not now.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {branchIds.length > 1 && (
            <Field>
              <FieldLabel htmlFor="cnt-branch">{t('common.branch')}</FieldLabel>
              <OptionSelect id="cnt-branch" value={branchId} onValueChange={setBranchId} options={branchIds.map((b) => ({ value: b, label: branchName(b) }))} />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="cnt-note">{t('common.notes')} (optional)</FieldLabel>
            <Input id="cnt-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month-end count, dry store" />
          </Field>
          <Field orientation="horizontal">
            <Switch id="cnt-all" checked={everything} onCheckedChange={setEverything} />
            <FieldLabel htmlFor="cnt-all">Count every active item</FieldLabel>
          </Field>
          {!everything && (
            <div className="flex flex-col gap-2">
              <Input placeholder="Search items" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search items" />
              <div className="max-h-64 overflow-y-auto rounded-md border">
                {items.isLoading ? (
                  <Skeleton className="m-2 h-24" />
                ) : shown.length === 0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">{t('common.noResults')}</p>
                ) : (
                  <ul className="divide-y">
                    {shown.map((i) => (
                      <li key={i.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50">
                          <Checkbox checked={picked.has(i.id)} onCheckedChange={(v) => toggle(i.id, !!v)} />
                          <span className="min-w-0 flex-1 truncate">{itemLabel(i)}</span>
                          <span className="text-xs text-muted-foreground">{i.base_unit}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <FieldDescription>{picked.size} selected (at most 500).</FieldDescription>
            </div>
          )}
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Start count
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------ worksheet */

function CountSheet({ target, onClose, canEdit }: { target: StockCount | null; onClose: () => void; canEdit: boolean }) {
  const { t } = useT()
  const { run } = useStockWrite()
  const detail = useCount(target)
  const items = useInventoryItems()
  const c = detail.data ?? target
  /** Typed quantities per item; kept across reloads so a refused save loses nothing. */
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  /** Line versions sent with a save that was refused: lines whose version moved since need a re-check. */
  const [sent, setSent] = useState<Record<string, number> | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [decision, setDecision] = useState<CountDecision | null>(null)

  useEffect(() => {
    setDrafts({})
    setSent(null)
    setError(null)
  }, [target?.id])

  const open = c?.status === 'open'
  const editable = open && canEdit
  const lines = c?.lines ?? []

  const edited = lines.filter((l) => {
    const v = drafts[l.inventory_item_id]
    return v !== undefined && v.trim() !== '' && v.trim() !== (l.counted_quantity ?? '')
  })
  const invalid = edited.filter((l) => !isQuantity(drafts[l.inventory_item_id], true))
  const recheck = sent ? lines.filter((l) => sent[l.inventory_item_id] !== undefined && sent[l.inventory_item_id] !== l.version) : []

  const save = async () => {
    if (!c || saving || !edited.length) return
    if (invalid.length) return setError(`Enter a number of zero or more for: ${invalid.map((l) => itemLabel(items.byId.get(l.inventory_item_id))).join(', ')}.`)
    const versions = Object.fromEntries(edited.map((l) => [l.inventory_item_id, l.version]))
    setSaving(true)
    setError(null)
    try {
      await run(() =>
        recordCountLines(
          c,
          edited.map((l) => ({ inventory_item_id: l.inventory_item_id, counted_quantity: drafts[l.inventory_item_id].trim(), expected_version: l.version })),
        ),
      )
      setDrafts((prev) => {
        const next = { ...prev }
        for (const l of edited) delete next[l.inventory_item_id]
        return next
      })
      setSent(null)
      toast.success(`${edited.length} line${edited.length === 1 ? '' : 's'} recorded`)
      await detail.mutate()
    } catch (err) {
      setSent(versions)
      setError(`${errorMessage(err)} Your typed quantities are kept; the latest counts have been loaded.`)
      await detail.mutate()
    } finally {
      setSaving(false)
    }
  }

  const actions: { key: CountDecision; show: boolean }[] = c
    ? [
        { key: 'submit', show: c.status === 'open' },
        { key: 'approve', show: c.status === 'submitted' },
        { key: 'reject', show: c.status === 'submitted' },
        { key: 'cancel', show: c.status === 'open' || c.status === 'submitted' },
      ]
    : []

  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl">
        {!c ? (
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-40" />
          </div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Count · {branchName(c.branch_id)}</SheetTitle>
              <SheetDescription>
                Started {formatDateTime(c.created_at)}
                {c.note ? ` · ${c.note}` : ''}
              </SheetDescription>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={c.status} label={STATUS_LABEL[c.status]} tone={STATUS_TONE[c.status]} />
                <span className="text-muted-foreground">
                  {c.counted_lines} of {c.line_count} counted · {c.variance_lines} with variance
                </span>
                {detail.isValidating && <Spinner className="size-3.5 text-muted-foreground" />}
              </div>
              {c.reason_code && <p className="text-muted-foreground">Reason: {c.reason_code}</p>}
              {detail.error && <ErrorAlert message={errorMessage(detail.error)} />}
              {error && <ErrorAlert message={error} />}
              {recheck.length > 0 && (
                <Alert>
                  <AlertCircleIcon />
                  <AlertDescription>
                    Counted by someone else meanwhile — re-check: {recheck.map((l) => itemLabel(items.byId.get(l.inventory_item_id))).join(', ')}.
                  </AlertDescription>
                </Alert>
              )}
              {lines.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground">
                  <ClipboardListIcon className="size-6" aria-hidden />
                  {detail.isLoading ? t('common.loading') : 'No lines in this count.'}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-end">System</TableHead>
                      <TableHead className="text-end">Counted</TableHead>
                      <TableHead className="text-end">Variance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((l) => {
                      const item = items.byId.get(l.inventory_item_id)
                      const draft = drafts[l.inventory_item_id]
                      const bad = draft !== undefined && draft.trim() !== '' && !isQuantity(draft, true)
                      const stale = recheck.includes(l)
                      return (
                        <TableRow key={l.inventory_item_id} className={cn(stale && 'bg-warning/10')}>
                          <TableCell>
                            <span className="font-medium">{itemLabel(item)}</span>
                            {item?.sku && <span className="block text-xs text-muted-foreground">{item.sku}</span>}
                          </TableCell>
                          <TableCell className="text-end tabular-nums text-muted-foreground">{formatQty(l.expected_quantity, item?.base_unit)}</TableCell>
                          <TableCell className="text-end">
                            {editable ? (
                              <Input
                                inputMode="decimal"
                                aria-label={`Counted ${itemLabel(item)}`}
                                aria-invalid={bad || undefined}
                                className="ms-auto h-8 w-28 text-end tabular-nums"
                                placeholder={l.counted_quantity ?? (item?.base_unit ?? '')}
                                value={draft ?? l.counted_quantity ?? ''}
                                onChange={(e) => setDrafts((prev) => ({ ...prev, [l.inventory_item_id]: e.target.value }))}
                              />
                            ) : (
                              <span className="tabular-nums">{formatQty(l.counted_quantity, item?.base_unit)}</span>
                            )}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-end tabular-nums',
                              isVariance(l.variance_quantity) && (Number(l.variance_quantity) < 0 ? 'font-medium text-destructive' : 'font-medium text-success'),
                            )}
                          >
                            {l.variance_quantity != null && Number(l.variance_quantity) > 0 ? '+' : ''}
                            {formatQty(l.variance_quantity)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
              <Separator />
              <dl className="grid grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ['Submitted', c.submitted_at],
                    ['Approved', c.approved_at],
                    ['Closed', c.closed_at],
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
            {canEdit && (editable || actions.some((a) => a.show)) && (
              <SheetFooter className="flex-row flex-wrap">
                {editable && (
                  <Button size="sm" onClick={save} disabled={saving || !edited.length}>
                    {saving && <Spinner data-icon="inline-start" />}
                    Save {edited.length ? `${edited.length} line${edited.length === 1 ? '' : 's'}` : 'counts'}
                  </Button>
                )}
                {actions
                  .filter((a) => a.show)
                  .map((a) => (
                    <Button
                      key={a.key}
                      size="sm"
                      variant={DECISION[a.key].destructive ? 'destructive' : a.key === 'approve' ? 'default' : 'outline'}
                      onClick={() => setDecision(a.key)}
                      disabled={saving}
                    >
                      {DECISION[a.key].action}
                    </Button>
                  ))}
              </SheetFooter>
            )}
          </>
        )}
      </SheetContent>
      <DecisionDialog
        count={c ?? null}
        decision={decision}
        unsaved={edited.length}
        onClose={() => setDecision(null)}
        onDone={async () => {
          setDecision(null)
          await detail.mutate()
        }}
        run={run}
      />
    </Sheet>
  )
}

function DecisionDialog({
  count,
  decision,
  unsaved,
  onClose,
  onDone,
  run,
}: {
  count: StockCount | null
  decision: CountDecision | null
  unsaved: number
  onClose: () => void
  onDone: () => void
  run: ReturnType<typeof useStockWrite>['run']
}) {
  const { t } = useT()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setReason('')
    setError(null)
  }, [decision])

  if (!count || !decision) return null
  const copy = DECISION[decision]
  const uncounted = count.line_count - count.counted_lines

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (copy.reason && !reason.trim()) return setError('Enter a reason.')
    setBusy(true)
    setError(null)
    try {
      // The version of the count on screen: if it moved on, the server refuses and the sheet reloads.
      const next = await run(() => decideCount(count, decision, copy.reason ? reason.trim() : undefined))
      toast[next.duplicate ? 'info' : 'success'](next.duplicate ? 'Already applied.' : `Count ${STATUS_LABEL[next.status].toLowerCase()}`)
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
          <DialogDescription>{copy.body}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {decision === 'submit' && unsaved > 0 && (
            <Alert>
              <AlertCircleIcon />
              <AlertDescription>{unsaved} typed quantities are not saved yet and will not be submitted.</AlertDescription>
            </Alert>
          )}
          {decision === 'submit' && uncounted > 0 && <p className="text-sm text-muted-foreground">{uncounted} lines are not counted and will post no variance.</p>}
          {decision === 'approve' && <p className="text-sm font-medium">{count.variance_lines} line(s) with a variance will be corrected.</p>}
          {copy.reason && (
            <Field data-invalid={(!!error && !reason.trim()) || undefined}>
              <FieldLabel htmlFor="cnt-reason">Reason</FieldLabel>
              <Input id="cnt-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. recount_needed" />
            </Field>
          )}
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant={copy.destructive ? 'destructive' : 'default'} disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              {copy.action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
