'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircleIcon, ArrowLeftIcon, CheckCircle2Icon, Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSet, FieldLegend } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { OptionSelect } from '@/components/common/option-select'
import { AuthLayout, CodeField, PasswordField, rememberTenantSlug, useCooldown } from '@/components/auth/auth-layout'
import { useAuthStore } from '@/stores/auth-store'
import { ApiError, errorMessage, NetworkError, operationId } from '@/services/api/client'
import { onboard, onboardingOtp, onboardingVerify, passwordProblem, slugAvailability } from '@/services/api/modules/account'
import type { OnboardTenantDto, SlugAvailabilityResponseDto } from '@/services/api/generated/schemas'

type Step = 'email' | 'code' | 'details' | 'provisioning' | 'existing'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LOCALES: { value: OnboardTenantDto['tenant']['default_locale']; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'Urdu' },
  { value: 'ar', label: 'Arabic' },
  { value: 'it', label: 'Italian' },
  { value: 'nl', label: 'Dutch' },
]
const SLUG_REASON: Record<NonNullable<SlugAvailabilityResponseDto['reason']>, string> = {
  invalid: 'Use lowercase letters, digits and hyphens.',
  reserved: 'That address is reserved.',
  taken: 'That address is already taken.',
}

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi'
  } catch {
    return 'Asia/Karachi'
  }
}

/**
 * Self-service restaurant onboarding: verify the owner email (code bound to a client-generated
 * tenant id) → restaurant, first branch and owner password → the server provisions the tenant
 * and returns the owner's first session.
 *
 * Provisioning can take tens of seconds. The request body is frozen at the first attempt and
 * repeated unchanged on retry: the server returns the same tenant for the same tenant id and
 * proof, so a lost response never creates a second restaurant or changes the chosen password.
 */
