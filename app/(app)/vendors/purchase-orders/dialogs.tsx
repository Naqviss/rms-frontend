'use client'

/**
 * Purchase order dialogs: create, decide (submit / approve / cancel / close), receive goods and
 * return goods. Each dialog generates its idempotency key (client id or operation_id) once when it
 * opens, so resubmitting after a lost response replays instead of recording twice. On failure the
 * dialog stays open with what the user typed; `useStockWrite().run` has already toasted the reason.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertCircleIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { OptionSelect, type Option } from '@/components/common/option-select'
import { useVendors } from '@/hooks/use-data'
import { useInventoryItems, useStockWrite, useVendorDetail } from '@/hooks/use-stock-ops'
import { useT } from '@/lib/i18n/use-t'
import { branchName } from '@/lib/directory'
import { formatMoney, formatQty } from '@/lib/utils/format'
import { errorMessage, operationId } from '@/services/api/client'
import {
  createPurchaseOrder,
  decidePurchaseOrder,
  receiveGoods,
  returnGoods,
  type PurchaseDecision,
  type PurchaseOrder,
} from '@/services/api/modules/purchasing'
import { isQuantity, itemLabel } from '@/services/api/modules/stock-control'
import type { CreatePurchaseOrderDto, ReceiveLineInputDto } from '@/services/api/generated/schemas'

export function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

/** Major-unit money input → integer minor units; `undefined` when blank, `null` when invalid. */
function moneyToMinor(value: string): number | undefined | null {
  const v = value.trim()
  if (!v) return undefined
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null
  return Math.round(Number(v) * 100)
}

const snake = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

const OTHER = '__other__'

/** Reason select with an "Other" free-text fallback; yields a snake_case reason code. */
function ReasonField({
  id,
  options,
  value,
  onChange,
  invalid,
}: {
  id: string
  options: Option[]
  value: { pick: string; other: string }
  onChange: (v: { pick: string; other: string }) => void
  invalid?: boolean
}) {
  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={id}>Reason</FieldLabel>
      <OptionSelect
        id={id}
        value={value.pick}
        onValueChange={(pick) => onChange({ ...value, pick })}
        placeholder="Choose a reason"
        options={[...options, { value: OTHER, label: 'Other…' }]}
      />
      {value.pick === OTHER && (
        <Input aria-label="Other reason" placeholder="e.g. vendor_out_of_stock" value={value.other} onChange={(e) => onChange({ ...value, other: e.target.value })} />
      )}
    </Field>
  )
}

const reasonCode = (v: { pick: string; other: string }) => (v.pick === OTHER ? snake(v.other) : v.pick)

/* --------------------------------------------------------------- create */

interface LineDraft {
  key: string
  itemId: string
  quantity: string
  unit: string
  price: string
}

const DEFAULT_UNIT = '__default__'
const blankLine = (): LineDraft => ({ key: operationId(), itemId: '', quantity: '', unit: DEFAULT_UNIT, price: '' })

