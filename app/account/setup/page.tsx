'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircleIcon, ArrowLeftIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ACCOUNT_TYPES, AuthLayout, CodeField, PasswordField, rememberedTenant, rememberTenantSlug, useCooldown } from '@/components/auth/auth-layout'
import { homeScreen, useAuthStore } from '@/stores/auth-store'
import type { AccountType } from '@/services/api/auth'
import { ApiError, errorMessage } from '@/services/api/client'
import { isContact, needsTenant, passwordProblem, requestOtp, setPassword, verifyOtp, type OtpPurpose } from '@/services/api/modules/account'

type Step = 'identify' | 'code' | 'password'

const isAccountType = (v: string | null): v is AccountType => ACCOUNT_TYPES.some((a) => a.value === v)

/**
 * First-time account setup and password recovery share one flow: request a code → verify it for
 * a ten-minute one-time proof → choose a password, which signs the account in. The answer to the
 * code request never reveals whether an account exists.
 */
function SetupFlow() {
  const router = useRouter()
  const params = useSearchParams()
  const adopt = useAuthStore((s) => s.adopt)
  const [purpose, setPurpose] = useState<OtpPurpose>(params.get('purpose') === 'account_setup' ? 'account_setup' : 'password_reset')
  const [accountType, setAccountType] = useState<AccountType>(isAccountType(params.get('as')) ? (params.get('as') as AccountType) : 'tenant_admin')
  const [tenant, setTenant] = useState(params.get('tenant') ?? '')
  const [contact, setContact] = useState(params.get('contact') ?? '')
  const [step, setStep] = useState<Step>('identify')
  const [challengeId, setChallengeId] = useState('')
  const [code, setCode] = useState('')
  const [proof, setProof] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cooldown = useCooldown()

  useEffect(() => {
    if (!params.get('tenant')) setTenant(rememberedTenant())
  }, [params])

  const who = { accountType, tenant }
  const tenantNeeded = needsTenant(accountType)

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.retryAfter) cooldown.start(err.retryAfter)
    setError(errorMessage(err))
  }

  const sendCode = async () => {
    setBusy(true)
    setError(null)
    try {
      const c = await requestOtp({ ...who, contact, purpose })
      setChallengeId(c.challenge_id)
      setCode('')
      setStep('code')
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const checkCode = async () => {
    setBusy(true)
    setError(null)
    try {
      const p = await verifyOtp({ ...who, challengeId, code })
      setProof(p.proof)
      setStep('password')
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const finish = async () => {
    // Double submit guard: the proof is single-use.
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await setPassword({ ...who, proof, password: pw, contact })
      if (tenantNeeded) rememberTenantSlug(tenant)
      await adopt()
      toast.success(purpose === 'password_reset' ? 'Password changed. Other sessions were signed out.' : 'Your account is ready')
      router.replace(homeScreen())
    } catch (err) {
      fail(err)
      // An expired or spent proof cannot be retried: start again with a new code.
      if (err instanceof ApiError && err.code === 'AUTH_PROOF_INVALID') setStep('identify')
      setBusy(false)
    }
  }

  const pwProblem = passwordProblem(pw)

  return (
    <div className="flex flex-col gap-5">
      {step === 'identify' && (
        <>
          <Tabs value={purpose} onValueChange={(v) => setPurpose(v as OtpPurpose)}>
            <TabsList className="w-full">
              <TabsTrigger value="password_reset" className="flex-1">
                Reset password
              </TabsTrigger>
              <TabsTrigger value="account_setup" className="flex-1">
                First-time setup
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <FieldGroup>
            <Field>
              <FieldLabel>Account</FieldLabel>
              <Tabs value={accountType} onValueChange={(v) => setAccountType(v as AccountType)}>
                <TabsList className="w-full">
                  {ACCOUNT_TYPES.map((a) => (
                    <TabsTrigger key={a.value} value={a.value} className="flex-1">
                      {a.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </Field>
            {tenantNeeded && (
              <Field>
                <FieldLabel htmlFor="tenant">Workspace address</FieldLabel>
                <Input id="tenant" placeholder="your-business" value={tenant} onChange={(e) => setTenant(e.target.value)} />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="contact">Email or phone</FieldLabel>
              <Input id="contact" autoComplete="username" value={contact} onChange={(e) => setContact(e.target.value)} />
              <FieldDescription>Phone numbers in international format, e.g. +923001234567.</FieldDescription>
            </Field>
          </FieldGroup>
        </>
      )}

      {step === 'code' && (
        <CodeField value={code} onChange={setCode} sentTo={contact} onResend={sendCode} resendLeft={cooldown.left} resending={busy} />
      )}

      {step === 'password' && (
        <FieldGroup>
          <PasswordField id="new-password" label="New password" value={pw} onChange={setPw} autoComplete="new-password" showPolicy />
          <PasswordField id="confirm-password" label="Repeat password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          {pw2 && pw2 !== pw && <p className="text-sm text-destructive">The passwords do not match.</p>}
        </FieldGroup>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === 'identify' && (
        <Button size="lg" disabled={busy || cooldown.left > 0 || !isContact(contact) || (tenantNeeded && !tenant.trim())} onClick={sendCode}>
          {busy && <Spinner data-icon="inline-start" />}
          Send code
        </Button>
      )}
      {step === 'code' && (
        <>
          <Button size="lg" disabled={busy || code.length < 4} onClick={checkCode}>
            {busy && <Spinner data-icon="inline-start" />}
            Verify
          </Button>
          <Button variant="ghost" onClick={() => setStep('identify')} disabled={busy}>
            <ArrowLeftIcon data-icon="inline-start" />
            Change details
          </Button>
        </>
      )}
      {step === 'password' && (
        <Button size="lg" disabled={busy || !!pwProblem || pw !== pw2} onClick={finish}>
          {busy && <Spinner data-icon="inline-start" />}
          {purpose === 'password_reset' ? 'Change password and sign in' : 'Set password and sign in'}
        </Button>
      )}
      <Link href="/login" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </div>
  )
}

export default function AccountSetupPage() {
  return (
    <AuthLayout title="Set up or recover your account" hint="We will send a one-time code to your email or phone.">
      <Suspense fallback={<Spinner className="mx-auto size-6 text-muted-foreground" />}>
        <SetupFlow />
      </Suspense>
    </AuthLayout>
  )
}
