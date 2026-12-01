'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { AlertCircleIcon, ArrowLeftIcon, LogOutIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StatusBadge } from '@/components/common/status-badge'
import { CodeField, PasswordField, useCooldown } from '@/components/auth/auth-layout'
import { getSession, onSessionChange, signOut } from '@/services/api/auth'
import { ApiError, errorMessage, isVersionConflict } from '@/services/api/client'
import { isContact, login, passwordProblem, requestOtp, setPassword, verifyOtp, type OtpPurpose } from '@/services/api/modules/account'
import { ENTRY_LABEL, enrolLoyalty, myLoyalty, myLoyaltyEntries, myOrders, myProfile, updateMyProfile, type CustomerSelf } from '@/services/api/modules/loyalty'
import { formatDateTime, formatMoney, formatNumber } from '@/lib/utils/format'

/** Keeps the customer realm's session in React state (sign-in, refresh, revocation). */
function useCustomerSession() {
  const [session, setSession] = useState(() => (typeof window === 'undefined' ? null : getSession('customer')))
  useEffect(() => {
    setSession(getSession('customer'))
    const off = onSessionChange((realm) => realm === 'customer' && setSession(getSession('customer')))
    return () => {
      off()
    }
  }, [])
  return session
}

/**
 * Customer portal of one restaurant's website (Phase 4I): sign in or create an account, then
 * profile, own orders and loyalty points. Customer sessions are separate from staff sessions.
 */
function Portal() {
  const [tenant, setTenant] = useState<string | null | undefined>(undefined)
  const session = useCustomerSession()

  useEffect(() => {
    setTenant(new URLSearchParams(window.location.search).get('tenant'))
  }, [])

  if (tenant === undefined) return <Skeleton className="h-96" />
  if (!tenant) {
    return (
      <Alert variant="destructive">
        <AlertCircleIcon />
        <AlertDescription>Open this page from the restaurant&apos;s website (the link includes ?tenant=…).</AlertDescription>
      </Alert>
    )
  }
  const back = `/store?tenant=${encodeURIComponent(tenant)}`
  // A session from another restaurant's site is not used here.
  const own = session && session.account.account_type === 'customer' && session.account.tenant_id === tenant ? session : null

  return (
    <div className="flex flex-col gap-6">
      <Link href={back} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to the restaurant
      </Link>
      {own ? <SignedIn /> : <SignInOrRegister tenant={tenant} otherSession={!!session && !own} />}
    </div>
  )
}

