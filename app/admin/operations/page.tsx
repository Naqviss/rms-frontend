'use client'

import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, AlertTriangleIcon, CheckCircle2Icon, RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import {
  useDeadLetters,
  useJobDefinitions,
  useJobRuns,
  useMessagingStats,
  useObservability,
  usePlatformWrite,
  useReadiness,
} from '@/hooks/use-platform-console'
import { formatDateTime, formatNumber } from '@/lib/utils/format'
import { errorMessage } from '@/services/api/client'
import { replayDeadLetter, type DeadLetter } from '@/services/api/modules/platform-console'
import type { JobRunResponseDto, OperationalReportResponseDto, OperationalSignalResponseDto } from '@/services/api/generated/schemas'
import { AdminGuard } from '../admin-guard'

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info'
const LEVEL_TONE: Record<string, Tone> = {
  up: 'success',
  ok: 'success',
  degraded: 'warning',
  warning: 'warning',
  partial: 'warning',
  down: 'danger',
  critical: 'danger',
  unavailable: 'danger',
  running: 'info',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'neutral',
}
const tone = (s: string) => LEVEL_TONE[s] ?? 'neutral'
const when = (iso?: string | null) => (iso ? formatDateTime(iso) : '—')
const labelsOf = (labels: { key: string; value: string }[]) => labels.map((l) => `${l.key}=${l.value}`).join(', ')

function formatSignal(s: Pick<OperationalSignalResponseDto, 'unit' | 'value'>) {
  if (s.unit === 'ratio') return `${(s.value * 100).toFixed(2)}%`
  if (s.unit === 'milliseconds') return `${formatNumber(Math.round(s.value))} ms`
  if (s.unit === 'seconds') return `${formatNumber(Math.round(s.value))} s`
  return formatNumber(s.value)
}

export default function OperationsPage() {
  return (
    <AdminGuard>
      <Operations />
    </AdminGuard>
  )
}

/**
 * Platform operations (4J): readiness, operational signals and alerts, scheduled jobs and the
 * messaging outbox. Every status is shown as the server returned it; the summary never reads
 * "no problems" while any source is degraded, partial or unavailable, any alert is open or any
 * dead letter is unresolved.
 */
function Operations() {
  const ready = useReadiness()
  const report = useObservability()
  const messaging = useMessagingStats()
  const { refresh } = usePlatformWrite()
  const [refreshing, setRefreshing] = useState(false)

  const problems = useMemo(() => {
    const list: string[] = []
    if (ready.error) list.push('Readiness could not be read')
    else if (ready.data && ready.data.status !== 'up') list.push(`Readiness is ${ready.data.status}`)
    if (report.error) list.push('Operational report could not be read')
    else if (report.data) {
      if (report.data.status !== 'ok') list.push(`Operational status is ${report.data.status}`)
      const crit = report.data.alerts.filter((a) => a.severity === 'critical').length
      const warn = report.data.alerts.length - crit
      if (crit) list.push(`${crit} critical alert(s)`)
      if (warn) list.push(`${warn} warning alert(s)`)
      const degraded = report.data.sources.filter((s) => s.status !== 'ok')
      if (degraded.length) list.push(`Partial or unavailable data from: ${degraded.map((s) => s.name).join(', ')}`)
    }
    if (messaging.error) list.push('Messaging status could not be read')
    else if (messaging.data?.open_dead_letters) list.push(`${messaging.data.open_dead_letters} open dead letter(s)`)
    return list
  }, [ready.data, ready.error, report.data, report.error, messaging.data, messaging.error])

  const loading = ready.isLoading || report.isLoading || messaging.isLoading

  return (
    <>
      <PageHeader
        title="Operations"
        description="Readiness, signals, jobs and messaging across the platform. Refreshes every minute."
        actions={
          <Button
            variant="outline"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true)
              await refresh()
              setRefreshing(false)
            }}
          >
            <RefreshCwIcon data-icon="inline-start" className={refreshing ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      {loading ? (
        <Skeleton className="h-20" />
      ) : problems.length ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Needs attention</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CheckCircle2Icon />
          <AlertTitle>No problems reported</AlertTitle>
          <AlertDescription>Every source reported fully, with no open alerts or dead letters, as of {when(report.data?.generated_at)}.</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="jobs">Jobs</TabsTrigger>
          <TabsTrigger value="messaging">Messaging</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <ReadinessCard />
            <SourcesCard report={report.data} error={report.error} />
          </div>
          <AlertsCard report={report.data} />
          <SignalsCard report={report.data} />
        </TabsContent>
        <TabsContent value="requests">
          <RequestsCard report={report.data} error={report.error} />
        </TabsContent>
        <TabsContent value="jobs" className="flex flex-col gap-4">
          <JobRuns />
          <JobDefinitions />
        </TabsContent>
        <TabsContent value="messaging">
          <Messaging />
        </TabsContent>
      </Tabs>
    </>
  )
}

