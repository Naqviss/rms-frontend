'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { useAccess } from '@/hooks/use-access'
import { useScope } from '@/hooks/use-scope'
import { useInventoryItems, useStockWrite, useWasteReasons, useWasteReport } from '@/hooks/use-stock-ops'
import { branchName } from '@/lib/directory'
import { useT } from '@/lib/i18n/use-t'
import { formatMoney, formatNumber, formatQty } from '@/lib/utils/format'
import { errorMessage, operationId } from '@/services/api/client'
import {
  createWasteReason,
  isQuantity,
  itemLabel,
  periodBounds,
  reasonLabel,
  recordWaste,
  UNITS,
  updateWasteReason,
  type Unit,
  type WasteReason,
} from '@/services/api/modules/stock-control'
import type { WasteReportRowResponseDto } from '@/services/api/generated/schemas'

const isoDay = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDay(d)
}
const BASE = '__base__'

type ReportRow = WasteReportRowResponseDto & { id: string }

export default function WastePage() {
  const { t } = useT()
  const { can } = useAccess()
  const { branchIds, primaryBranch } = useScope()
  const [picked, setPicked] = useState<string | null>(null)
  const branchId = picked && branchIds.includes(picked) ? picked : (primaryBranch ?? null)
  const [from, setFrom] = useState(() => daysAgo(6))
  const [to, setTo] = useState(() => isoDay(new Date()))
  const [recording, setRecording] = useState(false)

  const bounds = useMemo(() => (from && to && from <= to ? periodBounds(from, to) : null), [from, to])
  const report = useWasteReport(bounds ? branchId : null, bounds?.from ?? '', bounds?.to ?? '')
  const reasons = useWasteReasons()
  const items = useInventoryItems()
  const reasonName = useMemo(() => {
    const m = new Map((reasons.data ?? []).map((r) => [r.code, reasonLabel(r)]))
    return (code: string) => m.get(code) ?? code
  }, [reasons.data])

  const rows = useMemo<ReportRow[]>(() => (report.data?.rows ?? []).map((r) => ({ ...r, id: `${r.reason_code}:${r.inventory_item_id}:${r.currency ?? ''}` })), [report.data])

  const columns = useMemo<ColumnDef<ReportRow, unknown>[]>(
    () => [
      { id: 'item', accessorFn: (r) => itemLabel(items.byId.get(r.inventory_item_id)), header: 'Item', cell: ({ getValue }) => <span className="font-medium">{getValue() as string}</span> },
      { id: 'reason', accessorFn: (r) => reasonName(r.reason_code), header: 'Reason' },
      {
        accessorKey: 'quantity',
        header: t('common.quantity'),
        cell: ({ row }) => <span className="tabular-nums">{formatQty(row.original.quantity, items.byId.get(row.original.inventory_item_id)?.base_unit)}</span>,
      },
      { accessorKey: 'entries', header: 'Entries', cell: ({ row }) => <span className="tabular-nums">{formatNumber(row.original.entries)}</span> },
      {
        accessorKey: 'value_minor',
        header: 'Cost value',
        cell: ({ row }) => <span className="tabular-nums">{row.original.value_minor == null ? 'Uncosted' : formatMoney(row.original.value_minor, row.original.currency ?? undefined)}</span>,
      },
    ],
    [t, items.byId, reasonName],
  )

  return (
    <>
      <PageHeader
        title="Waste"
        description="Record spoiled, expired or damaged stock and see what it cost, per reason and item."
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
            {can('inventory', 'create') && (
              <Button onClick={() => setRecording(true)} disabled={!branchId}>
                <Trash2Icon data-icon="inline-start" />
                Record waste
              </Button>
            )}
          </>
        }
      />

      <Tabs defaultValue="report">
        <TabsList>
          <TabsTrigger value="report">Report</TabsTrigger>
          <TabsTrigger value="reasons">Reasons</TabsTrigger>
        </TabsList>

        <TabsContent value="report" className="flex flex-col gap-4">
          {report.error && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Could not load the waste report</AlertTitle>
              <AlertDescription>{errorMessage(report.error)}</AlertDescription>
            </Alert>
          )}
          {!!report.data?.by_reason.length && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {report.data.by_reason.map((r) => (
                <Card key={`${r.reason_code}:${r.currency ?? ''}`} size="sm">
                  <CardHeader>
                    <CardDescription>{reasonName(r.reason_code)}</CardDescription>
                    <CardTitle className="text-lg tabular-nums">{r.value_minor == null ? 'Uncosted' : formatMoney(r.value_minor, r.currency ?? undefined)}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">{formatNumber(r.entries)} entries</CardContent>
                </Card>
              ))}
            </div>
          )}
          <DataTable
            columns={columns}
            data={rows}
            isLoading={report.isLoading || items.isLoading}
            cardTitle="item"
            exportName="waste-report"
            emptyTitle="No waste recorded"
            emptyDescription="Nothing was recorded as waste in this branch for the selected days."
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <Input type="date" className="h-9 w-40" aria-label="From" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
                <span className="text-sm text-muted-foreground">to</span>
                <Input type="date" className="h-9 w-40" aria-label="To" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
              </div>
            }
          />
        </TabsContent>

        <TabsContent value="reasons">
          <ReasonsPanel reasons={reasons.data} isLoading={reasons.isLoading} error={reasons.error} canEdit={can('inventory', 'edit')} />
        </TabsContent>
      </Tabs>

      {branchId && (
        <RecordWasteDialog
          open={recording}
          onOpenChange={setRecording}
          branchId={branchId}
          items={items.active}
          reasons={(reasons.data ?? []).filter((r) => r.is_active)}
        />
      )}
    </>
  )
}

