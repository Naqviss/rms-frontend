'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircleIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { AuthLayout, PasswordField } from '@/components/auth/auth-layout'
import { useAuthStore } from '@/stores/auth-store'
import { ApiError, errorMessage } from '@/services/api/client'
import { acceptOwnerInvitation, passwordProblem } from '@/services/api/modules/account'

/**
 * Owner invitation from a platform-created restaurant: the emailed link carries a single-use
 * token; choosing the password activates the owner and signs them in. Unknown, used, expired and
 * withdrawn tokens are refused alike, and the server decides — the page never judges expiry.
 */
function AcceptInvitation() {
  const router = useRouter()
  const adopt = useAuthStore((s) => s.adopt)
  const [token, setToken] = useState<string | null>(null)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dead, setDead] = useState(false)

  // The token is read from the fragment or query and removed from the address bar at once,
  // so it is not kept in history or sent onward as a referrer.
  useEffect(() => {
    const url = new URL(window.location.href)
    const fromHash = new URLSearchParams(url.hash.slice(1)).get('token')
    setToken(fromHash ?? url.searchParams.get('token'))
    window.history.replaceState(null, '', url.pathname)
  }, [])

  const submit = async () => {
    if (!token || busy) return
    setBusy(true)
    setError(null)
    try {
      await acceptOwnerInvitation(token, pw)
      await adopt()
      toast.success('Your workspace is ready.')
      router.replace('/dashboard')
    } catch (err) {
      setError(errorMessage(err))
      if (err instanceof ApiError && err.code === 'INVITATION_INVALID') setDead(true)
      setBusy(false)
    }
  }

  if (token === null) return <Spinner className="mx-auto size-6 text-muted-foreground" />
  if (!token || dead) {
    return (
      <Alert variant="destructive">
        <AlertCircleIcon />
        <AlertTitle>This invitation cannot be used</AlertTitle>
        <AlertDescription>
          {error ?? 'The link is incomplete.'} If you already set your password,{' '}
          <Link href="/login?as=tenant_admin" className="underline">
            sign in
          </Link>
          .
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <FieldGroup>
        <PasswordField id="pw" label="Choose a password" value={pw} onChange={setPw} autoComplete="new-password" showPolicy />
        <PasswordField id="pw2" label="Repeat password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        {pw2 && pw2 !== pw && <p className="text-sm text-destructive">The passwords do not match.</p>}
      </FieldGroup>
      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button size="lg" disabled={busy || !!passwordProblem(pw) || pw !== pw2} onClick={submit}>
        {busy && <Spinner data-icon="inline-start" />}
        Accept and sign in
      </Button>
    </div>
  )
}

export default function InvitePage() {
  return (
    <AuthLayout title="Accept your invitation" hint="You’ve been invited to manage a Soqive workspace as its owner. Choose a password to finish setting up your account.">
      <Suspense fallback={<Spinner className="mx-auto size-6 text-muted-foreground" />}>
        <AcceptInvitation />
      </Suspense>
    </AuthLayout>
  )
}
