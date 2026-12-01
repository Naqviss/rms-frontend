'use client'

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ChefHatIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHeader } from '@/components/common/page-header'
import { OptionSelect } from '@/components/common/option-select'
import { useKitchenTickets, useStationQueue } from '@/hooks/use-front-of-house'
import { useKitchenTargets } from '@/hooks/use-platform'
import { errorMessage } from '@/services/api/client'
import type { KitchenTargetResponseDto, StationQueueLineResponseDto } from '@/services/api/generated/schemas'
import { text } from '@/services/api/mappers'
import type { KitchenOrder } from '@/services/api/modules/orders'
import { useScope } from '@/hooks/use-scope'
import { useT } from '@/lib/i18n/use-t'
import { formatRelative } from '@/lib/utils/format'
import { branchName } from '@/lib/directory'
import type { OrderStatus } from '@/types'

const columns: { key: string; label: 'orders.colNew' | 'orders.colPreparing' | 'orders.colReady'; statuses: OrderStatus[]; next: OrderStatus; action: 'orders.startPreparing' | 'orders.markReady' | 'orders.complete' }[] = [
  { key: 'new', label: 'orders.colNew', statuses: ['pending', 'confirmed'], next: 'preparing', action: 'orders.startPreparing' },
  { key: 'preparing', label: 'orders.colPreparing', statuses: ['preparing'], next: 'ready', action: 'orders.markReady' },
  { key: 'ready', label: 'orders.colReady', statuses: ['ready'], next: 'completed', action: 'orders.complete' },
]

/** Tapping a line's state moves it one step along the kitchen flow. */
const lineNext: Partial<Record<KitchenOrder['lines'][number]['status'], KitchenOrder['lines'][number]['status']>> = {
  pending: 'preparing',
  queued: 'preparing',
  preparing: 'ready',
}