function RecordWasteDialog({
  open,
  onOpenChange,
  branchId,
  items,
  reasons,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  items: ReturnType<typeof useInventoryItems>['active']
  reasons: WasteReason[]
}) {
  const { run } = useStockWrite()
  const [itemId, setItemId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState(BASE)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [opId, setOpId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A fresh operation id per opened form: resubmitting the same form after a lost response replays it.
  useEffect(() => {
    if (!open) return
    setItemId('')
    setQuantity('')
    setUnit(BASE)
    setReason('')
    setNote('')
    setError(null)
    setOpId(operationId())
  }, [open])

  const item = items.find((i) => i.id === itemId)
  const valid = !!itemId && isQuantity(quantity) && !!reason

  const submit = async () => {
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      const m = await run(() =>
        recordWaste(branchId, {
          inventory_item_id: itemId,
          quantity: quantity.trim(),
          reason_code: reason,
          operationId: opId,
          ...(unit !== BASE ? { unit: unit as Unit } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
      toast.success(`Waste recorded. ${itemLabel(item)} balance is now ${formatQty(m.balance_after, item?.base_unit)}.`)
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record waste</DialogTitle>
          <DialogDescription>Stock leaves {branchName(branchId)} at its current cost. This is audited and cannot be edited afterwards.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="waste-item">Item</FieldLabel>
            <OptionSelect id="waste-item" value={itemId} onValueChange={setItemId} placeholder="Choose an item" options={items.map((i) => ({ value: i.id, label: itemLabel(i) }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="waste-qty">Quantity</FieldLabel>
              <Input id="waste-qty" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={!!quantity && !isQuantity(quantity)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="waste-unit">Unit</FieldLabel>
              <OptionSelect
                id="waste-unit"
                value={unit}
                onValueChange={setUnit}
                options={[{ value: BASE, label: item ? `${item.base_unit} (base)` : 'Base unit' }, ...UNITS.filter((u) => u !== item?.base_unit).map((u) => ({ value: u, label: u }))]}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="waste-reason">Reason</FieldLabel>
            <OptionSelect id="waste-reason" value={reason} onValueChange={setReason} placeholder="Choose a reason" options={reasons.map((r) => ({ value: r.code, label: reasonLabel(r) }))} />
          </Field>
          <Field>
            <FieldLabel htmlFor="waste-note">Note</FieldLabel>
            <Textarea id="waste-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Record waste
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const SNAKE = /^[a-z][a-z0-9_]{1,48}$/

function ReasonsPanel({ reasons, isLoading, error, canEdit }: { reasons?: WasteReason[]; isLoading: boolean; error?: unknown; canEdit: boolean }) {
  const { run } = useStockWrite()
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<WasteReason | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const toggle = async (r: WasteReason, isActive: boolean) => {
    setBusy(r.code)
    try {
      await run(() => updateWasteReason(r, { isActive }))
    } catch {
      // reported by run()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">Waste reasons</CardTitle>
          <CardDescription>System reasons are available to every restaurant and cannot change. Inactive reasons cannot be used for new waste.</CardDescription>
        </div>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            Add reason
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{errorMessage(error)}</p>
        ) : isLoading ? (
          <Spinner />
        ) : (
          <ul className="divide-y">
            {(reasons ?? []).map((r) => (
              <li key={r.code} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{reasonLabel(r)}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{r.code}</p>
                </div>
                {r.system ? (
                  <Badge variant="secondary">System</Badge>
                ) : (
                  <>
                    {canEdit && (
                      <Button size="sm" variant="ghost" onClick={() => setRenaming(r)}>
                        Rename
                      </Button>
                    )}
                    <Switch
                      checked={r.is_active}
                      disabled={!canEdit || busy === r.code}
                      onCheckedChange={(v) => toggle(r, v)}
                      aria-label={`${reasonLabel(r)} active`}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <ReasonDialog open={adding} onOpenChange={setAdding} />
      <ReasonDialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)} reason={renaming ?? undefined} />
    </Card>
  )
}

function ReasonDialog({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (open: boolean) => void; reason?: WasteReason }) {
  const { run } = useStockWrite()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setCode(reason?.code ?? '')
    setName(reason ? reasonLabel(reason) : '')
  }, [open, reason])

  const valid = name.trim().length > 0 && (!!reason || SNAKE.test(code))

  const submit = async () => {
    setBusy(true)
    try {
      await run(() => (reason ? updateWasteReason(reason, { name: name.trim() }) : createWasteReason(code, name.trim())))
      toast.success(reason ? 'Reason renamed' : 'Reason added')
      onOpenChange(false)
    } catch {
      // reported by run()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{reason ? 'Rename reason' : 'Add waste reason'}</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          {!reason && (
            <Field>
              <FieldLabel htmlFor="reason-code">Code</FieldLabel>
              <Input id="reason-code" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} placeholder="e.g. staff_meal" aria-invalid={!!code && !SNAKE.test(code)} />
              <FieldDescription>Lowercase letters, digits and underscores. It cannot change later.</FieldDescription>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="reason-name">Name</FieldLabel>
            <Input id="reason-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