export function CreatePurchaseOrderDialog({
  open,
  onClose,
  branchIds,
  defaultBranchId,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  branchIds: string[]
  defaultBranchId: string | undefined
  onCreated: (po: PurchaseOrder) => void
}) {
  const { t } = useT()
  const { run } = useStockWrite()
  const { data: vendors } = useVendors()
  const items = useInventoryItems()
  const [orderId, setOrderId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [reference, setReference] = useState('')
  const [expectedOn, setExpectedOn] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([blankLine()])
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setOrderId(operationId())
    setBranchId(defaultBranchId ?? branchIds[0] ?? '')
    setVendorId('')
    setReference('')
    setExpectedOn('')
    setNote('')
    setLines([blankLine()])
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const vendor = useVendorDetail(vendorId)
  const supplied = useMemo(() => new Map((vendor.data?.items ?? []).map((v) => [v.inventory_item_id, v])), [vendor.data])

  const vendorOptions: Option[] = (vendors ?? []).filter((v) => v.status === 'active').map((v) => ({ value: v.id, label: v.name }))
  const itemOptions: Option[] = useMemo(() => {
    const opts = items.active.map((i) => ({ value: i.id, label: `${itemLabel(i)}${supplied.has(i.id) ? ' · supplied' : ''}` }))
    // Items this vendor supplies first.
    return opts.sort((a, b) => Number(supplied.has(b.value)) - Number(supplied.has(a.value)))
  }, [items.active, supplied])

  const setLine = (key: string, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const close = () => {
    if (!busy) onClose()
  }

  const submit = async (mode: 'draft' | 'submit') => {
    if (busy) return
    if (!branchId) return setError('Choose the branch the goods are for.')
    if (!vendorId) return setError('Choose a vendor.')
    const filled = lines.filter((l) => l.itemId || l.quantity.trim() || l.price.trim())
    if (!filled.length) return setError('Add at least one line.')
    const body: CreatePurchaseOrderDto = { id: orderId, vendor_id: vendorId, submit: mode === 'submit', lines: [] }
    for (const [n, l] of filled.entries()) {
      if (!l.itemId) return setError(`Line ${n + 1}: choose an item.`)
      if (!isQuantity(l.quantity)) return setError(`Line ${n + 1}: enter a quantity greater than zero.`)
      const price = moneyToMinor(l.price)
      if (price === null) return setError(`Line ${n + 1}: enter the unit price as a number, or leave it blank for the vendor price.`)
      body.lines.push({
        inventory_item_id: l.itemId,
        quantity: l.quantity.trim(),
        ...(l.unit !== DEFAULT_UNIT ? { unit: l.unit } : {}),
        ...(price !== undefined ? { unit_price_minor: price } : {}),
      })
    }
    if (new Set(body.lines.map((l) => l.inventory_item_id)).size !== body.lines.length) return setError('Each item can appear on one line only.')
    if (reference.trim()) body.reference = reference.trim()
    if (expectedOn) body.expected_on = expectedOn
    if (note.trim()) body.note = note.trim()

    setBusy(mode)
    setError(null)
    try {
      const po = await run(() => createPurchaseOrder(branchId, body))
      if (po.duplicate) toast.info('Already recorded — showing the existing purchase order')
      else toast.success(po.status === 'submitted' ? 'Purchase order submitted for approval' : 'Purchase order saved as draft')
      setBusy(null)
      onClose()
      onCreated(po)
    } catch (err) {
      setBusy(null)
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New purchase order</DialogTitle>
          <DialogDescription>Prices left blank use the vendor’s price for that item. The server prices and totals the order.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit('submit')
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            {branchIds.length > 1 && (
              <Field>
                <FieldLabel htmlFor="po-branch">{t('common.branch')}</FieldLabel>
                <OptionSelect id="po-branch" value={branchId} onValueChange={setBranchId} options={branchIds.map((id) => ({ value: id, label: branchName(id) }))} />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="po-vendor">{t('common.vendor')}</FieldLabel>
              <OptionSelect id="po-vendor" value={vendorId} onValueChange={setVendorId} placeholder="Choose a vendor" options={vendorOptions} />
            </Field>
            <Field>
              <FieldLabel htmlFor="po-ref">{t('common.reference')} (optional)</FieldLabel>
              <Input id="po-ref" placeholder="Vendor quotation number" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="po-expected">Expected on (optional)</FieldLabel>
              <Input id="po-expected" type="date" value={expectedOn} onChange={(e) => setExpectedOn(e.target.value)} />
            </Field>
          </FieldGroup>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">Lines</p>
            {lines.map((l, n) => {
              const item = items.byId.get(l.itemId)
              const vi = supplied.get(l.itemId)
              const unitOptions: Option[] = [
                { value: DEFAULT_UNIT, label: 'Default unit' },
                ...[...new Set([item?.base_unit, item?.purchase_unit, vi?.purchase_unit].filter((u): u is string => !!u))].map((u) => ({ value: u, label: u })),
              ]
              return (
                <div key={l.key} className="grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
                  <Field className="col-span-2 sm:col-span-1">
                    <FieldLabel htmlFor={`po-item-${l.key}`} className="sr-only sm:not-sr-only">
                      Item {n + 1}
                    </FieldLabel>
                    <OptionSelect id={`po-item-${l.key}`} value={l.itemId} onValueChange={(itemId) => setLine(l.key, { itemId, unit: DEFAULT_UNIT })} placeholder="Item" options={itemOptions} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`po-qty-${l.key}`}>{t('common.quantity')}</FieldLabel>
                    <Input id={`po-qty-${l.key}`} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`po-unit-${l.key}`}>Unit</FieldLabel>
                    <OptionSelect id={`po-unit-${l.key}`} value={l.unit} onValueChange={(unit) => setLine(l.key, { unit })} options={unitOptions} disabled={!l.itemId} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`po-price-${l.key}`}>Unit price</FieldLabel>
                    <Input
                      id={`po-price-${l.key}`}
                      inputMode="decimal"
                      placeholder={vi?.default_price_minor != null ? String(vi.default_price_minor / 100) : 'Vendor price'}
                      value={l.price}
                      onChange={(e) => setLine(l.key, { price: e.target.value })}
                    />
                  </Field>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove line ${n + 1}`}
                      disabled={lines.length === 1}
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                  {vi && (
                    <FieldDescription className="col-span-full">
                      Vendor price {vi.default_price_minor != null ? formatMoney(vi.default_price_minor, vi.currency ?? undefined) : 'not set'}
                      {vi.purchase_unit ? ` per ${vi.purchase_unit}` : ''}
                      {vi.lead_time_days != null ? ` · lead time ${vi.lead_time_days} days` : ''}
                    </FieldDescription>
                  )}
                </div>
              )
            })}
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setLines((ls) => [...ls, blankLine()])}>
              <PlusIcon data-icon="inline-start" />
              Add line
            </Button>
          </div>

          <Field>
            <FieldLabel htmlFor="po-note">{t('common.notes')} (optional)</FieldLabel>
            <Textarea id="po-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>

          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={!!busy}>
              {t('common.cancel')}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void submit('draft')} disabled={!!busy}>
              {busy === 'draft' && <Spinner data-icon="inline-start" />}
              Save as draft
            </Button>
            <Button type="submit" disabled={!!busy}>
              {busy === 'submit' && <Spinner data-icon="inline-start" />}
              Submit for approval
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------- decide */

const DECISION: Record<PurchaseDecision, { title: string; body: string; action: string; destructive?: boolean; reasons?: Option[] }> = {
  submit: { title: 'Submit for approval', body: 'The order goes to an approver and can no longer be edited as a draft.', action: 'Submit' },
  approve: { title: 'Approve purchase order', body: 'Approved orders can be received against.', action: 'Approve' },
  cancel: {
    title: 'Cancel purchase order',
    body: 'Only orders that received nothing can be cancelled.',
    action: 'Cancel order',
    destructive: true,
    reasons: [
      { value: 'no_longer_needed', label: 'No longer needed' },
      { value: 'vendor_out_of_stock', label: 'Vendor out of stock' },
      { value: 'price_changed', label: 'Price changed' },
      { value: 'ordered_in_error', label: 'Ordered in error' },
    ],
  },
  close: {
    title: 'Close purchase order',
    body: 'The remaining open quantities will not arrive. Received goods stay in stock.',
    action: 'Close order',
    destructive: true,
    reasons: [
      { value: 'remainder_not_coming', label: 'Remainder will not arrive' },
      { value: 'vendor_out_of_stock', label: 'Vendor out of stock' },
      { value: 'no_longer_needed', label: 'No longer needed' },
    ],
  },
}

export function DecisionDialog({ po, decision, onClose }: { po: PurchaseOrder | undefined; decision: PurchaseDecision | null; onClose: () => void }) {
  const { t } = useT()
  const { run } = useStockWrite()
  const [reason, setReason] = useState({ pick: '', other: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setReason({ pick: '', other: '' })
    setError(null)
  }, [decision, po?.id])

  if (!decision || !po) return null
  const copy = DECISION[decision]

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const code = copy.reasons ? reasonCode(reason) : undefined
    if (copy.reasons && !code) return setError('Choose or enter a reason.')
    setBusy(true)
    setError(null)
    try {
      const next = await run(() => decidePurchaseOrder(po, decision, code))
      if (next.duplicate) toast.info('Already recorded — showing the existing record')
      else toast.success(t('common.updated'))
      setBusy(false)
      onClose()
    } catch (err) {
      setBusy(false)
      setError(errorMessage(err))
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
          {copy.reasons && <ReasonField id="po-decision-reason" options={copy.reasons} value={reason} onChange={setReason} invalid={!!error && !reasonCode(reason)} />}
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

/* ------------------------------------------------------------- receive */

export function ReceiveDialog({ po, open, onClose }: { po: PurchaseOrder | undefined; open: boolean; onClose: () => void }) {
  const { t } = useT()
  const { run } = useStockWrite()
  const items = useInventoryItems()
  const [opId, setOpId] = useState('')
  const [everything, setEverything] = useState(false)
  const [qty, setQty] = useState<Record<string, string>>({})
  const [delivery, setDelivery] = useState('')
  const [invoice, setInvoice] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setOpId(operationId())
    setEverything(false)
    setQty({})
    setDelivery('')
    setInvoice('')
    setNote('')
    setError(null)
  }, [open])

  if (!open || !po) return null
  const openLines = po.lines.filter((l) => Number(l.open_base_quantity) > 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    let lines: ReceiveLineInputDto[] | undefined
    if (!everything) {
      lines = []
      for (const l of openLines) {
        const v = (qty[l.inventory_item_id] ?? '').trim()
        if (!v) continue
        const base = items.byId.get(l.inventory_item_id)?.base_unit
        if (!isQuantity(v, true)) return setError(`${itemLabel(items.byId.get(l.inventory_item_id))}: enter a quantity of zero or more.`)
        if (Number(v) > 0) lines.push({ inventory_item_id: l.inventory_item_id, quantity: v, ...(base ? { unit: base } : {}) })
      }
      if (!lines.length) return setError('Enter a received quantity for at least one line, or receive everything still open.')
    }
    const deliveryMinor = moneyToMinor(delivery)
    if (deliveryMinor === null) return setError('Enter the delivery cost as a number, or leave it blank.')

    setBusy(true)
    setError(null)
    try {
      const res = await run(() =>
        receiveGoods(po, {
          operation_id: opId,
          ...(lines ? { lines } : {}),
          ...(deliveryMinor ? { delivery_cost_minor: deliveryMinor } : {}),
          ...(invoice.trim() ? { invoice_reference: invoice.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
      if (res.duplicate) toast.info('Already recorded — showing the existing receipt')
      else if (res.purchase_order.status === 'partially_received') toast.success('Goods received. The order stays partially received until the rest arrives or it is closed.')
      else toast.success('Goods received. The order is fully received.')
      setBusy(false)
      onClose()
    } catch (err) {
      setBusy(false)
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Receive goods</DialogTitle>
          <DialogDescription>Stock enters at the landed cost; delivery cost is spread over the received lines by value.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field orientation="horizontal">
            <Switch id="po-rcv-all" checked={everything} onCheckedChange={setEverything} />
            <FieldLabel htmlFor="po-rcv-all">Receive everything still open</FieldLabel>
          </Field>
          {!everything && (
            <div className="flex flex-col gap-2">
              {openLines.map((l) => {
                const item = items.byId.get(l.inventory_item_id)
                return (
                  <Field key={l.inventory_item_id} orientation="horizontal" className="justify-between">
                    <FieldLabel htmlFor={`po-rcv-${l.inventory_item_id}`} className="min-w-0 flex-1 flex-col items-start gap-0">
                      <span className="truncate">{itemLabel(item)}</span>
                      <span className="text-xs font-normal text-muted-foreground">Open {formatQty(l.open_base_quantity, item?.base_unit)}</span>
                    </FieldLabel>
                    <Input
                      id={`po-rcv-${l.inventory_item_id}`}
                      className="w-28"
                      inputMode="decimal"
                      placeholder="0"
                      value={qty[l.inventory_item_id] ?? ''}
                      onChange={(e) => setQty((q) => ({ ...q, [l.inventory_item_id]: e.target.value }))}
                    />
                  </Field>
                )
              })}
              <FieldDescription>Quantities are in each item’s base unit. Lines left blank receive nothing.</FieldDescription>
            </div>
          )}
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="po-rcv-delivery">Delivery cost (optional)</FieldLabel>
              <Input id="po-rcv-delivery" inputMode="decimal" placeholder={`0 ${po.currency}`} value={delivery} onChange={(e) => setDelivery(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="po-rcv-invoice">Invoice / delivery note (optional)</FieldLabel>
              <Input id="po-rcv-invoice" value={invoice} onChange={(e) => setInvoice(e.target.value)} />
            </Field>
          </FieldGroup>
          <Field>
            <FieldLabel htmlFor="po-rcv-note">{t('common.notes')} (optional)</FieldLabel>
            <Textarea id="po-rcv-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Record receipt
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------- return */

const RETURN_REASONS: Option[] = [
  { value: 'damaged_on_arrival', label: 'Damaged on arrival' },
  { value: 'expired', label: 'Expired' },
  { value: 'wrong_item', label: 'Wrong item' },
  { value: 'quality_issue', label: 'Quality issue' },
  { value: 'over_delivered', label: 'Over-delivered' },
]

export function ReturnDialog({ po, open, onClose }: { po: PurchaseOrder | undefined; open: boolean; onClose: () => void }) {
  const { t } = useT()
  const { run } = useStockWrite()
  const items = useInventoryItems()
  const [opId, setOpId] = useState('')
  const [qty, setQty] = useState<Record<string, string>>({})
  const [reason, setReason] = useState({ pick: '', other: '' })
  const [credit, setCredit] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setOpId(operationId())
    setQty({})
    setReason({ pick: '', other: '' })
    setCredit('')
    setNote('')
    setError(null)
  }, [open])

  if (!open || !po) return null
  const received = po.lines.filter((l) => Number(l.received_base_quantity) > 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const code = reasonCode(reason)
    if (!code) return setError('Choose or enter a reason.')
    const lines: ReceiveLineInputDto[] = []
    for (const l of received) {
      const v = (qty[l.inventory_item_id] ?? '').trim()
      if (!v) continue
      const item = items.byId.get(l.inventory_item_id)
      if (!isQuantity(v, true)) return setError(`${itemLabel(item)}: enter a quantity of zero or more.`)
      if (Number(v) > Number(l.received_base_quantity)) return setError(`${itemLabel(item)}: you cannot return more than was received.`)
      if (Number(v) > 0) lines.push({ inventory_item_id: l.inventory_item_id, quantity: v, ...(item?.base_unit ? { unit: item.base_unit } : {}) })
    }
    if (!lines.length) return setError('Enter a quantity to return for at least one line.')

    setBusy(true)
    setError(null)
    try {
      const res = await run(() =>
        returnGoods(po, {
          operation_id: opId,
          reason_code: code,
          lines,
          ...(credit.trim() ? { credit_reference: credit.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
      if (res.duplicate) toast.info('Already recorded — showing the existing return')
      else toast.success(`Return recorded. Expected credit ${formatMoney(res.credit_value_minor, res.currency)}.`)
      setBusy(false)
      onClose()
    } catch (err) {
      setBusy(false)
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Return goods to vendor</DialogTitle>
          <DialogDescription>Returned stock leaves the branch; the expected credit is valued at the order price.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            {received.map((l) => {
              const item = items.byId.get(l.inventory_item_id)
              return (
                <Field key={l.inventory_item_id} orientation="horizontal" className="justify-between">
                  <FieldLabel htmlFor={`po-ret-${l.inventory_item_id}`} className="min-w-0 flex-1 flex-col items-start gap-0">
                    <span className="truncate">{itemLabel(item)}</span>
                    <span className="text-xs font-normal text-muted-foreground">Received {formatQty(l.received_base_quantity, item?.base_unit)}</span>
                  </FieldLabel>
                  <Input
                    id={`po-ret-${l.inventory_item_id}`}
                    className="w-28"
                    inputMode="decimal"
                    placeholder="0"
                    value={qty[l.inventory_item_id] ?? ''}
                    onChange={(e) => setQty((q) => ({ ...q, [l.inventory_item_id]: e.target.value }))}
                  />
                </Field>
              )
            })}
            <FieldDescription>Quantities are in each item’s base unit. Earlier returns are checked by the server.</FieldDescription>
          </div>
          <ReasonField id="po-ret-reason" options={RETURN_REASONS} value={reason} onChange={setReason} />
          <Field>
            <FieldLabel htmlFor="po-ret-credit">Credit note / return authorization (optional)</FieldLabel>
            <Input id="po-ret-credit" value={credit} onChange={(e) => setCredit(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="po-ret-note">{t('common.notes')} (optional)</FieldLabel>
            <Textarea id="po-ret-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <ErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Record return
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
