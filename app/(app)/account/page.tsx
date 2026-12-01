'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOutIcon, MailIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { PageHeader } from '@/components/common/page-header'
import { CodeField, useCooldown } from '@/components/auth/auth-layout'
import { useAuthStore } from '@/stores/auth-store'
import { getSession } from '@/services/api/auth'
import { ApiError, errorMessage, markReported } from '@/services/api/client'
import { confirmContactChange, isContact, requestContactChange } from '@/services/api/modules/account'
import { useSession } from '@/services/api/session'

const TYPE_LABEL = { platform_admin: 'Platform operator', tenant_admin: 'Restaurant owner / admin', employee: 'Staff', customer: 'Customer' } as const

/** Own account: sign-in contact (changed with a code sent to the new address) and sessions. */
export default function AccountPage() {
  const router = useRouter()
  const me = useSession((s) => s.me)
  const tenant = useSession((s) => s.tenant)
  const logoutEverywhere = useAuthStore((s) => s.logoutEverywhere)
  const session = getSession()
  const [changing, setChanging] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)

  return (
    <>
      <PageHeader title="Account & security" description="How you sign in, and where you are signed in." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sign-in</CardTitle>
            <CardDescription>{session ? TYPE_LABEL[session.account.account_type] : ''}{tenant ? ` · ${tenant.display_name}` : ''}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <dl className="grid grid-cols-[8rem_1fr] gap-y-2">
              <dt className="text-muted-foreground">Name</dt>
              <dd>{me?.display_name || '—'}</dd>
              <dt className="text-muted-foreground">Email</dt>
              <dd>{me?.email || '—'}</dd>
              <dt className="text-muted-foreground">Signed in with</dt>
              <dd>{session?.contact || '—'}</dd>
            </dl>
            <Button variant="outline" className="w-fit" onClick={() => setChanging(true)}>
              <MailIcon data-icon="inline-start" />
              Change email or phone
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sessions</CardTitle>
            <CardDescription>Signing out everywhere ends every session of this account, on every device, including this one.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" className="text-destructive" onClick={() => setConfirmAll(true)}>
              <LogOutIcon data-icon="inline-start" />
              Sign out everywhere
            </Button>
          </CardContent>
        </Card>
      </div>
      <ContactDialog open={changing} onOpenChange={setChanging} />
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out everywhere?"
        description="Every device signed in to this account will have to sign in again."
        confirmLabel="Sign out everywhere"
        destructive
        onConfirm={async () => {
          try {
            await logoutEverywhere()
          } catch (err) {
            toast.error(errorMessage(err))
            markReported(err)
            throw err
          }
          router.replace('/login')
        }}
      />
    </>
  )
}

function ContactDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [contact, setContact] = useState('')
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cooldown = useCooldown()

  const reset = (o: boolean) => {
    if (!o) {
      setContact('')
      setChallengeId(null)
      setCode('')
      setError(null)
    }
    onOpenChange(o)
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      if (err instanceof ApiError && err.retryAfter) cooldown.start(err.retryAfter)
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const send = () => run(async () => setChallengeId((await requestContactChange(contact)).challenge_id))
  const confirm = () =>
    run(async () => {
      await confirmContactChange(challengeId!, code)
      toast.success('Your sign-in contact was changed. Use it next time you sign in.')
      reset(false)
    })

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change email or phone</DialogTitle>
          <DialogDescription>We send a code to the new address to make sure it is yours.</DialogDescription>
        </DialogHeader>
        {challengeId ? (
          <CodeField value={code} onChange={setCode} sentTo={contact} onResend={send} resendLeft={cooldown.left} resending={busy} />
        ) : (
          <Field>
            <FieldLabel htmlFor="new-contact">New email or phone</FieldLabel>
            <Input id="new-contact" value={contact} onChange={(e) => setContact(e.target.value)} />
            <FieldDescription>Phone numbers in international format, e.g. +923001234567.</FieldDescription>
          </Field>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => reset(false)} disabled={busy}>
            Cancel
          </Button>
          {challengeId ? (
            <Button onClick={confirm} disabled={busy || code.length < 4}>
              {busy && <Spinner data-icon="inline-start" />}
              Confirm
            </Button>
          ) : (
            <Button onClick={send} disabled={busy || cooldown.left > 0 || !isContact(contact)}>
              {busy && <Spinner data-icon="inline-start" />}
              Send code
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
