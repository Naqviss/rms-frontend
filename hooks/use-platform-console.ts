'use client'

/**
 * SWR hooks for the Phase 4 platform console. Keys carry the signed-in account (not a tenant:
 * a platform operator may have no tenant membership at all) and nothing is fetched unless
 * GET /api/me says the identity is a platform admin.
 *
 * `usePlatformWrite().run` sends once, toasts a failure once (rethrowing so dialogs stay open)
 * and revalidates every console key afterwards, success or not, so a version or status that
 * moved on is reloaded instead of overwritten.
 */
import useSWR, { useSWRConfig, type SWRConfiguration } from 'swr'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { useSession } from '@/services/api/session'
import { getSession } from '@/services/api/auth'
import { errorMessage, markReported, ApiError, NetworkError } from '@/services/api/client'
import * as c from '@/services/api/modules/platform-console'
import { listContactInquiries } from '@/services/api/modules/contact'
import { getTenantSubscription } from '@/services/api/modules/platform-admin'

const PREFIX = 'console'
const quiet: SWRConfiguration = { revalidateOnFocus: false, onError: () => undefined }

function useKey(name: string, ...parts: (string | null | undefined)[]) {
  const userId = useSession((s) => s.me?.user_id) ?? getSession()?.account.id
  const admin = useSession((s) => s.platformAdmin)
  if (!admin || parts.some((p) => p === null || p === undefined)) return null
  return `${PREFIX}:${name}:${userId ?? ''}:${parts.join(':')}`
}

// The session exposes platform access but has no platform-role or permission claim.
export function useContactInquiries(page: number, enabled = true) {
  const key = useKey('contact-inquiries', enabled ? String(page) : null)
  return useSWR(key, () => listContactInquiries(page), {
    shouldRetryOnError: (error) => !(error instanceof ApiError && error.status === 403),
    errorRetryCount: 2,
  })
}

export function usePlatformWrite() {
  const { mutate } = useSWRConfig()
  const refresh = useCallback(
    () => mutate((key) => typeof key === 'string' && key.startsWith(`${PREFIX}:`), undefined, { revalidate: true }),
    [mutate],
  )
  const run = useCallback(
    async <R>(write: () => Promise<R>): Promise<R> => {
      try {
        return await write()
      } catch (err) {
        toast.error(err instanceof NetworkError ? 'Connection lost: the outcome is unknown. Reload before trying again.' : errorMessage(err))
        markReported(err)
        throw err
      } finally {
        void refresh()
      }
    },
    [refresh],
  )
  return { run, refresh }
}

export const usePlatformAccounts = () => useSWR(useKey('accounts'), c.listPlatformAccounts, quiet)
export const usePlatformRoles = () => useSWR(useKey('roles'), c.listPlatformRoles, quiet)

export const useSupportScopes = () => useSWR(useKey('support-scopes'), c.listSupportScopes, quiet)
export const useMySupportRequests = () => useSWR(useKey('support-requests'), c.listMySupportRequests, quiet)

export const useEntitlements = (tenantId: string | null) => useSWR(useKey('entitlements', tenantId), () => c.getEntitlements(tenantId!), quiet)
export const useTenantDomains = (tenantId: string | null) => useSWR(useKey('domains', tenantId), () => c.listTenantDomains(tenantId!), quiet)

/** Operations sources refresh at most once a minute; the page also offers a manual refresh. */
const ops: SWRConfiguration = { ...quiet, refreshInterval: 60_000 }
export const useReadiness = () => useSWR(useKey('ops-ready'), c.getReadiness, ops)
export const useObservability = () => useSWR(useKey('ops-observability'), c.getObservability, ops)
export const useJobDefinitions = () => useSWR(useKey('ops-job-defs'), c.listJobDefinitions, quiet)
export const useJobRuns = () => useSWR(useKey('ops-job-runs'), c.listJobRuns, ops)
export const useMessagingStats = () => useSWR(useKey('ops-messaging'), c.getMessagingStats, ops)
export const useDeadLetters = (status: 'open' | 'resolved') => useSWR(useKey('ops-dead-letters', status), () => c.listDeadLetters(status), ops)

export const useTenantSubscription = (tenantId: string | null) =>
  useSWR(useKey('subscription', tenantId), () => getTenantSubscription(tenantId!), quiet)
