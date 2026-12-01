'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertCircleIcon, GlobeIcon, LockIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { OptionSelect } from '@/components/common/option-select'
import { StatusBadge } from '@/components/common/status-badge'
import { usePlatformPlans } from '@/hooks/use-platform'
import { useEntitlements, usePlatformWrite, useTenantDomains, useTenantSubscription } from '@/hooks/use-platform-console'
import { formatDateTime } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { text } from '@/services/api/mappers'
import { activateTenantSubscription, cancelTenantSubscription, suspendTenantSubscription } from '@/services/api/modules/platform-admin'
import { createFeatureOverride, removeTenantDomain, revokeFeatureOverride } from '@/services/api/modules/platform-console'
import type { FeatureOverrideResponseDto, SubscriptionResponseDto, TenantDomainResponseDto } from '@/services/api/generated/schemas'
import type { Tenant } from '@/types'

const when = (iso?: string | null) => (iso ? formatDateTime(iso) : '—')
const SNAKE = /^[a-z][a-z0-9_]{1,63}$/

const SUB_TONE: Record<SubscriptionResponseDto['status'], 'success' | 'warning' | 'danger' | 'info'> = {
  trialing: 'info',
  active: 'success',
  grace: 'warning',
  suspended: 'danger',
  cancelled: 'danger',
}

