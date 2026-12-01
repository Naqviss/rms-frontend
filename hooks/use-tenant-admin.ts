'use client'

/**
 * Phase 4 tenant administration over the RMS API: scoped support access (4D), site address and
 * custom domains (4F/4G) and bundle deals (4H). Keys carry the tenant like hooks/use-stock-ops.ts;
 * these resources are tenant-wide, so the branch selection does not change them.
 *
 * Writes go through `useTenantWrite().run`: sent once, toasted once on failure and rethrown (so
 * dialogs stay open with what was typed), and every tenant-admin list is revalidated afterwards.
 */
import useSWR, { useSWRConfig } from 'swr'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { useSession } from '@/services/api/session'
import { errorMessage, markReported, NetworkError } from '@/services/api/client'
import { listSupportRequests, listSupportScopes, type SupportAccess, type SupportScope } from '@/services/api/modules/support'
import { getTenantProfile, listDomains, type TenantDomain } from '@/services/api/modules/domains'
import { getBundle, listBundles, type Bundle } from '@/services/api/modules/bundles'

const PREFIX = 'tadm'
const quiet = { revalidateOnFocus: false, onError: () => undefined }

export const UNKNOWN_OUTCOME = 'Connection lost: the outcome is unknown. Reload to see the current state before trying again.'

function useKey(name: string, ...parts: (string | null | undefined)[]) {
  const tenantId = useSession((s) => s.tenant?.id)
  if (!tenantId || parts.some((p) => p === null || p === undefined)) return null
  return `${PREFIX}:${name}:${tenantId}:${parts.join(':')}`
}

export function useTenantWrite() {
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
        toast.error(err instanceof NetworkError ? UNKNOWN_OUTCOME : errorMessage(err))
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

/* -------------------------------------------------------------- support */

export const useSupportRequests = () => useSWR<SupportAccess[]>(useKey('support'), listSupportRequests, { ...quiet, keepPreviousData: true })

/** May be refused for tenant accounts (platform catalogue); callers treat an error as "unknown". */
export const useSupportScopes = () => useSWR<SupportScope[]>(useKey('support-scopes'), listSupportScopes, { ...quiet, shouldRetryOnError: false })

/* -------------------------------------------------------------- domains */

export const useTenantProfile = () => useSWR(useKey('tenant'), getTenantProfile, quiet)

export const useDomains = () => useSWR<TenantDomain[]>(useKey('domains'), listDomains, { ...quiet, keepPreviousData: true })

/* -------------------------------------------------------------- bundles */

export const useBundles = () => useSWR<Bundle[]>(useKey('bundles'), listBundles, { ...quiet, keepPreviousData: true })

export const useBundle = (id: string | null) => useSWR<Bundle>(useKey('bundle', id), () => getBundle(id!), quiet)
