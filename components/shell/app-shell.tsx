'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LockIcon, MailOpenIcon, MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, ShieldAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { SidebarNav } from '@/components/shell/sidebar-nav'
import { CommandPalette } from '@/components/shell/command-palette'
import {
  BranchSwitcher,
  LanguageToggle,
  NotificationsMenu,
  PlanBadge,
  SyncIndicator,
  UserMenu,
} from '@/components/shell/topbar-widgets'
import { useAccess } from '@/hooks/use-access'
import { useAppStore } from '@/stores/app-store'
import { useAccount, useAuthHydrated, useAuthStore } from '@/stores/auth-store'
import { apiScope, errorMessage, setUnauthenticatedHandler } from '@/services/api/client'
import { acceptMembership } from '@/services/api/modules/account'
import type { MyMembershipResponseDto } from '@/services/api/generated/schemas'
import { hasSession } from '@/services/api/auth'
import { bootstrapSession, useSession } from '@/services/api/session'
import { scopeBranchIds } from '@/services/api/adapter'
import { useT } from '@/lib/i18n/use-t'
import { appNav, flattenNav } from '@/lib/navigation'
import { cn } from '@/lib/utils'

function Brand({ collapsed, mode }: { collapsed?: boolean; mode: 'app' | 'admin' }) {
  const { t } = useT()
  const { home } = useAccount()
  const tenantName = useSession((s) => s.tenant?.display_name ?? '')
  return (
    <Link href={mode === 'admin' ? '/admin/tenants' : home} className="flex items-center gap-2.5 px-4 py-4">
      <Image src="/brand/soqive-mark.svg" alt="" width={36} height={36} className="size-9 shrink-0 rounded-xl shadow-sm" />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold text-sidebar-foreground">{t('app.name')}</span>
          <span className="block text-[11px] text-sidebar-foreground/55">
            {mode === 'admin' ? t('shell.superAdmin') : tenantName}
          </span>
        </span>
      )}
    </Link>
  )
}