export default function KitchenPage() {
  const { t, td } = useT()
  // Kitchen board from GET /api/kitchen/tickets (accepted, preparing and ready orders, oldest first).
  const { data, advance: advanceTicket, setLine } = useKitchenTickets()
  const { inBranch, branchIds } = useScope()
  const [busy, setBusy] = useState<string | null>(null)
  const { data: targets } = useKitchenTargets()
  const stations = useMemo(() => (targets ?? []).filter((k) => k.is_active && branchIds.includes(k.branch_id)), [targets, branchIds])
  const [stationId, setStationId] = useState(ALL)
  const station = stations.find((k) => k.id === stationId) ?? null

  const active = useMemo(
    () => inBranch(data ?? []).filter((o) => ['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)),
    [data, inBranch],
  )

  const advance = async (o: KitchenOrder, next: OrderStatus) => {
    setBusy(o.id)
    try {
      await advanceTicket(o, next)
      toast.success(`${o.number}: ${td(`status.${next}`)}`)
    } catch {
      // reported by the hook
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader
        title={t('orders.kds')}
        description={t('orders.kdsSubtitle')}
        actions={
          stations.length > 0 && (
            <OptionSelect
              className="h-9 w-56"
              aria-label="Kitchen station"
              value={station ? station.id : ALL}
              onValueChange={setStationId}
              options={[
                { value: ALL, label: 'All orders' },
                ...stations.map((k) => ({ value: k.id, label: branchIds.length > 1 ? `${k.name} · ${branchName(k.branch_id)}` : k.name })),
              ]}
            />
          )
        }
      />
      {station ? (
        <StationBoard station={station} />
      ) : (
      <div className="grid gap-4 lg:grid-cols-3">
        {columns.map((col) => {
          const list = active.filter((o) => col.statuses.includes(o.status))
          return (
            <section key={col.key} aria-label={t(col.label)} className="flex min-w-0 flex-col gap-3 rounded-xl bg-muted/40 p-3">
              <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
                {t(col.label)}
                <Badge variant="secondary" className="tabular-nums">
                  {list.length}
                </Badge>
              </h2>
              {list.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground">
                  <ChefHatIcon className="size-6" aria-hidden />
                  {t('common.noData')}
                </div>
              )}
              {list.slice(0, 12).map((o) => (
                <Card key={o.id} size="sm">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2 text-base">
                      <span>{o.number}</span>
                      <span className="text-xs font-normal text-muted-foreground">{formatRelative(o.createdAt)}</span>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {td(`type.${o.type}`)} · {branchName(o.branchId)}
                    </p>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex flex-col gap-1 text-sm">
                      {o.items.map((i, idx) => {
                        const line = o.lines[idx]
                        const next = line && lineNext[line.status]
                        return (
                          <li key={line?.id ?? idx} className="flex gap-2">
                            <span className="font-semibold tabular-nums">{i.quantity}x</span>
                            <span className="min-w-0 flex-1">
                              {i.name}
                              {!!i.options?.length && <span className="block text-xs text-muted-foreground">{i.options.join(', ')}</span>}
                            </span>
                            {line && (
                              <button
                                type="button"
                                disabled={!next}
                                onClick={() => next && setLine(o, line.id, next)}
                                className="h-fit shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs capitalize enabled:hover:bg-muted-foreground/20"
                                aria-label={next ? `${i.name}: mark ${next}` : `${i.name}: ${line.status}`}
                              >
                                {line.status}
                              </button>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    {o.notes && <p className="mt-2 rounded bg-warning/20 px-2 py-1 text-xs">{o.notes}</p>}
                  </CardContent>
                  <CardFooter className="gap-2">
                    <Button className="flex-1" size="sm" disabled={busy === o.id} onClick={() => advance(o, col.next)}>
                      {t(col.action)}
                    </Button>
                    {col.key === 'new' && (
                      <Button variant="outline" size="sm" disabled={busy === o.id} onClick={() => advance(o, 'cancelled')}>
                        {t('common.cancel')}
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              ))}
            </section>
          )
        })}
      </div>
      )}
    </>
  )
}

const ALL = '__all__'

type StationLine = StationQueueLineResponseDto
type LineStatus = StationLine['line']['kitchen_status']

const stationColumns: { status: LineStatus; label: string; next: LineStatus; action: string; back?: { status: LineStatus; label: string } }[] = [
  { status: 'queued', label: 'Queued', next: 'preparing', action: 'Start' },
  { status: 'preparing', label: 'Preparing', next: 'ready', action: 'Ready' },
  { status: 'ready', label: 'Ready', next: 'served', action: 'Served', back: { status: 'preparing', label: 'Recall' } },
]

const waited = (seconds: number) => (seconds < 60 ? '<1m' : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`)

/** One station's lines, routed by the server from the menu category to this kitchen target. */
function StationBoard({ station }: { station: KitchenTargetResponseDto }) {
  const { td } = useT()
  const { data, error, isLoading, setStatus } = useStationQueue(station)
  const [busy, setBusy] = useState<string | null>(null)

  const move = async (q: StationLine, status: LineStatus) => {
    setBusy(q.line.id)
    await setStatus(q, status)
    setBusy(null)
  }

  if (error) return <p className="text-sm text-destructive">{errorMessage(error)}</p>

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {stationColumns.map((col) => {
        const list = (data ?? []).filter((q) => q.line.kitchen_status === col.status)
        return (
          <section key={col.status} aria-label={col.label} className="flex min-w-0 flex-col gap-3 rounded-xl bg-muted/40 p-3">
            <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
              {col.label}
              <Badge variant="secondary" className="tabular-nums">
                {list.length}
              </Badge>
            </h2>
            {!isLoading && list.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground">
                <ChefHatIcon className="size-6" aria-hidden />
                Nothing {col.label.toLowerCase()}
              </div>
            )}
            {list.map((q) => (
              <Card key={q.line.id} size="sm">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2 text-base">
                    <span>
                      <span className="tabular-nums">{q.line.quantity}x</span> {q.line.name || text(q.line.name_i18n)}
                    </span>
                    <span className="text-xs font-normal tabular-nums text-muted-foreground">{waited(q.waiting_seconds)}</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {q.order_number} · {td(`type.${q.service_type === 'dine_in' ? 'dine-in' : q.service_type}`)}
                    {q.line.variant_name && ` · ${q.line.variant_name}`}
                  </p>
                </CardHeader>
                {(q.line.modifiers.length > 0 || q.line.notes || q.kitchen_notes) && (
                  <CardContent className="flex flex-col gap-1 text-xs">
                    {q.line.modifiers.length > 0 && <p className="text-muted-foreground">{q.line.modifiers.map((m) => m.name).filter(Boolean).join(', ')}</p>}
                    {(q.line.notes || q.kitchen_notes) && <p className="rounded bg-warning/20 px-2 py-1">{[q.line.notes, q.kitchen_notes].filter(Boolean).join(' · ')}</p>}
                  </CardContent>
                )}
                <CardFooter className="gap-2">
                  <Button className="flex-1" size="sm" disabled={busy === q.line.id} onClick={() => move(q, col.next)}>
                    {col.action}
                  </Button>
                  {col.back && (
                    <Button variant="outline" size="sm" disabled={busy === q.line.id} onClick={() => move(q, col.back!.status)}>
                      {col.back.label}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            ))}
          </section>
        )
      })}
    </div>
  )
}
