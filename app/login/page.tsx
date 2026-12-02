'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircleIcon, StoreIcon, UserIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ACCOUNT_TYPES, AuthLayout, PasswordField, rememberedTenant, rememberTenantSlug } from '@/components/auth/auth-layout'
import { useT } from '@/lib/i18n/use-t'
import { homeScreen, useAccount, useAuthHydrated, useAuthStore } from '@/stores/auth-store'
import { hasSession, type AccountType } from '@/services/api/auth'
import { errorMessage } from '@/services/api/client'
import { isContact, needsTenant } from '@/services/api/modules/account'
import { useSession } from '@/services/api/session'

/** Only allow in-app paths so `?next=` cannot bounce the user to another site. */
function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login') ? value : null
}

const isAccountType = (v: string | null): v is AccountType => ACCOUNT_TYPES.some((a) => a.value === v)

function LoginForm() {
  const { t } = useT()
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNext(params.get('next'))
  const hydrated = useAuthHydrated()
  const { account } = useAccount()
  const sessionReady = useSession((s) => s.status !== 'idle' && s.status !== 'loading')
  const signedInAs = account && hasSession() && sessionReady ? account : null
  const login = useAuthStore((s) => s.login)

  const [accountType, setAccountType] = useState<AccountType>(() => (isAccountType(params.get('as')) ? (params.get('as') as AccountType) : 'tenant_admin'))
  const [tenant, setTenant] = useState('')
  const [contact, setContact] = useState('')
  const [password, setPassword] = useState('')
  const [errorText, setErrorText] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setTenant(params.get('tenant') ?? rememberedTenant())
  }, [params])

  // Without an explicit `?next=`, every account lands on its own screen.
  useEffect(() => {
    if (hydrated && signedInAs) router.replace(next ?? homeScreen())
  }, [hydrated, signedInAs, next, router])

  const tenantNeeded = needsTenant(accountType)
  const valid = (!tenantNeeded || tenant.trim().length > 0) && isContact(contact) && password.length > 0

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid || submitting) return
    setSubmitting(true)
    setErrorText(null)
    try {
      await login({ accountType, tenant, contact, password })
      if (tenantNeeded) rememberTenantSlug(tenant)
      toast.success(t('auth.signedIn'))
      // The guard on the destination explains workspace problems (no membership, etc.).
      router.replace(next ?? homeScreen())
    } catch (err) {
      setErrorText(errorMessage(err))
      setSubmitting(false)
    }
  }

  const setupHref = (purpose: 'account_setup' | 'password_reset') => {
    const q = new URLSearchParams({ purpose, as: accountType })
    if (tenantNeeded && tenant.trim()) q.set('tenant', tenant.trim())
    if (contact.trim()) q.set('contact', contact.trim())
    return `/account/setup?${q}`
  }

  const invalid = errorText ? true : undefined

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <Tabs value={accountType} onValueChange={(v) => setAccountType(v as AccountType)}>
        <TabsList className="w-full">
          {ACCOUNT_TYPES.map((a) => (
            <TabsTrigger key={a.value} value={a.value} className="flex-1">
              {a.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {errorText && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      )}
      <FieldGroup>
        {tenantNeeded && (
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor="tenant">Workspace address</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <StoreIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                id="tenant"
                name="tenant"
                autoComplete="organization"
                placeholder="your-business"
                value={tenant}
                aria-invalid={invalid}
                onChange={(e) => setTenant(e.target.value)}
              />
            </InputGroup>
            <FieldDescription>Enter the first part of the site address your admin shared, such as your-business.</FieldDescription>
          </Field>
        )}
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="contact">Email or phone</FieldLabel>
          <InputGroup>
            <InputGroupAddon>
              <UserIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              id="contact"
              name="username"
              autoComplete="username"
              autoFocus
              placeholder="name@example.com or +923001234567"
              value={contact}
              aria-invalid={invalid}
              onChange={(e) => setContact(e.target.value)}
            />
          </InputGroup>
        </Field>
        <PasswordField id="password" label={t('auth.password')} value={password} onChange={setPassword} autoComplete="current-password" />
      </FieldGroup>
      <Button type="submit" size="lg" disabled={submitting || !valid}>
        {submitting && <Spinner data-icon="inline-start" />}
        {t('auth.signIn')}
      </Button>
      <div className="flex flex-col items-center gap-2 text-sm">
        <Link href={setupHref('password_reset')} className="text-muted-foreground underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
        <Link href={setupHref('account_setup')} className="text-muted-foreground underline-offset-4 hover:underline">
          First time here? Set up your account
        </Link>
        {accountType === 'tenant_admin' && (
          <p className="text-muted-foreground">
            New to Soqive?{' '}
            <Link href="/signup" className="font-medium text-foreground underline-offset-4 hover:underline">
              Create a workspace
            </Link>
          </p>
        )}
      </div>
    </form>
  )
}

export default function LoginPage() {
  const { t } = useT()
  return (
    <AuthLayout title={t('auth.welcome')} hint={t('auth.welcomeHint')}>
      <Suspense fallback={<Spinner className="mx-auto size-6 text-muted-foreground" />}>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  )
}
