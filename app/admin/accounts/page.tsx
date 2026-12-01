'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, UserPlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DataTable } from '@/components/common/data-table'
import { PageHeader } from '@/components/common/page-header'
import { RowActions, type RowAction } from '@/components/common/row-actions'
import { StatusBadge } from '@/components/common/status-badge'
import { usePlatformAccounts, usePlatformRoles, usePlatformWrite } from '@/hooks/use-platform-console'
import { formatDate } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { useSession } from '@/services/api/session'
import { getSession } from '@/services/api/auth'
import {
  assignPlatformRoles,
  invitePlatformAccount,
  PLATFORM_ROLES,
  setPlatformAccountStatus,
  type PlatformAccount,
  type PlatformRoleCode,
} from '@/services/api/modules/platform-console'
import { AdminGuard } from '../admin-guard'

const ROLE_LABEL: Record<PlatformRoleCode, string> = {
  super_admin: 'Super admin',
  operations_admin: 'Operations admin',
  support_agent: 'Support agent',
  billing_admin: 'Billing admin',
}
const roleLabel = (code: string) => ROLE_LABEL[code as PlatformRoleCode] ?? code

const STATUS_TONE: Record<PlatformAccount['status'], 'success' | 'warning' | 'neutral'> = { active: 'success', invited: 'warning', disabled: 'neutral' }
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const E164 = /^\+[1-9]\d{6,14}$/

export default function PlatformAccountsPage() {
  return (
    <AdminGuard>
      <Accounts />
    </AdminGuard>
  )
}

/**
 * Platform operator accounts (4C). Operators get built-in roles only; the server refuses
 * self-escalation, and this screen also hides role/status changes on your own account.
 */
function Accounts() {
  // A platform session's own account id; a tenant session's user id otherwise.
  const myId = useSession((s) => s.me?.user_id) ?? getSession()?.account.id
  const { data, error, isLoading } = usePlatformAccounts()
  const { run } = usePlatformWrite()
  const [inviting, setInviting] = useState(false)
  const [editingRoles, setEditingRoles] = useState<PlatformAccount | null>(null)
  const [toggling, setToggling] = useState<PlatformAccount | null>(null)

  const columns = useMemo<ColumnDef<PlatformAccount, unknown>[]>(
    () => [
      {
        accessorKey: 'display_name',
        header: 'Name',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium">
              {row.original.display_name}
              {row.original.id === myId && <span className="ml-2 text-xs font-normal text-muted-foreground">(you)</span>}
            </p>
            <p className="text-xs text-muted-foreground">{[row.original.email, row.original.phone].filter(Boolean).join(' · ')}</p>
          </div>
        ),
      },
      {
        id: 'roles',
        accessorFn: (r) => r.roles.join(' '),
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.length ? row.original.roles.map((r) => <Badge key={r} variant="outline">{roleLabel(r)}</Badge>) : <span className="text-muted-foreground">None</span>}
          </div>
        ),
      },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <StatusBadge status={row.original.status} tone={STATUS_TONE[row.original.status]} /> },
      { accessorKey: 'created_at', header: 'Created', cell: ({ row }) => formatDate(row.original.created_at) },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const a = row.original
          if (a.id === myId) return null
          const actions: RowAction[] = [{ label: 'Change roles', onSelect: () => setEditingRoles(a) }]
          if (a.status === 'disabled') actions.push({ label: 'Re-enable account', onSelect: () => setToggling(a) })
          else actions.push({ label: 'Disable account', destructive: true, onSelect: () => setToggling(a) })
          return <RowActions actions={actions} />
        },
      },
    ],
    [myId],
  )

  return (
    <>
      <PageHeader
        title="Platform accounts"
        description="People who operate the platform. Invited operators verify their email and set a password before they can sign in."
        actions={
          <Button onClick={() => setInviting(true)}>
            <UserPlusIcon data-icon="inline-start" />
            Invite operator
          </Button>
        }
      />
      {!!error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load platform accounts</AlertTitle>
          <AlertDescription>{errorMessage(error)}</AlertDescription>
        </Alert>
      )}
      <DataTable columns={columns} data={data} isLoading={isLoading} cardTitle="display_name" exportName="platform-accounts" emptyTitle="No platform accounts" />
      <InviteDialog open={inviting} onOpenChange={setInviting} />
      <RolesDialog account={editingRoles} onClose={() => setEditingRoles(null)} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.status === 'disabled' ? 'Re-enable account?' : 'Disable account?'}
        description={
          toggling?.status === 'disabled'
            ? `${toggling?.display_name} can sign in and use their roles again.`
            : `${toggling?.display_name ?? ''} stops working on their next request. Their roles are kept.`
        }
        confirmLabel={toggling?.status === 'disabled' ? 'Re-enable' : 'Disable'}
        destructive={toggling?.status !== 'disabled'}
        onConfirm={async () => {
          if (!toggling) return
          await run(() => setPlatformAccountStatus(toggling, toggling.status === 'disabled' ? 'active' : 'disabled'))
          toast.success('Account updated')
        }}
      />
    </>
  )
}

