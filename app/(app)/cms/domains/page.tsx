'use client'

import { useEffect, useState } from 'react'
import { AlertCircleIcon, CopyIcon, GlobeIcon, PlusIcon, RefreshCwIcon, StarIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useDomains, useTenantProfile, useTenantWrite } from '@/hooks/use-tenant-admin'
import { formatDateTime } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { addDomain, isHostname, makePrimaryDomain, removeDomain, verifyDomain, type DomainStatus, type TenantDomain } from '@/services/api/modules/domains'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const STATUS: Record<DomainStatus, { label: string; tone: Tone; hint: string }> = {
  pending_verification: { label: 'Waiting for DNS', tone: 'warning', hint: 'Create the DNS records below, then check again. DNS changes can take a while to appear.' },
  verified: { label: 'Ownership confirmed', tone: 'info', hint: 'Ownership is confirmed. Routing and the certificate are still being set up.' },
  provisioning_tls: { label: 'Issuing certificate', tone: 'info', hint: 'The HTTPS certificate is being issued. The domain is not live yet.' },
  active: { label: 'Live', tone: 'success', hint: 'Ownership, routing and certificate are all confirmed.' },
  failed: { label: 'Check failed', tone: 'danger', hint: 'The last check could not move forward. Fix the records and check again.' },
}

const TLS: Record<TenantDomain['tls_status'], { label: string; tone: Tone }> = {
  pending: { label: 'Not issued yet', tone: 'warning' },
  ready: { label: 'Issued', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

const copy = async (value: string, what: string) => {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`${what} copied`)
  } catch {
    toast.error('Could not copy. Select the text and copy it manually.')
  }
}

/**
 * Site address (Phase 4F) and custom domains (Phase 4G). The restaurant's slug is fixed after
 * onboarding (PATCH /api/tenant does not accept it). Custom domains show the server's status,
 * certificate state and DNS records as returned; nothing here infers that a domain is live.
 */
export default function DomainsPage() {
  const { can } = useAccess()
  const canEdit = can('settings', 'edit')
  const tenant = useTenantProfile()
  const domains = useDomains()
  const [adding, setAdding] = useState(false)

  return (
    <>
      <PageHeader
        title="Site address & domains"
        description="Where customers find your website, and custom domains you connect to it."
        actions={
          canEdit && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon data-icon="inline-start" />
              Add domain
            </Button>
          )
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Site address</CardTitle>
          <CardDescription>Your restaurant&apos;s label, used to route sign-in and your website. It is set when the restaurant is created and cannot be changed here.</CardDescription>
        </CardHeader>
        <CardContent>
          {tenant.isLoading ? (
            <Skeleton className="h-8 w-48" />
          ) : tenant.error ? (
            <p className="text-sm text-destructive">{errorMessage(tenant.error)}</p>
          ) : (
            tenant.data && (
              <div className="flex items-center gap-2">
                <code className="rounded bg-muted px-2 py-1 text-sm">{tenant.data.slug}</code>
                <Button size="icon-sm" variant="ghost" aria-label="Copy site label" onClick={() => copy(tenant.data!.slug, 'Site label')}>
                  <CopyIcon />
                </Button>
              </div>
            )
          )}
        </CardContent>
      </Card>

      {domains.error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load domains</AlertTitle>
          <AlertDescription>{errorMessage(domains.error)}</AlertDescription>
        </Alert>
      )}

      {domains.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : !domains.data?.length ? (
        !domains.error && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <GlobeIcon />
              </EmptyMedia>
              <EmptyTitle>No custom domains</EmptyTitle>
              <EmptyDescription>Connect a domain you own, such as www.yourrestaurant.com, to serve your website on it.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      ) : (
        <div className="flex flex-col gap-4">
          {domains.data.map((d) => (
            <DomainCard key={d.id} domain={d} canEdit={canEdit} />
          ))}
        </div>
      )}

      <AddDomainDialog open={adding} onOpenChange={setAdding} />
    </>
  )
}

