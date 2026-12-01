'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, LifeBuoyIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useTenants } from '@/hooks/use-data'
import { useMySupportRequests, usePlatformWrite, useSupportScopes } from '@/hooks/use-platform-console'
import { formatDateTime } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { cancelSupportRequest, createSupportRequest, type SupportAccess } from '@/services/api/modules/platform-console'
import { AdminGuard } from '../admin-guard'

type Status = SupportAccess['status']
const STATUS: Record<Status, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  requested: { label: 'Awaiting tenant', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  denied: { label: 'Denied', tone: 'danger' },
  revoked: { label: 'Revoked', tone: 'danger' },
  cancelled: { label: 'Withdrawn', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },
}
const STATUSES = Object.keys(STATUS) as Status[]

const DURATIONS = [
  { value: '1', label: '1 hour' },
  { value: '4', label: '4 hours' },
  { value: '8', label: '8 hours' },
  { value: '24', label: '24 hours' },
  { value: '72', label: '3 days' },
]

const when = (iso?: string | null) => (iso ? formatDateTime(iso) : '—')

export default function SupportRequestsPage() {
  return (
    <AdminGuard>
      <SupportRequests />
    </AdminGuard>
  )
}

/**
 * Scoped support access (4D, platform side). An operator asks a tenant for time-limited access
 * to named areas; the tenant approves the scopes, write access and end time it is willing to
 * give. Everything shown is the server's record of the request and grant.
 */
function SupportRequests() {
  const { data, error, isLoading } = useMySupportRequests()
  const { data: tenants } = useTenants()
  const [status, setStatus] = useState('all')
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<SupportAccess | null>(null)

  const tenantName = useMemo(() => {
    const m = new Map((tenants ?? []).map((t) => [t.id, t.name]))
    return (id: string) => m.get(id) ?? id
  }, [tenants])

  const rows = useMemo(() => (data ?? []).filter((r) => status === 'all' || r.status === status), [data, status])
  const current = selected ? (data?.find((r) => r.id === selected.id) ?? selected) : null

  const columns = useMemo<ColumnDef<SupportAccess, unknown>[]>(
    () => [
      { id: 'tenant', accessorFn: (r) => tenantName(r.tenant_id), header: 'Tenant', cell: ({ getValue }) => <span className="font-medium">{getValue() as string}</span> },
      { accessorKey: 'purpose', header: 'Purpose', cell: ({ row }) => <span className="line-clamp-2">{row.original.purpose}</span> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <StatusBadge status={row.original.status} {...STATUS[row.original.status]} /> },
      {
        id: 'access',
        header: 'Access',
        accessorFn: (r) => (r.status === 'approved' ? r.approved_scopes.join(' ') : r.requested_scopes.join(' ')),
        cell: ({ row }) => {
          const r = row.original
          const scopes = r.status === 'approved' ? r.approved_scopes : r.requested_scopes
          const write = r.status === 'approved' ? r.write_approved : r.write_requested
          return (
            <span className="text-xs">
              {scopes.join(', ')} · {write ? 'read & write' : 'read-only'}
            </span>
          )
        },
      },
      {
        id: 'ends',
        accessorFn: (r) => r.ends_at ?? r.requested_ends_at,
        header: 'Ends',
        cell: ({ row }) => when(row.original.ends_at ?? row.original.requested_ends_at),
      },
      { accessorKey: 'created_at', header: 'Requested', cell: ({ row }) => when(row.original.created_at) },
    ],
    [tenantName],
  )

  return (
    <>
      <PageHeader
        title="Support access"
        description="Your requests for time-limited access to a restaurant's data. Access is read-only unless the restaurant approves write access."
        actions={
          <Button onClick={() => setCreating(true)}>
            <LifeBuoyIcon data-icon="inline-start" />
            Request access
          </Button>
        }
      />
      {!!error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load support requests</AlertTitle>
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      )}
      <DataTable
        columns={columns}
        data={rows}
        isLoading={isLoading}
        cardTitle="tenant"
        exportName="support-requests"
        onRowClick={setSelected}
        emptyTitle="No support requests"
        filters={
          <OptionSelect
            className="h-9 w-44"
            aria-label="Status"
            value={status}
            onValueChange={setStatus}
            options={[{ value: 'all', label: 'Status: All' }, ...STATUSES.map((s) => ({ value: s, label: STATUS[s].label }))]}
          />
        }
      />
      <CreateDialog open={creating} onOpenChange={setCreating} tenants={(tenants ?? []).map((t) => ({ value: t.id, label: t.name }))} />
      <DetailSheet request={current} tenantName={current ? tenantName(current.tenant_id) : ''} onClose={() => setSelected(null)} />
    </>
  )
}