function SignInOrRegister({ tenant, otherSession }: { tenant: string; otherSession: boolean }) {
  const [mode, setMode] = useState<'signin' | OtpPurpose>('signin')
  const [contact, setContact] = useState('')
  const [password, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [proof, setProof] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cooldown = useCooldown()
  const who = { accountType: 'customer' as const, tenant }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      if (err instanceof ApiError && err.retryAfter) cooldown.start(err.retryAfter)
      if (err instanceof ApiError && err.code === 'AUTH_PROOF_INVALID') {
        setProof(null)
        setChallengeId(null)
      }
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (m: typeof mode) => {
    setMode(m)
    setChallengeId(null)
    setProof(null)
    setCode('')
    setError(null)
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>{mode === 'signin' ? 'Sign in' : mode === 'account_setup' ? 'Create your account' : 'Reset your password'}</CardTitle>
        <CardDescription>Your account is for this restaurant only.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {otherSession && <p className="text-sm text-muted-foreground">You are signed in at another restaurant. Signing in here replaces that session.</p>}
        {!challengeId && !proof && (
          <Field>
            <FieldLabel htmlFor="c-contact">Email or phone</FieldLabel>
            <Input id="c-contact" autoComplete="username" value={contact} onChange={(e) => setContact(e.target.value)} />
            <FieldDescription>Phone numbers in international format, e.g. +923001234567.</FieldDescription>
          </Field>
        )}
        {mode === 'signin' && <PasswordField id="c-pw" label="Password" value={password} onChange={setPw} autoComplete="current-password" />}
        {mode !== 'signin' && challengeId && !proof && (
          <CodeField value={code} onChange={setCode} sentTo={contact} resendLeft={cooldown.left} resending={busy} onResend={() => run(async () => setChallengeId((await requestOtp({ ...who, contact, purpose: mode })).challenge_id))} />
        )}
        {mode !== 'signin' && proof && (
          <FieldGroup>
            <PasswordField id="c-new" label="New password" value={password} onChange={setPw} autoComplete="new-password" showPolicy />
            <PasswordField id="c-new2" label="Repeat password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          </FieldGroup>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {mode === 'signin' ? (
          <Button disabled={busy || !isContact(contact) || !password} onClick={() => run(async () => void (await login({ ...who, contact, password })))}>
            {busy && <Spinner data-icon="inline-start" />}
            Sign in
          </Button>
        ) : !challengeId && !proof ? (
          <Button
            disabled={busy || cooldown.left > 0 || !isContact(contact)}
            onClick={() => run(async () => setChallengeId((await requestOtp({ ...who, contact, purpose: mode })).challenge_id))}
          >
            {busy && <Spinner data-icon="inline-start" />}
            Send code
          </Button>
        ) : !proof ? (
          <Button disabled={busy || code.length < 4} onClick={() => run(async () => setProof((await verifyOtp({ ...who, challengeId: challengeId!, code })).proof))}>
            {busy && <Spinner data-icon="inline-start" />}
            Verify
          </Button>
        ) : (
          <Button
            disabled={busy || !!passwordProblem(password) || password !== pw2}
            onClick={() =>
              run(async () => {
                await setPassword({ ...who, proof, password, contact })
                toast.success('You are signed in')
              })
            }
          >
            {busy && <Spinner data-icon="inline-start" />}
            Save password and sign in
          </Button>
        )}

        <div className="flex flex-col items-center gap-1 text-sm">
          {mode !== 'signin' && (
            <button type="button" className="text-muted-foreground hover:underline" onClick={() => switchMode('signin')}>
              I have a password
            </button>
          )}
          {mode !== 'account_setup' && (
            <button type="button" className="text-muted-foreground hover:underline" onClick={() => switchMode('account_setup')}>
              New here? Create an account
            </button>
          )}
          {mode !== 'password_reset' && (
            <button type="button" className="text-muted-foreground hover:underline" onClick={() => switchMode('password_reset')}>
              Forgot your password?
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

const quiet = { revalidateOnFocus: false, onError: () => undefined }

function SignedIn() {
  const session = getSession('customer')
  const key = session?.account.id ?? 'customer'
  const profile = useSWR(`me-customer:${key}`, myProfile, quiet)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{profile.data ? `Hi, ${profile.data.display_name}` : 'Your account'}</h1>
          <p className="text-sm text-muted-foreground">{session?.contact}</p>
        </div>
        <Button variant="outline" onClick={() => void signOut('customer')}>
          <LogOutIcon data-icon="inline-start" />
          Sign out
        </Button>
      </div>
      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="loyalty">Points</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>
        <TabsContent value="orders">
          <Orders cacheKey={key} />
        </TabsContent>
        <TabsContent value="loyalty">
          <Loyalty cacheKey={key} />
        </TabsContent>
        <TabsContent value="profile">
          {profile.error ? <p className="text-sm text-destructive">{errorMessage(profile.error)}</p> : profile.data ? <Profile profile={profile.data} onSaved={(p) => profile.mutate(p, { revalidate: false })} onReload={() => profile.mutate()} /> : <Skeleton className="h-40" />}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Orders({ cacheKey }: { cacheKey: string }) {
  const { data, error, isLoading } = useSWR(`my-orders:${cacheKey}`, myOrders, quiet)
  if (isLoading) return <Skeleton className="h-40" />
  if (error) return <p className="text-sm text-destructive">{errorMessage(error)}</p>
  if (!data?.length) return <p className="py-8 text-center text-sm text-muted-foreground">No orders yet.</p>
  return (
    <ul className="flex flex-col gap-3">
      {data.map((o) => (
        <li key={o.id}>
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 text-base">
                <span>Order {o.number}</span>
                <StatusBadge status={o.status} />
              </CardTitle>
              <CardDescription>{formatDateTime(o.placed_at ?? o.created_at)}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-sm">
              {o.lines
                .filter((l) => !l.voided)
                .map((l) => (
                  <div key={l.id} className="flex justify-between gap-2">
                    <span>
                      {l.quantity} x {[l.name, l.variant_name].filter(Boolean).join(' · ')}
                    </span>
                    <span className="tabular-nums">{formatMoney(l.line_total_minor, o.currency)}</span>
                  </div>
                ))}
              <div className="mt-1 flex justify-between border-t pt-2 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(o.total_minor, o.currency)}</span>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}

function Loyalty({ cacheKey }: { cacheKey: string }) {
  const summary = useSWR(`my-loyalty:${cacheKey}`, myLoyalty, quiet)
  const [currency, setCurrency] = useState<string | null>(null)
  const shown = currency ?? summary.data?.accounts[0]?.currency ?? null
  const entries = useSWR(shown ? `my-loyalty-entries:${cacheKey}:${shown}` : null, () => myLoyaltyEntries(shown!), quiet)
  const [joining, setJoining] = useState(false)

  if (summary.isLoading) return <Skeleton className="h-40" />
  if (summary.error) return <p className="text-sm text-destructive">{errorMessage(summary.error)}</p>
  const accounts = summary.data?.accounts ?? []

  const join = async () => {
    setJoining(true)
    try {
      await summary.mutate(await enrolLoyalty(), { revalidate: false })
      toast.success('You have joined the loyalty program')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setJoining(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!accounts.length ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Earn points on every order</CardTitle>
            <CardDescription>Join the restaurant&apos;s loyalty program. Your points appear here once you earn them.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={join} disabled={joining}>
              {joining && <Spinner data-icon="inline-start" />}
              Join
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {accounts.map((a) => (
            <button key={a.currency} type="button" onClick={() => setCurrency(a.currency)} className={`rounded-lg border p-4 text-left ${a.currency === shown ? 'border-primary' : ''}`}>
              <p className="text-xs text-muted-foreground">{a.currency}</p>
              <p className="text-2xl font-semibold tabular-nums">{formatNumber(a.balance_points)} pts</p>
            </button>
          ))}
        </div>
      )}
      {!!entries.data?.length && (
        <ul className="flex flex-col divide-y text-sm">
          {entries.data.map((e) => (
            <li key={e.id} className="flex items-center justify-between py-2">
              <div>
                <p>{ENTRY_LABEL[e.type]}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(e.occurred_at)}
                  {e.expires_at ? ` · expires ${formatDateTime(e.expires_at)}` : ''}
                </p>
              </div>
              <span className={`tabular-nums font-medium ${e.points < 0 ? 'text-destructive' : 'text-success'}`}>
                {e.points > 0 ? '+' : ''}
                {formatNumber(e.points)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Profile({ profile, onSaved, onReload }: { profile: CustomerSelf; onSaved: (p: CustomerSelf) => void; onReload: () => void }) {
  const [name, setName] = useState(profile.display_name)
  const [consent, setConsent] = useState(profile.marketing_consent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setName(profile.display_name)
    setConsent(profile.marketing_consent)
  }, [profile.version, profile.display_name, profile.marketing_consent])

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onSaved(await updateMyProfile(profile, { display_name: name.trim(), marketing_consent: consent }))
      toast.success('Profile saved')
    } catch (err) {
      setError(isVersionConflict(err) ? 'Your profile changed elsewhere. The latest version has been loaded — check it and save again.' : errorMessage(err))
      if (isVersionConflict(err)) onReload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <Field>
          <FieldLabel htmlFor="p-name">Name</FieldLabel>
          <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field orientation="horizontal">
          <Switch id="p-consent" checked={consent} onCheckedChange={setConsent} />
          <FieldLabel htmlFor="p-consent">Send me offers and news from this restaurant</FieldLabel>
        </Field>
        <p className="text-xs text-muted-foreground">
          {profile.email ?? ''} {profile.phone ?? ''} · You can change this choice at any time.
        </p>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button className="w-fit" onClick={save} disabled={busy || !name.trim()}>
          {busy && <Spinner data-icon="inline-start" />}
          Save
        </Button>
      </CardContent>
    </Card>
  )
}

export default function CustomerAccountPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Portal />
      </Suspense>
    </main>
  )
}
