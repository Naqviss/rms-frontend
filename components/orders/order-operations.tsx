'use client'

/**
 * Phase 3E bill operations on one order: split lines into a new order, merge other unpaid orders
 * into this one, void a line, and settle with several tenders at once (split tender).
 *
 * Everything shown — totals, due, change — is the server's. Each dialog generates its
 * idempotency key when it opens; after a lost response the inputs lock and "Retry" resends the
 * identical body, so it is replayed rather than applied twice. A definite refusal unlocks the
 * form with a fresh key.
 */
import { useEffect, useMemo, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { BanIcon, CombineIcon, PlusIcon, SplitIcon, WalletCardsIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { OptionSelect } from '@/components/common/option-select'
import { useAppStore } from '@/stores/app-store'
import { useSession } from '@/services/api/session'
import { errorMessage, NetworkError, operationId } from '@/services/api/client'
import { offered, text } from '@/services/api/mappers'
import { fetchOrder, mergeCandidates, mergeOrders, orderToUi, settleOrder, splitOrder, voidOrderLine } from '@/services/api/modules/orders'
import { formatMoney } from '@/lib/utils/format'
import type { OrderResponseDto, SettleOrderDto, SettleTenderDto } from '@/services/api/generated/schemas'
import type { Order } from '@/types'

type Dto = OrderResponseDto
type Op = 'split' | 'merge' | 'void' | 'settle'

const UNPAID_OPEN: Dto['status'][] = ['draft', 'placed', 'accepted', 'preparing', 'ready', 'served']
const ORDER_ACTIONS = ['split', 'merge', 'void_line', 'settle', 'pay'] as const

const lineName = (l: Dto['lines'][number]) => [l.name || text(l.name_i18n), l.variant_name].filter(Boolean).join(' · ')

const VOID_REASONS = [
  { value: 'customer_changed_mind', label: 'Customer changed their mind' },
  { value: 'wrong_item', label: 'Wrong item entered' },
  { value: 'kitchen_error', label: 'Kitchen error' },
  { value: 'item_unavailable', label: 'Item unavailable' },
]

const METHODS: { value: SettleTenderDto['method']; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
]

/** Keeps a lost-response attempt replayable: same key, same body, inputs locked. */
function useAttempt(open: boolean) {
  const [key, setKey] = useState('')
  const [unknown, setUnknown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setKey(operationId())
    setUnknown(false)
    setError(null)
  }, [open])
  const send = async <R,>(fn: (key: string) => Promise<R>): Promise<R | undefined> => {
    setBusy(true)
    setError(null)
    try {
      const r = await fn(key)
      setUnknown(false)
      return r
    } catch (err) {
      if (err instanceof NetworkError) {
        setUnknown(true)
        setError('Connection lost: the outcome is unknown. Retry sends the same request again and will not apply it twice.')
      } else {
        setUnknown(false)
        setKey(operationId())
        setError(errorMessage(err))
      }
      return undefined
    } finally {
      setBusy(false)
    }
  }
  return { key, unknown, busy, error, send }
}

export function OrderOperations({ order, onChanged }: { order: Pick<Order, 'id' | 'branchId'>; onChanged: (o: Order) => void }) {
  const branchIds = useAppStore((s) => s.branchIds)
  const tenantId = useSession((s) => s.tenant?.id)
  const { mutate: mutateAll } = useSWRConfig()
  const key = tenantId ? `foh:order-ops:${tenantId}:${branchIds.join(',')}:${order.id}` : null
  const { data: dto, mutate } = useSWR<Dto>(key, () => fetchOrder(order.id, order.branchId), { revalidateOnFocus: false })
  const [op, setOp] = useState<Op | null>(null)

  const changed = async (next: Dto) => {
    await mutate(next, { revalidate: false })
    onChanged(orderToUi(next))
    void mutateAll((k) => typeof k === 'string' && (k.startsWith('resource:orders:') || k.startsWith('foh:payments:') || k.startsWith('foh:kitchen:')), undefined, {
      revalidate: true,
    })
  }

  if (!dto) return null
  const open = UNPAID_OPEN.includes(dto.status)
  const unpaid = open && dto.paid_minor === 0
  const can = (action: (typeof ORDER_ACTIONS)[number], byStatus: boolean) => offered(dto.allowed_actions, ORDER_ACTIONS, action, byStatus)
  const splittable = dto.lines.length > 1 || dto.lines.some((l) => l.quantity > 1)
  const actions = [
    { op: 'split' as const, label: 'Split bill', icon: SplitIcon, show: unpaid && splittable && can('split', true) },
    { op: 'merge' as const, label: 'Merge orders', icon: CombineIcon, show: unpaid && can('merge', true) },
    { op: 'void' as const, label: 'Void item', icon: BanIcon, show: unpaid && can('void_line', true) },
    { op: 'settle' as const, label: 'Split payment', icon: WalletCardsIcon, show: open && dto.due_minor > 0 && (can('settle', true) || can('pay', true)) },
  ].filter((a) => a.show)

  if (!actions.length) return null

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Bill</p>
      <div className="grid grid-cols-2 gap-2">
        {actions.map((a) => (
          <Button key={a.op} variant="outline" size="sm" onClick={() => setOp(a.op)}>
            <a.icon data-icon="inline-start" />
            {a.label}
          </Button>
        ))}
      </div>
      <SplitDialog open={op === 'split'} onOpenChange={(o) => !o && setOp(null)} order={dto} onDone={changed} />
      <MergeDialog open={op === 'merge'} onOpenChange={(o) => !o && setOp(null)} order={dto} onDone={changed} />
      <VoidDialog open={op === 'void'} onOpenChange={(o) => !o && setOp(null)} order={dto} onDone={changed} />
      <SettleDialog open={op === 'settle'} onOpenChange={(o) => !o && setOp(null)} order={dto} onDone={changed} />
    </div>
  )
}