function RoleChecklist({ value, onChange, disabled }: { value: PlatformRoleCode[]; onChange: (v: PlatformRoleCode[]) => void; disabled?: boolean }) {
  const { data: roles, isLoading } = usePlatformRoles()
  const permissionsOf = (code: string) => roles?.find((r) => r.code === code)?.permissions ?? []
  if (isLoading) return <Spinner />
  return (
    <ul className="flex flex-col gap-3">
      {PLATFORM_ROLES.map((code) => (
        <li key={code}>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              checked={value.includes(code)}
              disabled={disabled}
              onCheckedChange={(on) => onChange(on ? [...value, code] : value.filter((r) => r !== code))}
            />
            <span className="min-w-0">
              <span className="font-medium">{roleLabel(code)}</span>
              {permissionsOf(code).length > 0 && (
                <span className="mt-0.5 block font-mono text-xs break-words text-muted-foreground">{permissionsOf(code).join(', ')}</span>
              )}
            </span>
          </label>
        </li>
      ))}
    </ul>
  )
}

function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run } = usePlatformWrite()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [roles, setRoles] = useState<PlatformRoleCode[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName('')
    setEmail('')
    setPhone('')
    setRoles([])
    setError(null)
  }, [open])

  const valid = name.trim() && EMAIL.test(email.trim()) && (!phone.trim() || E164.test(phone.trim())) && roles.length > 0

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await run(() => invitePlatformAccount({ name: name.trim(), email: email.trim(), roles, ...(phone.trim() ? { phone: phone.trim() } : {}) }))
      toast.success('Invitation sent')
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
          <DialogTitle>Invite platform operator</DialogTitle>
          <DialogDescription>The account stays pending until the operator verifies their email and sets a password.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="pa-name">Name</FieldLabel>
            <Input id="pa-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pa-email">Email</FieldLabel>
            <Input id="pa-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!email && !EMAIL.test(email.trim())} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pa-phone">Phone (optional)</FieldLabel>
            <Input id="pa-phone" inputMode="tel" placeholder="+923001234567" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!phone && !E164.test(phone.trim())} />
            <FieldDescription>International format, starting with +.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Roles</FieldLabel>
            <RoleChecklist value={roles} onChange={setRoles} disabled={busy} />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Send invitation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RolesDialog({ account, onClose }: { account: PlatformAccount | null; onClose: () => void }) {
  const { run } = usePlatformWrite()
  const [roles, setRoles] = useState<PlatformRoleCode[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!account) return
    setRoles(account.roles)
    setError(null)
  }, [account])

  const unchanged = !!account && roles.length === account.roles.length && roles.every((r) => account.roles.includes(r))

  const submit = async () => {
    if (!account) return
    setBusy(true)
    setError(null)
    try {
      await run(() => assignPlatformRoles(account, roles))
      toast.success('Roles updated')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Roles · {account?.display_name}</DialogTitle>
          <DialogDescription>This replaces every role the operator holds. It applies on their next request.</DialogDescription>
        </DialogHeader>
        <RoleChecklist value={roles} onChange={setRoles} disabled={busy} />
        {roles.length === 0 && <p className="text-sm text-muted-foreground">With no roles the operator can sign in but do nothing.</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={unchanged || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Save roles
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
