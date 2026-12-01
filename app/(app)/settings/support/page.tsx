'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, ShieldAlertIcon, ShieldCheckIcon, ShieldOffIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useSupportRequests, useSupportScopes, useTenantWrite } from '@/hooks/use-tenant-admin'
import { useT } from '@/lib/i18n/use-t'
import { formatDateTime } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { useSession } from '@/services/api/session'
import {
  approveSupport,
  decideSupport,
  isLiveGrant,
  SUPPORT_STATUSES,
  type SupportAccess,
  type SupportScope,
  type SupportStatus,
} from '@/services/api/modules/support'

const STATUS: Record<SupportStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  requested: { label: 'Awaiting decision', tone: 'warning' },
  approved: { label: 'Access granted', tone: 'success' },
  denied: { label: 'Denied', tone: 'neutral' },
  revoked: { label: 'Revoked', tone: 'danger' },
  cancelled: { label: 'Withdrawn', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },
}

const scopeLabel = (s: string) => s.replace(/[._]/g, ' ')
const shortId = (id: string) => id.slice(0, 8)

/** ISO instant → value for a `datetime-local` input in the browser's zone, and back. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocalInput = (v: string) => new Date(v).toISOString()

/**
 * Scoped support access (Phase 4D): platform support asks for time-limited access to named areas
 * of this restaurant's data; the restaurant decides. Every request names the real operator
 * account, and every decision and use of access is audited by the server.
 */
