'use client'

import { useState } from 'react'
import { PageHeader } from '@/components/common/page-header'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useContactInquiries } from '@/hooks/use-platform-console'
import { formatDateTime } from '@/lib/utils/format'
import { ApiError } from '@/services/api/client'
import { AdminGuard } from '../admin-guard'

export default function ContactInquiriesPage() {
  return <AdminGuard><ContactInquiries /></AdminGuard>
}

function ContactInquiries() {
  const [page, setPage] = useState(1)
  const { data, error, isLoading, mutate } = useContactInquiries(page)
  const pagination = data?.pagination?.type === 'offset' ? data.pagination : undefined

  return (
    <div className="space-y-5">
      <PageHeader title="Contact inquiries" description="Messages submitted through the public contact form." />
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof ApiError && error.status === 403 ? 'Only super admins can view contact inquiries.' : (
              <div className="flex flex-wrap items-center gap-3">
                <span>Contact inquiries could not be loaded.</span>
                <Button variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
              </div>
            )}
          </AlertDescription>
        </Alert>
      ) : isLoading || !data ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          {data.data.length === 0 && <p className="text-sm text-muted-foreground">No contact inquiries on this page.</p>}
          <ul className="space-y-3">
            {data.data.map((inquiry) => (
              <li key={inquiry.id} className="rounded-xl border bg-card p-4">
                <details>
                  <summary className="cursor-pointer [overflow-wrap:anywhere]">
                    <span dir="auto" className="font-semibold">{inquiry.subject}</span>
                    {' '}
                    <Badge variant="outline" title={inquiry.forwarded_at ? formatDateTime(inquiry.forwarded_at) : undefined}>
                      {inquiry.forwarded_at ? 'Emailed' : 'Not emailed'}
                    </Badge>
                  </summary>
                  <div className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
                    <p className="text-muted-foreground">
                      <bdi>{inquiry.name}</bdi> · <bdi>{inquiry.email}</bdi> · <time dateTime={inquiry.created_at}>{formatDateTime(inquiry.created_at)}</time>
                    </p>
                    <p dir="auto" className="whitespace-pre-wrap">{inquiry.message}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {(page > 1 || pagination?.has_next) && (
            <nav aria-label="Contact inquiry pages" className="flex items-center gap-3">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm">Page {page}</span>
              <Button variant="outline" size="sm" disabled={!pagination?.has_next} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