export default function SignupPage() {
  const router = useRouter()
  const adopt = useAuthStore((s) => s.adopt)
  const tenantId = useRef('')
  const frozen = useRef<OnboardTenantDto | null>(null)
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [challengeId, setChallengeId] = useState('')
  const [code, setCode] = useState('')
  const [proof, setProof] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryable, setRetryable] = useState(false)
  const cooldown = useCooldown()

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugCheck, setSlugCheck] = useState<SlugAvailabilityResponseDto | null>(null)
  const [country, setCountry] = useState('PK')
  const [currency, setCurrency] = useState('PKR')
  const [timezone, setTimezone] = useState('Asia/Karachi')
  const [locale, setLocale] = useState<OnboardTenantDto['tenant']['default_locale']>('en')
  const [branchName, setBranchName] = useState('Main branch')
  const [city, setCity] = useState('')
  const [phone, setPhone] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')

  useEffect(() => {
    tenantId.current = operationId()
    setTimezone(browserZone())
  }, [])

  // Availability is advisory; the server re-checks when the tenant is created.
  useEffect(() => {
    const s = slug.trim()
    if (!s) return setSlugCheck(null)
    const id = window.setTimeout(() => {
      slugAvailability(s)
        .then(setSlugCheck)
        .catch(() => setSlugCheck(null))
    }, 400)
    return () => window.clearTimeout(id)
  }, [slug])

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.retryAfter) cooldown.start(err.retryAfter)
    setError(errorMessage(err))
  }

  const sendCode = async () => {
    setBusy(true)
    setError(null)
    try {
      const c = await onboardingOtp({ tenant_id: tenantId.current, email: email.trim().toLowerCase() })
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
      const p = await onboardingVerify({ tenant_id: tenantId.current, challenge_id: challengeId, code: code.trim() })
      setProof(p.proof)
      setStep('details')
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    if (busy) return
    frozen.current ??= {
      tenant_id: tenantId.current,
      proof,
      password: pw,
      ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
      owner_display_name: ownerName.trim(),
      tenant: {
        display_name: name.trim(),
        country_code: country.trim().toUpperCase(),
        default_currency: currency.trim().toUpperCase(),
        default_timezone: timezone.trim(),
        default_locale: locale,
        contact_email: email.trim().toLowerCase(),
        ...(phone.trim() ? { contact_phone: phone.trim() } : {}),
      },
      branch: { name: branchName.trim(), ...(city.trim() ? { city: city.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) },
    }
    setBusy(true)
    setError(null)
    setRetryable(false)
    setStep('provisioning')
    try {
      const res = await onboard(frozen.current, email.trim().toLowerCase())
      rememberTenantSlug(res.tenant.slug ?? '')
      if (res.session) {
        await adopt()
        toast.success(`${res.tenant.display_name} is ready`)
        router.replace('/dashboard')
      } else {
        setStep('existing')
      }
    } catch (err) {
      setError(errorMessage(err))
      const sameBodyRetry =
        err instanceof NetworkError || (err instanceof ApiError && ['TENANT_PROVISIONING_FAILED', 'SERVICE_UNAVAILABLE', 'INTERNAL_ERROR'].includes(err.code)) || (err instanceof ApiError && err.status >= 500)
      if (sameBodyRetry) {
        setRetryable(true)
      } else {
        // Fixable input (taken address, validation): unfreeze so the form can change.
        frozen.current = null
        if (err instanceof ApiError && err.code === 'AUTH_PROOF_INVALID') {
          tenantId.current = operationId()
          setStep('email')
        } else {
          setStep('details')
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const detailsValid =
    name.trim() && branchName.trim() && ownerName.trim() && /^[A-Za-z]{2}$/.test(country.trim()) && /^[A-Za-z]{3}$/.test(currency.trim()) && timezone.trim() && !passwordProblem(pw) && pw === pw2 && slugCheck?.available !== false

  return (
    <AuthLayout title="Create a workspace" hint="Set up Soqive for your restaurant or shop. Your free trial starts when setup is complete." wide={step === 'details'}>
      <div className="flex flex-col gap-5">
        {step === 'email' && (
          <Field>
            <FieldLabel htmlFor="owner-email">Your email</FieldLabel>
            <Input id="owner-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            <FieldDescription>Use the email address you want to sign in with as the owner.</FieldDescription>
          </Field>
        )}

        {step === 'code' && <CodeField value={code} onChange={setCode} sentTo={email} onResend={sendCode} resendLeft={cooldown.left} resending={busy} />}

        {step === 'details' && (
          <FieldGroup>
            <FieldSet>
              <FieldLegend>Business details</FieldLegend>
              <Field>
                <FieldLabel htmlFor="r-name">Business name</FieldLabel>
                <Input id="r-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field data-invalid={slugCheck?.available === false ? true : undefined}>
                <FieldLabel htmlFor="r-slug">Workspace address</FieldLabel>
                <Input id="r-slug" placeholder="Based on your business name" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
                <FieldDescription className={slugCheck?.available === false ? 'text-destructive' : undefined}>
                  {slugCheck
                    ? slugCheck.available
                      ? `"${slugCheck.slug}" is available. Staff use it to sign in.`
                      : SLUG_REASON[slugCheck.reason ?? 'invalid']
                    : 'Staff use this address to sign in. Use lowercase letters, numbers and hyphens.'}
                </FieldDescription>
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field>
                  <FieldLabel htmlFor="r-country">Country</FieldLabel>
                  <Input id="r-country" maxLength={2} value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="r-currency">Currency</FieldLabel>
                  <Input id="r-currency" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="r-locale">Language</FieldLabel>
                  <OptionSelect id="r-locale" value={locale} onValueChange={(v) => setLocale(v as typeof locale)} options={LOCALES} />
                </Field>
              </div>
              <FieldDescription>The currency cannot be changed after sign-up.</FieldDescription>
              <Field>
                <FieldLabel htmlFor="r-tz">Time zone</FieldLabel>
                <Input id="r-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </Field>
            </FieldSet>
            <FieldSet>
              <FieldLegend>First branch</FieldLegend>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="b-name">Branch name</FieldLabel>
                  <Input id="b-name" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="b-city">City</FieldLabel>
                  <Input id="b-city" value={city} onChange={(e) => setCity(e.target.value)} />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="b-phone">Phone</FieldLabel>
                <Input id="b-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
            </FieldSet>
            <FieldSet>
              <FieldLegend>Owner</FieldLegend>
              <Field>
                <FieldLabel htmlFor="o-name">Your name</FieldLabel>
                <Input id="o-name" autoComplete="name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
              </Field>
              <PasswordField id="o-pw" label="Password" value={pw} onChange={setPw} autoComplete="new-password" showPolicy />
              <PasswordField id="o-pw2" label="Repeat password" value={pw2} onChange={setPw2} autoComplete="new-password" />
              {pw2 && pw2 !== pw && <p className="text-sm text-destructive">The passwords do not match.</p>}
            </FieldSet>
          </FieldGroup>
        )}

        {step === 'provisioning' && (
          <div className="flex flex-col items-center gap-3 py-6 text-center" role="status" aria-live="polite">
            {busy ? <Loader2Icon className="size-8 animate-spin text-primary" aria-hidden /> : <AlertCircleIcon className="size-8 text-destructive" aria-hidden />}
            <p className="font-medium">{busy ? 'Setting up your workspace…' : 'Setup did not finish'}</p>
            <p className="text-sm text-muted-foreground">
              {busy ? 'This can take a minute. Keep this page open.' : 'You can retry setup using the details you already entered.'}
            </p>
          </div>
        )}

        {step === 'existing' && (
          <Alert>
            <CheckCircle2Icon />
            <AlertTitle>Your workspace is ready</AlertTitle>
            <AlertDescription>An earlier attempt finished setting it up. Sign in with your email and the password you chose.</AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {step === 'email' && (
          <Button size="lg" disabled={busy || cooldown.left > 0 || !EMAIL.test(email.trim())} onClick={sendCode}>
            {busy && <Spinner data-icon="inline-start" />}
            Send code
          </Button>
        )}
        {step === 'code' && (
          <>
            <Button size="lg" disabled={busy || code.length < 4} onClick={checkCode}>
              {busy && <Spinner data-icon="inline-start" />}
              Verify email
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setStep('email')}>
              <ArrowLeftIcon data-icon="inline-start" />
              Change email
            </Button>
          </>
        )}
        {step === 'details' && (
          <Button size="lg" disabled={busy || !detailsValid} onClick={create}>
            Create workspace
          </Button>
        )}
        {step === 'provisioning' && !busy && retryable && (
          <Button size="lg" onClick={create}>
            Retry
          </Button>
        )}
        {step === 'existing' && (
          <Button size="lg" render={<Link href="/login?as=tenant_admin" />} nativeButton={false}>
            Sign in
          </Button>
        )}
        <Link href="/login" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
          Already have an account? Sign in
        </Link>
      </div>
    </AuthLayout>
  )
}