function ErrorLine({ error }: { error: unknown }) {
  return (
    <p className="flex items-center gap-2 text-sm text-destructive">
      <AlertCircleIcon className="size-4" aria-hidden />
      {errorMessage(error)}
    </p>
  )
}

function ReadinessCard() {
  const { data, error } = useReadiness()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          Readiness {data && <StatusBadge status={data.status} tone={tone(data.status)} />}
        </CardTitle>
        <CardDescription>{data ? `${data.runtime} · ${data.version} · checked ${when(data.checked_at)}` : 'Database, cache and outbox backlog'}</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorLine error={error} />
        ) : !data ? (
          <Skeleton className="h-24" />
        ) : (
          <ul className="divide-y text-sm">
            {data.checks.map((c) => (
              <li key={c.name} className="flex items-center gap-2 py-2">
                <span className="flex-1 font-medium">
                  {c.name}
                  {c.critical && <span className="ml-2 text-xs font-normal text-muted-foreground">critical</span>}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">{c.duration_ms} ms</span>
                <StatusBadge status={c.status} tone={tone(c.status)} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function SourcesCard({ report, error }: { report?: OperationalReportResponseDto; error?: unknown }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          Signal sources {report && <StatusBadge status={report.status} tone={tone(report.status)} />}
        </CardTitle>
        <CardDescription>{report ? `Report generated ${when(report.generated_at)}` : 'Where the operational report collected from'}</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorLine error={error} />
        ) : !report ? (
          <Skeleton className="h-24" />
        ) : (
          <ul className="divide-y text-sm">
            {report.sources.map((s) => (
              <li key={s.name} className="flex items-center gap-2 py-2">
                <span className="flex-1 font-medium">{s.name}</span>
                {s.tenants_total != null && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {s.tenants_failed ?? 0} of {s.tenants_total} tenants failed
                  </span>
                )}
                <StatusBadge status={s.status} tone={tone(s.status)} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function AlertsCard({ report }: { report?: OperationalReportResponseDto }) {
  if (!report) return null
  const threshold = (signal: string) => report.thresholds.find((t) => t.signal === signal)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Alerts</CardTitle>
        <CardDescription>Signals past their warning or critical threshold.</CardDescription>
      </CardHeader>
      <CardContent>
        {!report.alerts.length ? (
          <p className="text-sm text-muted-foreground">No open alerts.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Signal</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead className="text-right">Threshold</TableHead>
                <TableHead>Labels</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.alerts.map((a, i) => (
                <TableRow key={`${a.signal}:${i}`}>
                  <TableCell>
                    <span className="font-medium">{a.signal}</span>
                    {threshold(a.signal)?.description && <span className="block text-xs text-muted-foreground">{threshold(a.signal)!.description}</span>}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={a.severity} tone={tone(a.severity)} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(a.value)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {threshold(a.signal)?.direction === 'below' ? '< ' : '> '}
                    {formatNumber(a.threshold)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{labelsOf(a.labels) || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function SignalsCard({ report }: { report?: OperationalReportResponseDto }) {
  if (!report) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Signals</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Signal</TableHead>
              <TableHead>Labels</TableHead>
              <TableHead className="text-right">Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.signals.map((s, i) => (
              <TableRow key={`${s.name}:${i}`}>
                <TableCell className="font-medium">{s.name}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{labelsOf(s.labels) || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatSignal(s)}</TableCell>
              </TableRow>
            ))}
            {!report.signals.length && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  No signals
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function RequestsCard({ report, error }: { report?: OperationalReportResponseDto; error?: unknown }) {
  if (error) return <ErrorLine error={error} />
  if (!report) return <Skeleton className="h-48" />
  const r = report.requests
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Requests since {when(r.started_at)}</CardTitle>
        <CardDescription>
          {formatNumber(r.total)} total · {formatNumber(r.client_errors)} client errors · {formatNumber(r.server_errors)} server errors · {formatNumber(r.aborted)} aborted ·
          error ratio {(r.error_ratio * 100).toFixed(2)}% · p95 {formatNumber(Math.round(r.latency_p95_ms))} ms
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Route</TableHead>
              <TableHead className="text-right">Count</TableHead>
              <TableHead className="text-right">4xx</TableHead>
              <TableHead className="text-right">5xx</TableHead>
              <TableHead className="text-right">Avg</TableHead>
              <TableHead className="text-right">p95</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.routes.map((x) => (
              <TableRow key={`${x.method} ${x.route}`}>
                <TableCell className="font-mono text-xs">
                  {x.method} {x.route}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(x.count)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(x.client_errors)}</TableCell>
                <TableCell className={`text-right tabular-nums ${x.server_errors ? 'text-destructive' : ''}`}>{formatNumber(x.server_errors)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(Math.round(x.average_ms))} ms</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(Math.round(x.latency_p95_ms))} ms</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

const RUN_STATUSES = ['running', 'succeeded', 'failed', 'skipped'] as const

function JobRuns() {
  const { data, error, isLoading } = useJobRuns()
  const [status, setStatus] = useState('all')
  const rows = useMemo(() => (data?.data ?? []).filter((r) => status === 'all' || r.status === status), [data, status])
  const columns = useMemo<ColumnDef<JobRunResponseDto, unknown>[]>(
    () => [
      { accessorKey: 'job_name', header: 'Job', cell: ({ row }) => <span className="font-medium">{row.original.job_name}</span> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <StatusBadge status={row.original.status} tone={tone(row.original.status)} /> },
      { accessorKey: 'trigger', header: 'Trigger' },
      { accessorKey: 'started_at', header: 'Started', cell: ({ row }) => when(row.original.started_at) },
      { accessorKey: 'finished_at', header: 'Finished', cell: ({ row }) => when(row.original.finished_at) },
      {
        accessorKey: 'duration_ms',
        header: 'Duration',
        cell: ({ row }) => (row.original.duration_ms == null ? '—' : `${formatNumber(row.original.duration_ms)} ms`),
      },
      { accessorKey: 'error', header: 'Error', cell: ({ row }) => <span className="line-clamp-2 text-xs text-destructive">{row.original.error ?? ''}</span> },
    ],
    [],
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recent job runs</CardTitle>
        <CardDescription>The latest 100 runs. Overdue-job alerts appear under Alerts as the server reports them.</CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorLine error={error} />
        ) : (
          <DataTable
            columns={columns}
            data={rows}
            isLoading={isLoading}
            cardTitle="job_name"
            exportName="job-runs"
            initialSort={[{ id: 'started_at', desc: true }]}
            filters={
              <OptionSelect
                className="h-9 w-40"
                aria-label="Status"
                value={status}
                onValueChange={setStatus}
                options={[{ value: 'all', label: 'Status: All' }, ...RUN_STATUSES.map((s) => ({ value: s, label: s }))]}
              />
            }
          />
        )}
      </CardContent>
    </Card>
  )
}

function JobDefinitions() {
  const { data, error, isLoading } = useJobDefinitions()
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Scheduled jobs</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorLine error={error} />
        ) : isLoading ? (
          <Skeleton className="h-32" />
        ) : (
          <ul className="divide-y text-sm">
            {(data ?? []).map((j) => (
              <li key={j.name} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-medium sm:w-56">{j.name}</span>
                <code className="text-xs text-muted-foreground sm:w-32">{j.cron}</code>
                <span className="flex-1 text-muted-foreground">{j.description}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function Messaging() {
  const stats = useMessagingStats()
  const [status, setStatus] = useState<'open' | 'resolved'>('open')
  const letters = useDeadLetters(status)
  const { run } = usePlatformWrite()
  const [replaying, setReplaying] = useState<DeadLetter | null>(null)

  const columns = useMemo<ColumnDef<DeadLetter, unknown>[]>(
    () => [
      { accessorKey: 'event_type', header: 'Event', cell: ({ row }) => <span className="font-medium">{row.original.event_type}</span> },
      { accessorKey: 'consumer', header: 'Consumer', cell: ({ row }) => `${row.original.source} · ${row.original.consumer}` },
      { accessorKey: 'tenant_id', header: 'Tenant', cell: ({ row }) => <span className="font-mono text-xs">{row.original.tenant_id ?? '—'}</span> },
      { accessorKey: 'attempts', header: 'Attempts', cell: ({ row }) => <span className="tabular-nums">{row.original.attempts}</span> },
      { accessorKey: 'error', header: 'Error', cell: ({ row }) => <span className="line-clamp-2 text-xs text-destructive">{row.original.error}</span> },
      { accessorKey: 'created_at', header: 'Failed at', cell: ({ row }) => when(row.original.created_at) },
      { accessorKey: 'resolved_at', header: 'Resolved', cell: ({ row }) => when(row.original.resolved_at) },
      {
        id: 'replay',
        enableSorting: false,
        header: () => <span className="sr-only">Replay</span>,
        cell: ({ row }) =>
          row.original.resolved_at ? null : (
            <Button size="sm" variant="outline" onClick={() => setReplaying(row.original)}>
              Replay
            </Button>
          ),
      },
    ],
    [],
  )

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Outbox</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.error ? (
            <ErrorLine error={stats.error} />
          ) : !stats.data ? (
            <Skeleton className="h-16" />
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {(
                [
                  ['Pending', formatNumber(stats.data.pending)],
                  ['Published', formatNumber(stats.data.published)],
                  ['Dead', formatNumber(stats.data.dead)],
                  ['Open dead letters', formatNumber(stats.data.open_dead_letters)],
                  ['Oldest pending', stats.data.oldest_pending_age_seconds == null ? '—' : `${formatNumber(stats.data.oldest_pending_age_seconds)} s`],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dead letters</CardTitle>
          <CardDescription>Payloads are never shown. Replay re-queues the original message; consumers skip work they already finished.</CardDescription>
        </CardHeader>
        <CardContent>
          {letters.error ? (
            <ErrorLine error={letters.error} />
          ) : (
            <DataTable
              columns={columns}
              data={letters.data?.data}
              isLoading={letters.isLoading}
              cardTitle="event_type"
              exportName="dead-letters"
              emptyTitle={status === 'open' ? 'No open dead letters' : 'No resolved dead letters'}
              filters={
                <OptionSelect
                  className="h-9 w-40"
                  aria-label="Dead letter status"
                  value={status}
                  onValueChange={(v) => setStatus(v as 'open' | 'resolved')}
                  options={[
                    { value: 'open', label: 'Open' },
                    { value: 'resolved', label: 'Resolved' },
                  ]}
                />
              }
            />
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={!!replaying}
        onOpenChange={(o) => !o && setReplaying(null)}
        title="Replay this message?"
        description={replaying ? `${replaying.event_type} for ${replaying.consumer} is queued again. Replaying twice is safe.` : ''}
        confirmLabel="Replay"
        onConfirm={async () => {
          if (!replaying) return
          await run(() => replayDeadLetter(replaying))
          toast.success('Message re-queued. It stays open until the consumer succeeds.')
        }}
      />
    </div>
  )
}