interface OpDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: Dto
  onDone: (next: Dto) => Promise<void>
}

function Footer({ onCancel, onSubmit, busy, disabled, unknown, label }: { onCancel: () => void; onSubmit: () => void; busy: boolean; disabled: boolean; unknown: boolean; label: string }) {
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onCancel} disabled={busy}>
        Close
      </Button>
      <Button onClick={onSubmit} disabled={disabled || busy}>
        {busy && <Spinner data-icon="inline-start" />}
        {unknown ? 'Retry' : label}
      </Button>
    </DialogFooter>
  )
}

/* ---------------------------------------------------------------- split */

function SplitDialog({ open, onOpenChange, order, onDone }: OpDialogProps) {
  const attempt = useAttempt(open)
  const [qty, setQty] = useState<Record<string, number>>({})
  useEffect(() => {
    if (open) setQty({})
  }, [open])

  const lines = order.lines.filter((l) => l.quantity > 0 && l.kitchen_status !== 'cancelled')
  const moving = lines.filter((l) => (qty[l.id] ?? 0) > 0)
  const movesEverything = lines.every((l) => (qty[l.id] ?? 0) === l.quantity)

  const submit = async () => {
    const r = await attempt.send((k) => splitOrder(order, moving.map((l) => ({ line_id: l.id, quantity: qty[l.id] })), k))
    if (!r) return
    toast.success(`${r.created.duplicate ? 'Already split' : 'Split'}: new order ${r.created.number} for ${formatMoney(r.created.total_minor, r.created.currency)}`)
    await onDone(r.source)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Split bill</DialogTitle>
          <DialogDescription>Choose what moves to a new order. Both orders are re-priced by the server.</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {l.quantity} x {lineName(l)}
              </span>
              <Input
                type="number"
                min={0}
                max={l.quantity}
                step={1}
                className="h-8 w-20"
                aria-label={`Units of ${lineName(l)} to move`}
                disabled={attempt.unknown}
                value={qty[l.id] ?? 0}
                onChange={(e) => setQty((q) => ({ ...q, [l.id]: Math.max(0, Math.min(l.quantity, Math.floor(Number(e.target.value) || 0))) }))}
              />
            </li>
          ))}
        </ul>
        {movesEverything && <p className="text-sm text-destructive">Leave at least one item on this order.</p>}
        {attempt.error && <p className="text-sm text-destructive">{attempt.error}</p>}
        <Footer
          onCancel={() => onOpenChange(false)}
          onSubmit={submit}
          busy={attempt.busy}
          unknown={attempt.unknown}
          disabled={!moving.length || movesEverything}
          label="Split"
        />
      </DialogContent>
    </Dialog>
  )
}

/* ---------------------------------------------------------------- merge */

