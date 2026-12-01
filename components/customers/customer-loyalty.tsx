'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { CoinsIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { OptionSelect } from '@/components/common/option-select'
import { useAccess } from '@/hooks/use-access'
import { useSession } from '@/services/api/session'
import { errorMessage, NetworkError, operationId } from '@/services/api/client'
import { adjustPoints, customerLoyalty, customerLoyaltyEntries, ENTRY_LABEL } from '@/services/api/modules/loyalty'
import { formatDateTime, formatNumber } from '@/lib/utils/format'

const REASONS = [
  { value: 'goodwill', label: 'Goodwill' },
  { value: 'service_recovery', label: 'Service recovery' },
  { value: 'correction', label: 'Correction' },
  { value: 'promotion', label: 'Promotion' },
]

/** Staff view of one customer's points per currency, history, and audited manual adjustment. */
export function CustomerLoyalty({ customerId }: { customerId: string }) {
  const tenantId = useSession((s) => s.tenant?.id)
  const { can } = useAccess()
  const summary = useSWR(tenantId ? `loyalty:${tenantId}:${customerId}` : null, () => customerLoyalty(customerId), { revalidateOnFocus: false })
  const [currency, setCurrency] = useState<string | null>(null)
  const accounts = summary.data?.accounts ?? []
  const shown = currency ?? accounts[0]?.currency ?? null
  const entries = useSWR(tenantId && shown ? `loyalty-entries:${tenantId}:${customerId}:${shown}` : null, () => customerLoyaltyEntries(customerId, shown!), {
    revalidateOnFocus: false,
  })
  const [adjusting, setAdjusting] = useState(false)

  if (summary.error) return <p className="px-4 text-sm text-muted-foreground">Loyalty: {errorMessage(summary.error)}</p>

  return (
    <section className="flex flex-col gap-3 px-4 pb-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Loyalty points</h3>
        {can('customers', 'edit') && (
          <Button size="sm" variant="outline" onClick={() => setAdjusting(true)}>
            <CoinsIcon data-icon="inline-start" />
            Adjust
          </Button>
        )}
      </div>
      {summary.isLoading ? (
        <Spinner />
      ) : !accounts.length ? (
        <p className="text-sm text-muted-foreground">No points yet. Points appear once the customer earns or is given some.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {accounts.map((a) => (
              <button
                key={a.currency}
                type="button"
                onClick={() => setCurrency(a.currency)}
                className={`rounded-lg border p-3 text-left text-sm ${a.currency === shown ? 'border-primary' : ''}`}
              >
                <p className="text-xs text-muted-foreground">{a.currency} program</p>
                <p className="text-lg font-semibold tabular-nums">{formatNumber(a.balance_points)} pts</p>
                <p className="text-xs text-muted-foreground">
                  Earned {formatNumber(a.lifetime_earned)} · Redeemed {formatNumber(a.lifetime_redeemed)}
                </p>
              </button>
            ))}
          </div>
          <ul className="flex flex-col divide-y text-sm">
            {(entries.data ?? []).slice(0, 20).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p>{ENTRY_LABEL[e.type]}{e.reason_code ? ` · ${e.reason_code.replace(/_/g, ' ')}` : ''}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(e.occurred_at)}</p>
                </div>
                <span className={`tabular-nums font-medium ${e.points < 0 ? 'text-destructive' : 'text-success'}`}>
                  {e.points > 0 ? '+' : ''}
                  {formatNumber(e.points)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <AdjustDialog
        open={adjusting}
        onOpenChange={setAdjusting}
        customerId={customerId}
        currencies={accounts.map((a) => a.currency)}
        defaultCurrency={shown ?? useSession.getState().tenant?.default_currency ?? 'PKR'}
        onDone={() => {
          void summary.mutate()
          void entries.mutate()
        }}
      />
    </section>
  )
}

function AdjustDialog({
  open,
  onOpenChange,
  customerId,
  currencies,
  defaultCurrency,
  onDone,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  customerId: string
  currencies: string[]
  defaultCurrency: string
  onDone: () => void
}) {
  const [opId, setOpId] = useState('')
  const [currency, setCurrency] = useState(defaultCurrency)
  const [points, setPoints] = useState('')
  const [reason, setReason] = useState(REASONS[0].value)
  const [note, setNote] = useState('')
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setOpId(operationId())
    setCurrency(defaultCurrency)
    setPoints('')
    setReason(REASONS[0].value)
    setNote('')
    setLocked(false)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const n = Number(points)
  const valid = /^-?\d+$/.test(points.trim()) && n !== 0

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const e = await adjustPoints(customerId, { operation_id: opId, currency, points: n, reason_code: reason, ...(note.trim() ? { note: note.trim() } : {}) })
      toast.success(e.duplicate ? 'Already recorded' : `Points adjusted. Balance ${formatNumber(e.balance_after)}`)
      onDone()
      onOpenChange(false)
    } catch (err) {
      // Unknown outcome: keep the same operation id and inputs so a retry cannot apply twice.
      if (err instanceof NetworkError) {
        setLocked(true)
        setError('Connection lost: the outcome is unknown. Retry sends the same adjustment and will not apply it twice.')
      } else {
        setOpId(operationId())
        setError(errorMessage(err))
      }
    } finally {
      setBusy(false)
    }
  }

  const options = [...new Set([...currencies, defaultCurrency])].map((c) => ({ value: c, label: c }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust points</DialogTitle>
          <DialogDescription>Adds or removes points by hand. It is audited with your name and the reason.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="adj-points">Points</FieldLabel>
              <Input id="adj-points" inputMode="numeric" disabled={locked} value={points} onChange={(e) => setPoints(e.target.value)} />
              <FieldDescription>Negative removes points.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="adj-currency">Program</FieldLabel>
              <OptionSelect id="adj-currency" disabled={locked} value={currency} onValueChange={setCurrency} options={options} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="adj-reason">Reason</FieldLabel>
            <OptionSelect id="adj-reason" disabled={locked} value={reason} onValueChange={setReason} options={REASONS} />
          </Field>
          <Field>
            <FieldLabel htmlFor="adj-note">Note</FieldLabel>
            <Textarea id="adj-note" rows={2} disabled={locked} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </FieldGroup>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || !valid}>
            {busy && <Spinner data-icon="inline-start" />}
            {locked ? 'Retry' : 'Adjust points'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