function CreateDialog({ open, onOpenChange, tenants }: { open: boolean; onOpenChange: (o: boolean) => void; tenants: { value: string; label: string }[] }) {
  const { run } = usePlatformWrite()
  const { data: scopes, isLoading: scopesLoading, error: scopesError } = useSupportScopes()
  const [tenantId, setTenantId] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [write, setWrite] = useState(false)
  const [purpose, setPurpose] = useState('')
  const [reference, setReference] = useState('')
  const [hours, setHours] = useState('4')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTenantId('')
    setPicked([])
    setWrite(false)
    setPurpose('')
    setReference('')
    setHours('4')
    setError(null)
  }, [open])

  const valid = !!tenantId && picked.length > 0 && purpose.trim().length > 0

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const start = new Date()
      const end = new Date(start.getTime() + Number(hours) * 3600_000)
      const r = await run(() =>
        createSupportRequest({
          tenant_id: tenantId,
          purpose: purpose.trim(),
          scopes: picked,
          write,
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
        }),
      )
      toast.success(r.status === 'requested' ? 'Request sent. The restaurant must approve it before you have access.' : 'Request recorded')
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request support access</DialogTitle>
          <DialogDescription>The restaurant sees who asked, why, which areas and for how long, and decides what to grant.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="sr-tenant">Restaurant</FieldLabel>
            <OptionSelect id="sr-tenant" value={tenantId} onValueChange={setTenantId} placeholder="Choose a restaurant" options={tenants} />
          </Field>
          <Field>
            <FieldLabel>Areas</FieldLabel>
            {scopesLoading ? (
              <Spinner />
            ) : scopesError ? (
              <p className="text-sm text-destructive">{errorMessage(scopesError)}</p>
            ) : (
              <ul className="flex max-h-60 flex-col gap-3 overflow-y-auto">
                {(scopes ?? []).map((s) => (
                  <li key={s.scope}>
                    <label className="flex items-start gap-3 text-sm">
                      <Checkbox
                        checked={picked.includes(s.scope)}
                        onCheckedChange={(on) => setPicked((p) => (on ? [...p, s.scope] : p.filter((x) => x !== s.scope)))}
                      />
                      <span className="min-w-0">
                        <span className="font-medium">{s.scope}</span>
                        <span className="block text-xs text-muted-foreground">Read: {s.read.join(', ') || '—'}</span>
                        {s.write.length > 0 && <span className="block text-xs text-muted-foreground">With write: {s.write.join(', ')}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Field>
          <Field orientation="horizontal">
            <Switch id="sr-write" checked={write} onCheckedChange={setWrite} />
            <FieldLabel htmlFor="sr-write">Ask for write access</FieldLabel>
          </Field>
          <Field>
            <FieldLabel htmlFor="sr-purpose">Purpose</FieldLabel>
            <Textarea id="sr-purpose" rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            <FieldDescription>Shown to the restaurant and kept in the audit trail.</FieldDescription>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="sr-ref">Ticket reference (optional)</FieldLabel>
              <Input id="sr-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="sr-hours">Duration from now</FieldLabel>
              <OptionSelect id="sr-hours" value={hours} onValueChange={setHours} options={DURATIONS} />
            </Field>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DetailSheet({ request: r, tenantName, onClose }: { request: SupportAccess | null; tenantName: string; onClose: () => void }) {
  const { run } = usePlatformWrite()
  const [withdrawing, setWithdrawing] = useState(false)
  return (
    <Sheet open={!!r} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        {r && (
          <>
            <SheetHeader>
              <SheetTitle>Support access · {tenantName}</SheetTitle>
              <SheetDescription>{r.reference ? `Ticket ${r.reference}` : 'No ticket reference'}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 text-sm">
              <StatusBadge status={r.status} {...STATUS[r.status]} className="w-fit" />
              <p className="whitespace-pre-wrap">{r.purpose}</p>
              <Separator />
              <section className="flex flex-col gap-1.5">
                <h3 className="font-medium">Requested</h3>
                <div className="flex flex-wrap gap-1">
                  {r.requested_scopes.map((s) => (
                    <Badge key={s} variant="outline">
                      {s}
                    </Badge>
                  ))}
                </div>
                <p className="text-muted-foreground">{r.write_requested ? 'Read and write' : 'Read-only'}</p>
                <p className="text-muted-foreground">
                  {when(r.requested_starts_at)} → {when(r.requested_ends_at)}
                </p>
              </section>
              {(r.status === 'approved' || r.status === 'revoked' || r.status === 'expired') && (
                <section className="flex flex-col gap-1.5">
                  <h3 className="font-medium">Granted</h3>
                  <div className="flex flex-wrap gap-1">
                    {r.approved_scopes.length ? r.approved_scopes.map((s) => <Badge key={s}>{s}</Badge>) : <span className="text-muted-foreground">No scopes</span>}
                  </div>
                  <p className="text-muted-foreground">{r.write_approved ? 'Read and write' : 'Read-only'}</p>
                  <p className="text-muted-foreground">
                    {when(r.starts_at)} → {when(r.ends_at)}
                  </p>
                </section>
              )}
              <dl className="grid grid-cols-2 gap-2">
                <dt className="text-muted-foreground">Requested at</dt>
                <dd>{when(r.created_at)}</dd>
                {r.decided_at && (
                  <>
                    <dt className="text-muted-foreground">Decided at</dt>
                    <dd>{when(r.decided_at)}</dd>
                  </>
                )}
                {r.revoked_at && (
                  <>
                    <dt className="text-muted-foreground">Revoked at</dt>
                    <dd>{when(r.revoked_at)}</dd>
                  </>
                )}
              </dl>
              {r.decision_note && <p className="rounded-lg bg-muted p-3">Restaurant note: {r.decision_note}</p>}
              {r.revoke_reason && <p className="rounded-lg bg-muted p-3">Revoked because: {r.revoke_reason}</p>}
            </div>
            {r.status === 'requested' && (
              <SheetFooter>
                <Button variant="outline" onClick={() => setWithdrawing(true)}>
                  Withdraw request
                </Button>
              </SheetFooter>
            )}
            <ConfirmDialog
              open={withdrawing}
              onOpenChange={setWithdrawing}
              title="Withdraw request?"
              description="The restaurant can no longer approve it. Send a new request if you still need access."
              confirmLabel="Withdraw"
              destructive
              onConfirm={async () => {
                await run(() => cancelSupportRequest(r))
                toast.success('Request withdrawn')
              }}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