function MergeDialog({ open, onOpenChange, order, onDone }: OpDialogProps) {
  const attempt = useAttempt(open)
  const { data: candidates, isLoading, error } = useSWR(open ? `foh:merge-candidates:${order.id}` : null, () => mergeCandidates(order), { revalidateOnFocus: false })
  const [picked, setPicked] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (open) setPicked(new Set())
  }, [open])

  const sources = useMemo(() => (candidates ?? []).filter((c) => picked.has(c.id)), [candidates, picked])

  const submit = async () => {
    const r = await attempt.send(() => mergeOrders(order, sources))
    if (!r) return
    toast.success(`Merged ${sources.length} order(s). New total ${formatMoney(r.total_minor, r.currency)}`)
    await onDone(r)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge orders into {order.number}</DialogTitle>
          <DialogDescription>Unpaid orders of this branch. The ones you pick are cancelled as merged and their items move here.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <Spinner />
        ) : error ? (
          <p className="text-sm text-destructive">{errorMessage(error)}</p>
        ) : !candidates?.length ? (
          <p className="text-sm text-muted-foreground">No other unpaid orders in this branch.</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {candidates.map((c) => (
              <li key={c.id}>
                <label className="flex items-center gap-3 text-sm">
                  <Checkbox
                    checked={picked.has(c.id)}
                    disabled={attempt.unknown}
                    onCheckedChange={(v) =>
                      setPicked((s) => {
                        const n = new Set(s)
                        if (v) n.add(c.id)
                        else n.delete(c.id)
                        return n
                      })
                    }
                  />
                  <span className="flex-1">
                    {c.number} · {c.status_label}
                    {c.customer_name && <span className="text-muted-foreground"> · {c.customer_name}</span>}
                  </span>
                  <span className="tabular-nums">{formatMoney(c.total_minor, c.currency)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {attempt.error && <p className="text-sm text-destructive">{attempt.error}</p>}
        <Footer onCancel={() => onOpenChange(false)} onSubmit={submit} busy={attempt.busy} unknown={attempt.unknown} disabled={!sources.length} label="Merge" />
      </DialogContent>
    </Dialog>
  )
}

/* ----------------------------------------------------------------- void */

function VoidDialog({ open, onOpenChange, order, onDone }: OpDialogProps) {
  const attempt = useAttempt(open)
  const [lineId, setLineId] = useState('')
  const [qty, setQty] = useState(1)
  const [reason, setReason] = useState(VOID_REASONS[0].value)
  useEffect(() => {
    if (!open) return
    setLineId('')
    setQty(1)
    setReason(VOID_REASONS[0].value)
  }, [open])

  const lines = order.lines.filter((l) => l.quantity > 0 && l.kitchen_status !== 'cancelled')
  const line = lines.find((l) => l.id === lineId)

  const submit = async () => {
    if (!line) return
    const r = await attempt.send(() => voidOrderLine(order, line.id, reason, qty < line.quantity ? qty : undefined))
    if (!r) return
    toast.success(`Voided. New total ${formatMoney(r.total_minor, r.currency)}`)
    await onDone(r)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Void item</DialogTitle>
          <DialogDescription>Removes an item (or some of its units) from this unpaid order. It is audited with the reason.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="void-line">Item</FieldLabel>
            <OptionSelect
              id="void-line"
              value={lineId}
              disabled={attempt.unknown}
              onValueChange={(v) => {
                setLineId(v)
                setQty(lines.find((l) => l.id === v)?.quantity ?? 1)
              }}
              placeholder="Choose an item"
              options={lines.map((l) => ({ value: l.id, label: `${l.quantity} x ${lineName(l)}` }))}
            />
          </Field>
          {line && line.quantity > 1 && (
            <Field>
              <FieldLabel htmlFor="void-qty">Units to void</FieldLabel>
              <Input
                id="void-qty"
                type="number"
                min={1}
                max={line.quantity}
                disabled={attempt.unknown}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Math.min(line.quantity, Math.floor(Number(e.target.value) || 1))))}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="void-reason">Reason</FieldLabel>
            <OptionSelect id="void-reason" value={reason} disabled={attempt.unknown} onValueChange={setReason} options={VOID_REASONS} />
          </Field>
        </FieldGroup>
        {attempt.error && <p className="text-sm text-destructive">{attempt.error}</p>}
        <Footer onCancel={() => onOpenChange(false)} onSubmit={submit} busy={attempt.busy} unknown={attempt.unknown} disabled={!line} label="Void" />
      </DialogContent>
    </Dialog>
  )
}

/* --------------------------------------------------------------- settle */

interface TenderDraft {
  id: number
  method: SettleTenderDto['method']
  amount: string
  tendered: string
}

let tenderId = 0
const toMinorInput = (v: string) => (v.trim() === '' ? NaN : Math.round(Number(v) * 100))

function SettleDialog({ open, onOpenChange, order, onDone }: OpDialogProps) {
  const attempt = useAttempt(open)
  const [tenders, setTenders] = useState<TenderDraft[]>([])
  /** Body frozen at the first attempt of the current key, so a retry is byte-identical. */
  const [frozen, setFrozen] = useState<SettleOrderDto | null>(null)
  const [result, setResult] = useState<{ change: number; lines: string[] } | null>(null)

  useEffect(() => {
    if (!open) return
    setTenders([
      { id: ++tenderId, method: 'cash', amount: '', tendered: '' },
      { id: ++tenderId, method: 'card', amount: '', tendered: '' },
    ])
    setFrozen(null)
    setResult(null)
  }, [open])
  useEffect(() => {
    if (!attempt.unknown) setFrozen(null)
  }, [attempt.unknown, attempt.key])

  const amounts = tenders.map((t) => toMinorInput(t.amount))
  const entered = amounts.reduce((s, a) => s + (Number.isFinite(a) ? a : 0), 0)
  const valid =
    tenders.length > 0 &&
    amounts.every((a) => Number.isFinite(a) && a > 0) &&
    tenders.every((t) => t.method !== 'cash' || t.tendered.trim() === '' || toMinorInput(t.tendered) >= toMinorInput(t.amount))
  const set = (id: number, patch: Partial<TenderDraft>) => setTenders((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))

  const submit = async () => {
    const body: SettleOrderDto = frozen ?? {
      order_id: order.id,
      idempotency_key: attempt.key,
      tenders: tenders.map((t) => ({
        method: t.method,
        amount_minor: toMinorInput(t.amount),
        ...(t.method === 'cash' && t.tendered.trim() ? { tendered_minor: toMinorInput(t.tendered) } : {}),
      })),
    }
    setFrozen(body)
    const r = await attempt.send(() => settleOrder(order, body))
    if (!r) return
    setResult({
      change: r.settlement.change_minor,
      lines: r.settlement.payments.map((p) => `${p.method_label}: ${formatMoney(p.amount_minor, p.currency)}`),
    })
    toast.success(r.settlement.duplicate ? 'Already settled — showing the recorded payments' : 'Payment recorded')
    await onDone(r.order)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Split payment</DialogTitle>
          <DialogDescription>
            Due {formatMoney(order.due_minor, order.currency)}. All tenders are recorded together, or none are.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="flex flex-col gap-2 text-sm">
            <ul className="flex flex-col gap-1">
              {result.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="text-base font-semibold">Change due: {formatMoney(result.change, order.currency)}</p>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {tenders.map((t, idx) => (
                <li key={t.id} className="grid grid-cols-[7rem_1fr_1fr_auto] items-center gap-2">
                  <OptionSelect
                    aria-label={`Tender ${idx + 1} method`}
                    value={t.method}
                    disabled={attempt.unknown}
                    onValueChange={(v) => set(t.id, { method: v as TenderDraft['method'], tendered: '' })}
                    options={METHODS}
                  />
                  <Input aria-label={`Tender ${idx + 1} amount`} inputMode="decimal" placeholder="Amount" disabled={attempt.unknown} value={t.amount} onChange={(e) => set(t.id, { amount: e.target.value })} />
                  {t.method === 'cash' ? (
                    <Input aria-label={`Tender ${idx + 1} cash handed over`} inputMode="decimal" placeholder="Handed over" disabled={attempt.unknown} value={t.tendered} onChange={(e) => set(t.id, { tendered: e.target.value })} />
                  ) : (
                    <span />
                  )}
                  <Button size="icon" variant="ghost" aria-label={`Remove tender ${idx + 1}`} disabled={attempt.unknown || tenders.length === 1} onClick={() => setTenders((ts) => ts.filter((x) => x.id !== t.id))}>
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between text-sm">
              <Button size="sm" variant="ghost" disabled={attempt.unknown} onClick={() => setTenders((ts) => [...ts, { id: ++tenderId, method: 'card', amount: '', tendered: '' }])}>
                <PlusIcon data-icon="inline-start" />
                Add tender
              </Button>
              <span className={entered === order.due_minor ? 'text-muted-foreground' : 'text-warning-foreground dark:text-warning'}>
                Entered {formatMoney(entered, order.currency)} of {formatMoney(order.due_minor, order.currency)}
              </span>
            </div>
          </>
        )}
        {attempt.error && <p className="text-sm text-destructive">{attempt.error}</p>}
        {result ? (
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </DialogFooter>
        ) : (
          <Footer onCancel={() => onOpenChange(false)} onSubmit={submit} busy={attempt.busy} unknown={attempt.unknown} disabled={!valid} label="Record payment" />
        )}
      </DialogContent>
    </Dialog>
  )
}