/** Tenant detail for platform operators: subscription (4E), feature entitlements (4E) and custom domains (4G). */
export function TenantSheet({ tenant, onClose }: { tenant: Tenant | null; onClose: () => void }) {
  return (
    <Sheet open={!!tenant} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl">
        {tenant && (
          <>
            <SheetHeader>
              <SheetTitle>{tenant.name}</SheetTitle>
              <SheetDescription>{[tenant.email, tenant.phone].filter(Boolean).join(' · ') || tenant.id}</SheetDescription>
            </SheetHeader>
            <Tabs defaultValue="subscription" className="flex-1 overflow-y-auto px-4 pb-4">
              <TabsList>
                <TabsTrigger value="subscription">Subscription</TabsTrigger>
                <TabsTrigger value="features">Features</TabsTrigger>
                <TabsTrigger value="domains">Domains</TabsTrigger>
              </TabsList>
              <TabsContent value="subscription">
                <SubscriptionPanel tenantId={tenant.id} />
              </TabsContent>
              <TabsContent value="features">
                <FeaturesPanel tenantId={tenant.id} />
              </TabsContent>
              <TabsContent value="domains">
                <DomainsPanel tenantId={tenant.id} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function LoadError({ error }: { error: unknown }) {
  return (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertDescription>{errorMessage(error)}</AlertDescription>
    </Alert>
  )
}

/** One reason-required action dialog (suspend / cancel / revoke). */
function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  snakeCase,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description: string
  confirmLabel: string
  /** The API wants a stable reason code rather than prose. */
  snakeCase?: boolean
  onSubmit: (reason: string) => Promise<unknown>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setReason('')
      setError(null)
    }
  }, [open])
  const valid = snakeCase ? SNAKE.test(reason) : reason.trim().length > 0
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSubmit(snakeCase ? reason : reason.trim())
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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="reason-input">{snakeCase ? 'Reason code' : 'Reason'}</FieldLabel>
          {snakeCase ? (
            <Input id="reason-input" placeholder="e.g. non_payment" value={reason} onChange={(e) => setReason(e.target.value.toLowerCase())} aria-invalid={!!reason && !valid} />
          ) : (
            <Textarea id="reason-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          )}
          <FieldDescription>Recorded in the audit trail.{snakeCase && ' Lowercase letters, digits and underscores.'}</FieldDescription>
        </Field>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------- subscription */

function SubscriptionPanel({ tenantId }: { tenantId: string }) {
  const { data: sub, error, isLoading } = useTenantSubscription(tenantId)
  const { data: plans } = usePlatformPlans()
  const { run } = usePlatformWrite()
  const [dialog, setDialog] = useState<'activate' | 'suspend' | 'cancel' | null>(null)

  if (isLoading) return <Skeleton className="h-40" />
  if (error) return <LoadError error={error} />

  return (
    <div className="flex flex-col gap-4 pt-2 text-sm">
      {sub ? (
        <dl className="grid grid-cols-2 gap-2">
          <dt className="text-muted-foreground">Plan</dt>
          <dd className="font-medium">{text(sub.plan.name) || sub.plan.code}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={sub.status} tone={SUB_TONE[sub.status]} />
          </dd>
          <dt className="text-muted-foreground">Writes allowed</dt>
          <dd>{sub.operational ? 'Yes' : 'No — read-only'}</dd>
          <dt className="text-muted-foreground">Trial ends</dt>
          <dd>{when(sub.trial_ends_at)}</dd>
          <dt className="text-muted-foreground">Current period</dt>
          <dd>
            {when(sub.current_period_start)} → {when(sub.current_period_end)}
          </dd>
          <dt className="text-muted-foreground">Grace ends</dt>
          <dd>{when(sub.grace_ends_at)}</dd>
        </dl>
      ) : (
        <p className="text-muted-foreground">No subscription.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setDialog('activate')}>
          Activate / renew
        </Button>
        {sub && sub.status !== 'suspended' && sub.status !== 'cancelled' && (
          <Button size="sm" variant="outline" onClick={() => setDialog('suspend')}>
            Suspend
          </Button>
        )}
        {sub && sub.status !== 'cancelled' && (
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDialog('cancel')}>
            Cancel subscription
          </Button>
        )}
      </div>
      <ActivateDialog
        open={dialog === 'activate'}
        onOpenChange={(o) => !o && setDialog(null)}
        plans={(plans ?? []).filter((p) => p.status === 'active').map((p) => ({ value: p.code, label: text(p.name) || p.code }))}
        initialPlan={sub?.plan.code ?? ''}
        onSubmit={(body) => run(() => activateTenantSubscription(tenantId, body)).then(() => toast.success('Subscription activated'))}
      />
      <ReasonDialog
        open={dialog === 'suspend'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Suspend subscription?"
        description="The restaurant keeps its data but normal operations are blocked until the subscription is activated again."
        confirmLabel="Suspend"
        snakeCase
        onSubmit={(reason) => run(() => suspendTenantSubscription(tenantId, reason)).then(() => toast.success('Subscription suspended'))}
      />
      <ReasonDialog
        open={dialog === 'cancel'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Cancel subscription?"
        description="The subscription is cancelled. Activating a plan later starts a new period."
        confirmLabel="Cancel subscription"
        snakeCase
        onSubmit={(reason) => run(() => cancelTenantSubscription(tenantId, reason)).then(() => toast.success('Subscription cancelled'))}
      />
    </div>
  )
}

function ActivateDialog({
  open,
  onOpenChange,
  plans,
  initialPlan,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  plans: { value: string; label: string }[]
  initialPlan: string
  onSubmit: (body: { plan_code: string; period_end: string; external_reference?: string }) => Promise<unknown>
}) {
  const [plan, setPlan] = useState('')
  const [until, setUntil] = useState('')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setPlan(initialPlan || plans[0]?.value || '')
    setUntil('')
    setRef('')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ plan_code: plan, period_end: new Date(`${until}T23:59:59Z`).toISOString(), ...(ref.trim() ? { external_reference: ref.trim() } : {}) })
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
          <DialogTitle>Activate or renew subscription</DialogTitle>
          <DialogDescription>Only after payment is confirmed with the billing provider.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="act-plan">Plan</FieldLabel>
            <OptionSelect id="act-plan" value={plan} onValueChange={setPlan} options={plans} />
          </Field>
          <Field>
            <FieldLabel htmlFor="act-until">Paid until (UTC end of day)</FieldLabel>
            <Input id="act-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="act-ref">Billing reference (optional)</FieldLabel>
            <Input id="act-ref" value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!plan || !until || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ features */

function overrideState(o: FeatureOverrideResponseDto): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  if (o.revoked_at) return { label: 'Revoked', tone: 'neutral' }
  const now = Date.now()
  if (o.ends_at && new Date(o.ends_at).getTime() <= now) return { label: 'Ended', tone: 'neutral' }
  if (o.starts_at && new Date(o.starts_at).getTime() > now) return { label: 'Scheduled', tone: 'warning' }
  return { label: 'In effect', tone: 'success' }
}

function FeaturesPanel({ tenantId }: { tenantId: string }) {
  const { data, error, isLoading } = useEntitlements(tenantId)
  const { run } = usePlatformWrite()
  const [adding, setAdding] = useState(false)
  const [revoking, setRevoking] = useState<FeatureOverrideResponseDto | null>(null)

  if (isLoading) return <Skeleton className="h-40" />
  if (error) return <LoadError error={error} />
  if (!data) return null

  return (
    <div className="flex flex-col gap-4 pt-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground">
          Plan <span className="font-medium text-foreground">{data.plan_code}</span> · subscription {data.subscription_status}
        </p>
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
          <PlusIcon data-icon="inline-start" />
          Override
        </Button>
      </div>
      <ul className="divide-y rounded-lg border">
        {data.features.map((f) => (
          <li key={f.feature} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="font-mono text-xs">{f.feature}</span>
              {f.source === 'override' && (
                <span className="block text-xs text-muted-foreground">
                  Override{f.reason ? `: ${f.reason}` : ''}
                  {f.ends_at ? ` · until ${when(f.ends_at)}` : ''}
                </span>
              )}
            </span>
            <Badge variant={f.source === 'override' ? 'default' : 'outline'}>{f.source === 'override' ? 'Override' : 'Plan'}</Badge>
            <StatusBadge status={f.enabled ? 'on' : 'off'} label={f.enabled ? 'On' : 'Off'} tone={f.enabled ? 'success' : 'neutral'} />
          </li>
        ))}
        {!data.features.length && <li className="px-3 py-4 text-center text-muted-foreground">No features</li>}
      </ul>

      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Override history</h3>
        {!data.overrides.length && <p className="text-muted-foreground">No overrides.</p>}
        <ul className="flex flex-col gap-2">
          {data.overrides.map((o) => {
            const st = overrideState(o)
            return (
              <li key={o.id} className="rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs">{o.feature}</span>
                  <span className="text-xs">→ {o.enabled ? 'on' : 'off'}</span>
                  <StatusBadge status={st.label.toLowerCase()} label={st.label} tone={st.tone} className="ml-auto" />
                </div>
                <p className="mt-1">{o.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {when(o.starts_at ?? o.created_at)} → {o.ends_at ? when(o.ends_at) : 'no end'} · by {o.created_by}
                </p>
                {o.revoked_at && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Revoked {when(o.revoked_at)}
                    {o.revoke_reason ? `: ${o.revoke_reason}` : ''}
                  </p>
                )}
                {!o.revoked_at && st.label !== 'Ended' && (
                  <Button size="sm" variant="ghost" className="mt-1 text-destructive" onClick={() => setRevoking(o)}>
                    Revoke
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <OverrideDialog
        open={adding}
        onOpenChange={setAdding}
        features={data.features.map((f) => ({ key: f.feature, enabled: f.enabled }))}
        onSubmit={(body) => run(() => createFeatureOverride(tenantId, body)).then(() => toast.success('Override applied'))}
      />
      <ReasonDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke override of ${revoking?.feature ?? ''}?`}
        description="It stops applying at once and the plan default returns. The override stays in the history."
        confirmLabel="Revoke"
        onSubmit={(reason) => run(() => revokeFeatureOverride(tenantId, revoking!.id, reason)).then(() => toast.success('Override revoked'))}
      />
    </div>
  )
}

function OverrideDialog({
  open,
  onOpenChange,
  features,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  features: { key: string; enabled: boolean }[]
  onSubmit: (body: { feature: string; enabled: boolean; reason: string; ends_at?: string }) => Promise<unknown>
}) {
  const [feature, setFeature] = useState('')
  const [enabled, setEnabled] = useState('on')
  const [reason, setReason] = useState('')
  const [until, setUntil] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setFeature('')
    setEnabled('on')
    setReason('')
    setUntil('')
    setError(null)
  }, [open])
  const current = features.find((f) => f.key === feature)
  const endsAt = until ? new Date(until).toISOString() : undefined
  const valid = !!feature && reason.trim().length > 0 && (!endsAt || new Date(endsAt).getTime() > Date.now())
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ feature, enabled: enabled === 'on', reason: reason.trim(), ...(endsAt ? { ends_at: endsAt } : {}) })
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
          <DialogTitle>Override a feature</DialogTitle>
          <DialogDescription>Switches one feature on or off for this restaurant only, regardless of its plan. Audited.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="ov-feature">Feature</FieldLabel>
            <OptionSelect id="ov-feature" value={feature} onValueChange={setFeature} placeholder="Choose a feature" options={features.map((f) => ({ value: f.key, label: f.key }))} />
            {current && <FieldDescription>Currently {current.enabled ? 'on' : 'off'}.</FieldDescription>}
          </Field>
          <Field>
            <FieldLabel htmlFor="ov-enabled">Set to</FieldLabel>
            <OptionSelect id="ov-enabled" value={enabled} onValueChange={setEnabled} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ov-reason">Reason</FieldLabel>
            <Textarea id="ov-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ov-until">Until (optional)</FieldLabel>
            <Input id="ov-until" type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />
            <FieldDescription>Leave empty for a permanent override. Afterwards the plan default returns.</FieldDescription>
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Apply override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------- domains */

const DOMAIN_STATUS: Record<TenantDomainResponseDto['status'], { label: string; tone: 'warning' | 'info' | 'success' | 'danger' }> = {
  pending_verification: { label: 'Ownership pending', tone: 'warning' },
  verified: { label: 'Ownership verified', tone: 'info' },
  provisioning_tls: { label: 'Certificate pending', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}
const TLS_STATUS: Record<TenantDomainResponseDto['tls_status'], { label: string; tone: 'warning' | 'success' | 'danger' }> = {
  pending: { label: 'Certificate pending', tone: 'warning' },
  ready: { label: 'Certificate ready', tone: 'success' },
  failed: { label: 'Certificate failed', tone: 'danger' },
}

function DomainsPanel({ tenantId }: { tenantId: string }) {
  const { data, error, isLoading } = useTenantDomains(tenantId)
  const { run } = usePlatformWrite()
  const [removing, setRemoving] = useState<TenantDomainResponseDto | null>(null)
  const sorted = useMemo(() => (data ?? []).slice().sort((a, b) => Number(b.is_primary) - Number(a.is_primary)), [data])

  if (isLoading) return <Skeleton className="h-40" />
  if (error) return <LoadError error={error} />

  return (
    <div className="flex flex-col gap-3 pt-2 text-sm">
      <p className="text-muted-foreground">The restaurant adds and verifies domains from its own website settings. Operators can only review and remove them.</p>
      {!sorted.length && <p className="text-muted-foreground">No custom domains.</p>}
      {sorted.map((d) => (
        <div key={d.id} className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <GlobeIcon className="size-4 text-muted-foreground" aria-hidden />
            <span className="font-medium">{d.hostname}</span>
            {d.is_primary && <Badge>Primary</Badge>}
            <Badge variant="outline">{d.kind}</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={d.status} {...DOMAIN_STATUS[d.status]} />
            <StatusBadge status={`tls-${d.tls_status}`} {...TLS_STATUS[d.tls_status]} />
            {d.status === 'active' && (
              <span className="flex items-center gap-1 text-xs text-success">
                <LockIcon className="size-3" aria-hidden />
                Serving over HTTPS
              </span>
            )}
          </div>
          {d.failure_code && <p className="text-xs text-destructive">Last check: {d.failure_code}</p>}
          <p className="text-xs text-muted-foreground">
            Added {when(d.created_at)} · verified {when(d.verified_at)} · last checked {when(d.last_checked_at)}
          </p>
          {d.dns_records.length > 0 && (
            <ul className="flex flex-col gap-1 rounded bg-muted/50 p-2 font-mono text-xs">
              {d.dns_records.map((r) => (
                <li key={`${r.purpose}:${r.type}:${r.name}`} className="break-all">
                  [{r.purpose}] {r.type} {r.name} → {r.value}
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" variant="ghost" className="w-fit text-destructive" onClick={() => setRemoving(d)}>
            <Trash2Icon data-icon="inline-start" />
            Remove
          </Button>
        </div>
      ))}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.hostname ?? ''}?`}
        description="It stops routing to this restaurant at once and the hostname becomes free to claim again."
        confirmLabel="Remove domain"
        destructive
        onConfirm={async () => {
          if (!removing) return
          await run(() => removeTenantDomain(tenantId, removing.id))
          toast.success('Domain removed')
        }}
      />
    </div>
  )
}
