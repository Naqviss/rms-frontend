'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { EyeIcon, EyeOffIcon, LockIcon, UtensilsCrossedIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'
import { LanguageToggle } from '@/components/shell/topbar-widgets'
import { useT } from '@/lib/i18n/use-t'
import { waitText } from '@/services/api/client'
import { passwordProblem } from '@/services/api/modules/account'
import type { AccountType } from '@/services/api/auth'

/** Split screen used by sign-in, account setup, sign-up and invitations. */
export function AuthLayout({ title, hint, children, wide }: { title: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  const { t } = useT()
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar lg:block">
        <Image src="/food/hero.png" alt="" fill priority className="object-cover opacity-60" sizes="55vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-sidebar via-sidebar/70 to-sidebar/20" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-10 text-sidebar-foreground">
          <Link href="/login" className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
              <UtensilsCrossedIcon className="size-5" aria-hidden />
            </span>
            <span className="text-lg font-semibold">{t('app.name')}</span>
          </Link>
          <div className="max-w-md">
            <p className="text-3xl leading-tight font-semibold text-balance">{t('app.tagline')}</p>
            <p className="mt-3 text-sm text-pretty text-sidebar-foreground/70">{t('auth.pitch')}</p>
          </div>
        </div>
      </aside>

      <main className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2 lg:invisible">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <UtensilsCrossedIcon className="size-4" aria-hidden />
            </span>
            <span className="font-semibold">{t('app.name')}</span>
          </Link>
          <LanguageToggle />
        </div>
        <div className={`mx-auto flex w-full flex-1 flex-col justify-center py-10 ${wide ? 'max-w-lg' : 'max-w-sm'}`}>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {hint && <p className="mt-1 mb-8 text-sm text-muted-foreground">{hint}</p>}
          {!hint && <div className="mb-8" />}
          {children}
        </div>
      </main>
    </div>
  )
}

export const ACCOUNT_TYPES: { value: AccountType; label: string; hint: string }[] = [
  { value: 'tenant_admin', label: 'Owner / admin', hint: 'Restaurant owners and administrators' },
  { value: 'employee', label: 'Staff', hint: 'Managers, cashiers, waiters, kitchen and riders' },
  { value: 'platform_admin', label: 'Platform', hint: 'Platform operators only' },
]

const SLUG_KEY = 'rms:v1:last-tenant'
export function rememberedTenant() {
  try {
    return window.localStorage.getItem(SLUG_KEY) ?? ''
  } catch {
    return ''
  }
}
export function rememberTenantSlug(slug: string) {
  try {
    window.localStorage.setItem(SLUG_KEY, slug.trim().toLowerCase())
  } catch {
    // ignore
  }
}

/** Password with show/hide and the API's policy (12–128 characters, ≤ 72 bytes). */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  showPolicy,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  showPolicy?: boolean
}) {
  const { t } = useT()
  const [shown, setShown] = useState(false)
  const problem = showPolicy && value ? passwordProblem(value) : null
  return (
    <Field data-invalid={problem ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <LockIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" onClick={() => setShown((v) => !v)} aria-label={shown ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={shown}>
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {showPolicy && <FieldDescription className={problem ? 'text-destructive' : undefined}>{problem ?? 'At least 12 characters.'}</FieldDescription>}
    </Field>
  )
}

/** Counts down a server-provided wait (resend cooldown, 429 Retry-After). */
export function useCooldown() {
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until <= now) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [until, now])
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  return { left, start: (seconds: number) => (setNow(Date.now()), setUntil(Date.now() + seconds * 1000)) }
}

/** Six-digit code entry with resend (cooldown from the server when it gives one). */
export function CodeField({
  value,
  onChange,
  sentTo,
  onResend,
  resendLeft,
  resending,
}: {
  value: string
  onChange: (v: string) => void
  sentTo: string
  onResend: () => void
  resendLeft: number
  resending: boolean
}) {
  return (
    <Field>
      <FieldLabel htmlFor="otp-code">Verification code</FieldLabel>
      <Input
        id="otp-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={10}
        className="text-center text-lg tracking-[0.4em] tabular-nums"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\s/g, ''))}
      />
      <FieldDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>If an account can use {sentTo}, a code was sent there.</span>
        <Button type="button" variant="link" size="sm" className="h-auto p-0" disabled={resendLeft > 0 || resending} onClick={onResend}>
          {resending && <Spinner data-icon="inline-start" />}
          {resendLeft > 0 ? `Resend in ${waitText(resendLeft)}` : 'Resend code'}
        </Button>
      </FieldDescription>
    </Field>
  )
}