function DomainCard({ domain: d, canEdit }: { domain: TenantDomain; canEdit: boolean }) {
  const { run } = useTenantWrite()
  const [busy, setBusy] = useState<'verify' | 'primary' | null>(null)
  const [removing, setRemoving] = useState(false)
  const s = STATUS[d.status]

  const act = async (kind: 'verify' | 'primary') => {
    setBusy(kind)
    try {
      const next = await run(() => (kind === 'verify' ? verifyDomain(d) : makePrimaryDomain(d)))
      if (kind === 'primary') toast.success(`${next.hostname} is now the primary domain`)
      else toast.message(`${next.hostname}: ${STATUS[next.status].label}`)
    } catch {
      // reported by run()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <span className="break-all">{d.hostname}</span>
          {d.is_primary && (
            <Badge>
              <StarIcon data-icon="inline-start" />
              Primary
            </Badge>
          )}
          <StatusBadge status={d.status} label={s.label} tone={s.tone} />
        </CardTitle>
        <CardDescription>{s.hint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Ownership</dt>
            <dd className="font-medium">{d.verified_at ? `Confirmed ${formatDateTime(d.verified_at)}` : 'Not confirmed yet'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">HTTPS certificate</dt>
            <dd>
              <StatusBadge status={`tls-${d.tls_status}`} {...TLS[d.tls_status]} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last checked</dt>
            <dd className="font-medium">{d.last_checked_at ? formatDateTime(d.last_checked_at) : 'Not yet'}</dd>
          </div>
        </dl>
        {d.failure_code && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Last check stopped: <code>{d.failure_code}</code>
          </p>
        )}
        {d.dns_records.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">DNS records to create at your domain provider ({d.kind === 'apex' ? 'root domain' : 'subdomain'})</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.dns_records.map((r) => (
                  <TableRow key={`${r.purpose}:${r.type}:${r.name}`}>
                    <TableCell className="capitalize">{r.purpose}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.type}</Badge>
                    </TableCell>
                    <TableCell>
                      <CopyValue value={r.name} what="Name" />
                    </TableCell>
                    <TableCell>
                      <CopyValue value={r.value} what="Value" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
      {canEdit && (
        <CardFooter className="flex flex-wrap gap-2">
          {d.status !== 'active' && (
            <Button size="sm" onClick={() => act('verify')} disabled={!!busy}>
              {busy === 'verify' ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
              Check now
            </Button>
          )}
          {d.status === 'active' && !d.is_primary && (
            <Button size="sm" variant="outline" onClick={() => act('primary')} disabled={!!busy}>
              {busy === 'primary' ? <Spinner data-icon="inline-start" /> : <StarIcon data-icon="inline-start" />}
              Make primary
            </Button>
          )}
          <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setRemoving(true)} disabled={!!busy}>
            <Trash2Icon data-icon="inline-start" />
            Remove
          </Button>
        </CardFooter>
      )}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Remove ${d.hostname}?`}
        description={
          d.is_primary
            ? 'This is your primary domain. It stops serving your website immediately and the hostname is released.'
            : 'It stops serving your website immediately and the hostname is released.'
        }
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          await run(() => removeDomain(d))
          toast.success(`${d.hostname} removed`)
        }}
      />
    </Card>
  )
}

function CopyValue({ value, what }: { value: string; what: string }) {
  return (
    <span className="flex items-center gap-1">
      <code className="break-all text-xs">{value}</code>
      <Button size="icon-xs" variant="ghost" aria-label={`Copy ${what.toLowerCase()}`} onClick={() => copy(value, what)}>
        <CopyIcon />
      </Button>
    </span>
  )
}

function AddDomainDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { run } = useTenantWrite()
  const [hostname, setHostname] = useState('')
  const [primary, setPrimary] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setHostname('')
    setPrimary(false)
    setError(null)
  }, [open])

  const host = hostname.trim().toLowerCase()
  const valid = isHostname(host)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const d = await run(() => addDomain({ hostname: host, ...(primary ? { primary: true } : {}) }))
      toast.success(`${d.hostname} added. Create its DNS records next.`)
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
          <DialogTitle>Add custom domain</DialogTitle>
          <DialogDescription>The domain stays pending until ownership, routing and the HTTPS certificate are confirmed.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="domain-host">Domain</FieldLabel>
            <Input id="domain-host" placeholder="www.example.com" value={hostname} onChange={(e) => setHostname(e.target.value)} aria-invalid={!!host && !valid} autoComplete="off" />
            <FieldDescription>Without https:// or a path.</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Switch id="domain-primary" checked={primary} onCheckedChange={setPrimary} />
            <FieldLabel htmlFor="domain-primary">Make it the primary domain once it is live</FieldLabel>
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Add domain
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