function AccessGate({ children, mode }: { children: React.ReactNode; mode: 'app' | 'admin' }) {
  const pathname = usePathname()
  const router = useRouter()
  const { t } = useT()
  const { stateFor } = useAccess()
  const { owner, home } = useAccount()

  const state = useMemo(() => {
    if (mode === 'admin') return 'allowed' as const
    const match = flattenNav(appNav)
      .filter((e) => pathname === e.href || pathname.startsWith(`${e.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0]
    return match ? stateFor(match.item) : ('allowed' as const)
  }, [mode, pathname, stateFor])

  // Staff accounts never see a dead end; send them back to their own screen instead.
  const bounce = state === 'forbidden' && !owner
  useEffect(() => {
    if (bounce) router.replace(home)
  }, [bounce, home, router])

  if (state === 'allowed') return <>{children}</>
  if (bounce) return null

  const locked = state === 'locked'
  return (
    <Empty className="mx-auto mt-16 max-w-md border">
      <EmptyHeader>
        <EmptyMedia variant="icon">{locked ? <LockIcon /> : <ShieldAlertIcon />}</EmptyMedia>
        <EmptyTitle>{locked ? t('shell.locked') : t('shell.restricted')}</EmptyTitle>
        <EmptyDescription>{locked ? t('shell.lockedHint') : t('shell.restrictedHint')}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {locked ? (
          <Button render={<Link href="/subscription" />} nativeButton={false}>
            {t('shell.upgrade')}
          </Button>
        ) : (
          <Button variant="outline" render={<Link href={home} />} nativeButton={false}>
            {t('nav.dashboard')}
          </Button>
        )}
      </EmptyContent>
    </Empty>
  )
}

/** An account whose only memberships are invitations accepts them here (POST /api/me/invitations/{id}/accept). */
function PendingInvitations({ memberships, onSignOut }: { memberships: MyMembershipResponseDto[]; onSignOut: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const accept = async (m: MyMembershipResponseDto) => {
    setBusy(m.membership_id)
    setError(null)
    try {
      await acceptMembership(m.membership_id)
      await bootstrapSession()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <Empty className="max-w-md border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MailOpenIcon />
          </EmptyMedia>
          <EmptyTitle>You have been invited</EmptyTitle>
          <EmptyDescription>Accept an invitation to start working in that restaurant.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex flex-col gap-2">
          {memberships.map((m) => (
            <Button key={m.membership_id} className="w-full" disabled={!!busy} onClick={() => accept(m)}>
              {busy === m.membership_id && <Spinner data-icon="inline-start" />}
              Accept invitation{m.roles.length ? ` as ${[...new Set(m.roles.map((r) => r.role_code.replace(/_/g, ' ')))].join(', ')}` : ''}
            </Button>
          ))}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button variant="outline" className="w-full" onClick={onSignOut}>
            Sign out
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}

/** Sends signed-out visitors to the login screen, remembering where they were headed. */
function AuthGuard({ children, mode }: { children: React.ReactNode; mode: 'app' | 'admin' }) {
  const router = useRouter()
  const pathname = usePathname()
  const hydrated = useAuthHydrated()
  const username = useAuthStore((s) => s.username)
  const { owner, user } = useAccount()
  const branchIds = useAppStore((s) => s.branchIds)
  const setBranches = useAppStore((s) => s.setBranches)

  const logout = useAuthStore((s) => s.logout)
  const sessionStatus = useSession((s) => s.status)
  const sessionError = useSession((s) => s.error)
  const memberships = useSession((s) => s.me?.memberships)
  const invited = useMemo(() => (memberships ?? []).filter((m) => m.status === 'invited'), [memberships])
  // A remembered username without stored tokens is not a session.
  const signedIn = Boolean(username) && hasSession()

  useEffect(() => {
    if (hydrated && !signedIn) router.replace(`/login?next=${encodeURIComponent(pathname)}`)
  }, [hydrated, signedIn, pathname, router])

  // Resolve tenant, branches, permissions and plan once per page load.
  useEffect(() => {
    if (!hydrated || !signedIn) return
    setUnauthenticatedHandler(() => logout())
    if (sessionStatus === 'idle') void bootstrapSession()
  }, [hydrated, signedIn, sessionStatus, logout])

  // A platform operator without a restaurant works in the operator console.
  useEffect(() => {
    if (sessionStatus === 'platform' && mode === 'app') router.replace('/admin/tenants')
  }, [sessionStatus, mode, router])

  // Branch-scoped calls default to the first selected branch.
  useEffect(() => {
    if (sessionStatus === 'ready') apiScope.branchId = scopeBranchIds()[0] ?? null
  }, [branchIds, sessionStatus])

  // Staff only work in the branches they are assigned to.
  // Waits for the session: before it resolves the user has no branches yet. Only writes a real change, because a
  // fresh empty array on every pass re-triggers this effect forever on a direct page load.
  useEffect(() => {
    if (!hydrated || !username || owner || sessionStatus !== 'ready') return
    const allowed = branchIds.filter((id) => user.branchIds.includes(id))
    const next = allowed.length ? allowed : user.branchIds
    if (next.length === branchIds.length && next.every((id, i) => id === branchIds[i])) return
    setBranches(next)
  }, [hydrated, username, owner, user, branchIds, setBranches, sessionStatus])

  if (!hydrated || !signedIn || sessionStatus === 'idle' || sessionStatus === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    )
  }
  if (sessionStatus === 'platform' && mode === 'admin') return <>{children}</>
  if (sessionStatus === 'platform') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    )
  }
  if (sessionStatus === 'no-tenant' && invited.length) return <PendingInvitations memberships={invited} onSignOut={logout} />
  if (sessionStatus !== 'ready') {
    const message = {
      unprovisioned: 'This account is not set up yet. Open the invitation sent to your email, or create a restaurant.',
      'no-tenant': 'Your account is not an active member of any restaurant. Accept a pending invitation or contact your admin.',
      error: sessionError ?? 'Could not load your workspace.',
    }[sessionStatus as 'unprovisioned' | 'no-tenant' | 'error']
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <Empty className="max-w-md border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlertIcon />
            </EmptyMedia>
            <EmptyTitle>Workspace unavailable</EmptyTitle>
            <EmptyDescription>{message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            {sessionStatus === 'error' && <Button onClick={() => void bootstrapSession()}>Retry</Button>}
            <Button variant="outline" onClick={() => logout()}>
              Sign out
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    )
  }
  return <>{children}</>
}

export function AppShell({ children, mode = 'app' }: { children: React.ReactNode; mode?: 'app' | 'admin' }) {
  const { t } = useT()
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const [mobileOpen, setMobileOpen] = useState(false)
  const isCollapsed = collapsed

  return (
    <AuthGuard mode={mode}>
      <div className="min-h-dvh bg-background">
        <aside
          className={cn(
            'fixed inset-y-0 start-0 z-30 hidden flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
            isCollapsed ? 'w-[68px]' : 'w-64',
          )}
        >
          <Brand collapsed={isCollapsed} mode={mode} />
          <SidebarNav mode={mode} collapsed={isCollapsed} />
          <div className="border-t border-sidebar-border p-3">
            <Button
              variant="ghost"
              size={isCollapsed ? 'icon' : 'default'}
              className={cn('w-full text-sidebar-foreground/70 hover:bg-sidebar-accent', !isCollapsed && 'justify-start gap-2')}
              onClick={toggleSidebar}
              aria-label={isCollapsed ? t('shell.expand') : t('shell.collapse')}
            >
              {isCollapsed ? (
                <PanelLeftOpenIcon className="rtl:rotate-180" />
              ) : (
                <>
                  <PanelLeftCloseIcon className="rtl:rotate-180" data-icon="inline-start" />
                  <span className="text-xs">{t('shell.collapse')}</span>
                </>
              )}
            </Button>
          </div>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="flex w-72 flex-col gap-0 bg-sidebar p-0 text-sidebar-foreground">
            <SheetTitle className="sr-only">{t('app.name')}</SheetTitle>
            <Brand mode={mode} />
            <SidebarNav mode={mode} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className={cn('flex min-h-dvh flex-col transition-[padding] duration-200', isCollapsed ? 'lg:ps-[68px]' : 'lg:ps-64')}>
          <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-5">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <MenuIcon />
            </Button>
            {mode === 'app' && <BranchSwitcher />}
            <div className="flex-1" />
            <CommandPalette />
            <div className="flex items-center gap-0.5">
              {mode === 'app' && <SyncIndicator />}
              <LanguageToggle />
              {mode === 'app' && <NotificationsMenu />}
              {mode === 'app' && <PlanBadge />}
              <UserMenu mode={mode} />
            </div>
          </header>
          <main className="flex-1 px-3 py-5 sm:px-6 sm:py-6">
            {/* Pages render their sections as siblings; the column gap spaces header, stats, filters and tables evenly. */}
            <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-4">
              <AccessGate mode={mode}>{children}</AccessGate>
            </div>
          </main>
        </div>
      </div>
    </AuthGuard>
  )
}