export default function SupportAccessPage() {
  const { t } = useT()
  const { can } = useAccess()
  const canDecide = can('settings', 'edit')
  const requests = useSupportRequests()
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<SupportAccess | null>(null)
  const [revoking, setRevoking] = useState<SupportAccess | null>(null)

  const live = useMemo(() => (requests.data ?? []).filter((r) => isLiveGrant(r)), [requests.data])
  const pending = useMemo(() => (requests.data ?? []).filter((r) => r.status === 'requested'), [requests.data])
  const rows = useMemo(() => (requests.data ?? []).filter((r) => status === 'all' || r.status === status), [requests.data, status])
  const current = selected ? (requests.data?.find((r) => r.id === selected.id) ?? selected) : null

  const columns = useMemo<ColumnDef<SupportAccess, unknown>[]>(
    () => [
      {
        accessorKey: 'purpose',
        header: 'Purpose',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.purpose}</p>
            {row.original.reference && <p className="truncate text-xs text-muted-foreground">Ref {row.original.reference}</p>}
          </div>
        ),
      },
      { accessorKey: 'status', header: t('common.status'), cell: ({ row }) => <StatusBadge status={row.original.status} {...STATUS[row.original.status]} /> },
      {
        id: 'scopes',
        accessorFn: (r) => (r.status === 'approved' ? r.approved_scopes : r.requested_scopes).join(', '),
        header: 'Areas',
        cell: ({ row }) => <ScopeList request={row.original} />,
      },
      {
        id: 'window',
        accessorFn: (r) => r.ends_at ?? r.requested_ends_at,
        header: 'Access window',
        cell: ({ row }) => {
          const r = row.original
          return (
            <span className="text-sm tabular-nums">
              {formatDateTime(r.starts_at ?? r.requested_starts_at)} – {formatDateTime(r.ends_at ?? r.requested_ends_at)}
            </span>
          )
        },
      },
      { accessorKey: 'requester_account_id', header: 'Operator', cell: ({ row }) => <span className="font-mono text-xs">{shortId(row.original.requester_account_id)}</span> },
      { accessorKey: 'created_at', header: 'Requested', cell: ({ row }) => formatDateTime(row.original.created_at) },
    ],
    [t],
  )

  return (
    <>
      <PageHeader
        title="Support access"
        description="Platform support can only see the areas of your data you approve, for the time you allow. Read-only unless you also approve write access."
      />

      {requests.error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load support requests</AlertTitle>
          <AlertDescription>{errorMessage(requests.error)}</AlertDescription>
        </Alert>
      )}

      {live.length > 0 && (
        <Card className="border-warning/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlertIcon className="size-4" aria-hidden />
              Support has access now
            </CardTitle>
            <CardDescription>Revoking ends access at once.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {live.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.purpose}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.approved_scopes.map(scopeLabel).join(', ')} · {r.write_approved ? 'read and write' : 'read-only'} · until {r.ends_at ? formatDateTime(r.ends_at) : '—'}
                    </p>
                  </div>
                  {canDecide && (
                    <Button size="sm" variant="destructive" onClick={() => setRevoking(r)}>
                      <ShieldOffIcon data-icon="inline-start" />
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {pending.length > 0 && (
        <Alert>
          <ShieldCheckIcon />
          <AlertTitle>{pending.length} request(s) waiting for your decision</AlertTitle>
          <AlertDescription>Open a request to review what support is asking for.</AlertDescription>
        </Alert>
      )}

      <DataTable
        columns={columns}
        data={rows}
        isLoading={requests.isLoading}
        cardTitle="purpose"
        exportName="support-access"
        onRowClick={setSelected}
        emptyTitle="No support requests"
        emptyDescription="When platform support asks for access to your data, the request appears here."
        initialSort={[{ id: 'created_at', desc: true }]}
        filters={
          <OptionSelect
            className="h-9 w-48"
            aria-label={t('common.status')}
            value={status}
            onValueChange={setStatus}
            options={[{ value: 'all', label: `${t('common.status')}: ${t('common.all')}` }, ...SUPPORT_STATUSES.map((s) => ({ value: s, label: STATUS[s].label }))]}
          />
        }
      />

      <DetailSheet request={current} onClose={() => setSelected(null)} canDecide={canDecide} onRevoke={setRevoking} />
      <NoteDialog request={revoking} decision="revoke" onClose={() => setRevoking(null)} />
    </>
  )
}

function ScopeList({ request: r }: { request: SupportAccess }) {
  const scopes = r.status === 'approved' || r.status === 'revoked' || r.status === 'expired' ? r.approved_scopes : r.requested_scopes
  const write = r.status === 'requested' ? r.write_requested : r.write_approved
  return (
    <div className="flex flex-wrap items-center gap-1">
      {scopes.map((s) => (
        <Badge key={s} variant="secondary" className="capitalize">
          {scopeLabel(s)}
        </Badge>
      ))}
      {write && <Badge variant="destructive">{r.status === 'requested' ? 'Write requested' : 'Write'}</Badge>}
    </div>
  )
}

function DetailSheet({
  request: r,
  onClose,
  canDecide,
  onRevoke,
}: {
  request: SupportAccess | null
  onClose: () => void
  canDecide: boolean
  onRevoke: (r: SupportAccess) => void
}) {
  const [approving, setApproving] = useState(false)
  const [denying, setDenying] = useState(false)
  const rows: [string, string | null | undefined][] = r
    ? [
        ['Operator account', r.requester_account_id],
        ['Reference', r.reference],
        ['Requested window', `${formatDateTime(r.requested_starts_at)} – ${formatDateTime(r.requested_ends_at)}`],
        ['Write access requested', r.write_requested ? 'Yes' : 'No'],
        ['Approved window', r.starts_at && r.ends_at ? `${formatDateTime(r.starts_at)} – ${formatDateTime(r.ends_at)}` : null],
        ['Write access approved', r.status === 'approved' || r.status === 'revoked' || r.status === 'expired' ? (r.write_approved ? 'Yes' : 'No') : null],
        ['Decided', r.decided_at ? `${formatDateTime(r.decided_at)} by ${r.decided_by ? shortId(r.decided_by) : '—'}` : null],
        ['Decision note', r.decision_note],
        ['Revoked', r.revoked_at ? formatDateTime(r.revoked_at) : null],
        ['Revoke reason', r.revoke_reason],
      ]
    : []

  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        {r && (
          <>
            <SheetHeader>
              <SheetTitle>{r.purpose}</SheetTitle>
              <SheetDescription>Requested {formatDateTime(r.created_at)}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
              <StatusBadge status={r.status} {...STATUS[r.status]} className="w-fit" />
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-medium">Requested areas</p>
                <div className="flex flex-wrap gap-1">
                  {r.requested_scopes.map((s) => (
                    <Badge key={s} variant="secondary" className="capitalize">
                      {scopeLabel(s)}
                    </Badge>
                  ))}
                </div>
                {r.approved_scopes.length > 0 && (
                  <>
                    <p className="mt-2 text-sm font-medium">Approved areas</p>
                    <div className="flex flex-wrap gap-1">
                      {r.approved_scopes.map((s) => (
                        <Badge key={s} className="capitalize">
                          {scopeLabel(s)}
                        </Badge>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <Separator />
              <dl className="grid gap-2 text-sm">
                {rows
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[10rem_1fr] gap-2">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="break-all">{v}</dd>
                    </div>
                  ))}
              </dl>
            </div>
            {canDecide && (r.status === 'requested' || isLiveGrant(r)) && (
              <SheetFooter className="flex-row gap-2">
                {r.status === 'requested' ? (
                  <>
                    <Button variant="outline" className="flex-1" onClick={() => setDenying(true)}>
                      Deny
                    </Button>
                    <Button className="flex-1" onClick={() => setApproving(true)}>
                      Review and approve
                    </Button>
                  </>
                ) : (
                  <Button variant="destructive" className="flex-1" onClick={() => onRevoke(r)}>
                    <ShieldOffIcon data-icon="inline-start" />
                    Revoke access now
                  </Button>
                )}
              </SheetFooter>
            )}
            <ApproveDialog request={approving ? r : null} onClose={() => setApproving(false)} />
            <NoteDialog request={denying ? r : null} decision="deny" onClose={() => setDenying(false)} />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function ApproveDialog({ request: r, onClose }: { request: SupportAccess | null; onClose: () => void }) {
  const { run } = useTenantWrite()
  const tenantName = useSession((s) => s.tenant?.display_name ?? 'this restaurant')
  const catalogue = useSupportScopes()
  const [scopes, setScopes] = useState<Set<string>>(new Set())
  const [write, setWrite] = useState(false)
  const [endsAt, setEndsAt] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!r) return
    setScopes(new Set(r.requested_scopes))
    setWrite(false)
    setEndsAt(toLocalInput(r.requested_ends_at))
    setNote('')
    setError(null)
  }, [r])

  if (!r) return null
  const describe = (scope: string): SupportScope | undefined => catalogue.data?.find((s) => s.scope === scope)
  const maxEnd = toLocalInput(r.requested_ends_at)
  const endValid = !!endsAt && new Date(endsAt).getTime() > Date.now() && endsAt <= maxEnd
  const picked = r.requested_scopes.filter((s) => scopes.has(s))
  const valid = picked.length > 0 && endValid

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await run(() =>
        approveSupport(r, {
          ...(picked.length < r.requested_scopes.length ? { scopes: picked } : {}),
          write: r.write_requested ? write : false,
          ...(endsAt !== maxEnd ? { ends_at: fromLocalInput(endsAt) } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
      toast.success('Access approved')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Approve support access</DialogTitle>
          <DialogDescription>Choose exactly what support may see. You can revoke access at any time.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel>Areas</FieldLabel>
            <ul className="flex flex-col gap-2">
              {r.requested_scopes.map((s) => {
                const d = describe(s)
                return (
                  <li key={s}>
                    <label className="flex items-start gap-3 text-sm">
                      <Checkbox
                        className="mt-0.5"
                        checked={scopes.has(s)}
                        onCheckedChange={(v) =>
                          setScopes((cur) => {
                            const n = new Set(cur)
                            if (v) n.add(s)
                            else n.delete(s)
                            return n
                          })
                        }
                      />
                      <span className="min-w-0">
                        <span className="font-medium capitalize">{scopeLabel(s)}</span>
                        {d && (
                          <span className="block text-xs text-muted-foreground">
                            Read: {d.read.join(', ') || '—'}
                            {d.write.length > 0 && <> · With write: {d.write.join(', ')}</>}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {catalogue.error && <FieldDescription>Details of what each area allows are not available to your account.</FieldDescription>}
          </Field>
          {r.write_requested && (
            <Field orientation="horizontal">
              <Switch id="support-write" checked={write} onCheckedChange={setWrite} />
              <FieldLabel htmlFor="support-write">Also allow changes (write access)</FieldLabel>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="support-end">Access ends</FieldLabel>
            <Input id="support-end" type="datetime-local" value={endsAt} max={maxEnd} onChange={(e) => setEndsAt(e.target.value)} aria-invalid={!endValid} />
            <FieldDescription>No later than the requested end, {formatDateTime(r.requested_ends_at)}.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="support-note">Note (optional)</FieldLabel>
            <Textarea id="support-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </FieldGroup>

        <div className="rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
          <p className="font-medium">You are about to allow</p>
          <ul className="mt-1.5 flex list-disc flex-col gap-0.5 pl-5 text-muted-foreground">
            <li>
              Operator account <span className="font-mono text-foreground">{r.requester_account_id}</span>
            </li>
            <li>
              to access <span className="text-foreground">{tenantName}</span>
            </li>
            <li>
              areas: <span className="text-foreground">{picked.length ? picked.map(scopeLabel).join(', ') : 'none selected'}</span>
            </li>
            <li className={write ? 'text-destructive' : undefined}>{write ? 'with read and write access (support can change data)' : 'read-only (support cannot change anything)'}</li>
            <li>
              for: <span className="text-foreground">{r.purpose}</span>
              {r.reference && ` (ref ${r.reference})`}
            </li>
            <li>until {endValid ? formatDateTime(fromLocalInput(endsAt)) : '—'}</li>
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Your decision and everything support does with this access are recorded in the audit log.</p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy} variant={write ? 'destructive' : 'default'}>
            {busy && <Spinner data-icon="inline-start" />}
            Approve access
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function NoteDialog({ request: r, decision, onClose }: { request: SupportAccess | null; decision: 'deny' | 'revoke'; onClose: () => void }) {
  const { run } = useTenantWrite()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (r) setNote('')
  }, [r])

  const submit = async () => {
    if (!r) return
    setBusy(true)
    try {
      await run(() => decideSupport(r, decision, note.trim() || undefined))
      toast.success(decision === 'revoke' ? 'Access revoked' : 'Request denied')
      onClose()
    } catch {
      // reported by run()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{decision === 'revoke' ? 'Revoke support access' : 'Deny support request'}</DialogTitle>
          <DialogDescription>
            {decision === 'revoke' ? 'Access ends immediately. Support will need to ask again.' : 'Support will not get access. They can send a new request.'}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="support-decision-note">Note (optional)</FieldLabel>
          <Textarea id="support-decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={busy}>
            {busy && <Spinner data-icon="inline-start" />}
            {decision === 'revoke' ? 'Revoke now' : 'Deny'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
