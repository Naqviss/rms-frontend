'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useProducts } from '@/hooks/use-data'
import { useBundle, useBundles, useTenantWrite } from '@/hooks/use-tenant-admin'
import { currentTenantBranches } from '@/lib/directory'
import { useT } from '@/lib/i18n/use-t'
import { formatMoney } from '@/lib/utils/format'
import { errorMessage, isVersionConflict } from '@/services/api/client'
import { text } from '@/services/api/mappers'
import { productService } from '@/services'
import { useSession } from '@/services/api/session'
import { bundleName, createBundle, updateBundle, type Bundle } from '@/services/api/modules/bundles'
import type { BundleComponentInputDto, CreateBundleDto, VariantResponseDto } from '@/services/api/generated/schemas'

/** Sales channels of the menu catalogue (GET /api/menu/catalog `channel`). Empty = every channel. */
const CHANNELS = [
  { value: 'pos', label: 'POS' },
  { value: 'website', label: 'Website' },
  { value: 'foodpanda', label: 'Foodpanda' },
]
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DEFAULT_VARIANT = '__default__'
const ANY_VARIANT = '__any__'
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

const variantsOf = (menuItemId: string): VariantResponseDto[] => productService.cached(menuItemId)?.dto.variants.filter((v) => v.is_active) ?? []
const variantLabel = (v: VariantResponseDto) => v.name || text(v.name_i18n) || v.sku || 'Variant'

/** Major-unit text → integer minor units; NaN when not a non-negative amount. */
const toMinorInput = (v: string) => (/^\d+(\.\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v) * 100) : NaN)
const fromMinorInput = (minor: number) => String(minor / 100)

/**
 * Bundle deals (Phase 4H): a fixed price for numbered slots, each with a default item, free
 * variant alternatives and priced substitutions. When a bundle is sold the server allocates its
 * price across the lines and freezes that snapshot on the order; this screen never allocates.
 */
export default function BundlesPage() {
  const { t } = useT()
  const { can } = useAccess()
  const bundles = useBundles()
  const products = useProducts()
  const [editing, setEditing] = useState<Bundle | 'new' | null>(null)

  const productName = useMemo(() => {
    const m = new Map((products.data ?? []).map((p) => [p.id, p.name]))
    return (id: string) => m.get(id) ?? 'Unknown item'
  }, [products.data])

  const columns = useMemo<ColumnDef<Bundle, unknown>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (b) => bundleName(b),
        header: t('common.name'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{bundleName(row.original)}</p>
            <p className="truncate font-mono text-xs text-muted-foreground">{row.original.code}</p>
          </div>
        ),
      },
      { accessorKey: 'price_minor', header: 'Price', cell: ({ row }) => <span className="tabular-nums">{formatMoney(row.original.price_minor, row.original.currency)}</span> },
      {
        id: 'contents',
        accessorFn: (b) => b.components.map((c) => productName(c.menu_item_id)).join(', '),
        header: 'Contents',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.components
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((c) => `${c.quantity > 1 ? `${c.quantity}x ` : ''}${productName(c.menu_item_id)}`)
              .join(' + ')}
          </span>
        ),
      },
      { accessorKey: 'is_active', header: t('common.status'), cell: ({ row }) => <StatusBadge status={row.original.is_active ? 'active' : 'inactive'} /> },
    ],
    [t, productName],
  )

  return (
    <>
      <PageHeader
        title="Bundles"
        description="Combo deals sold at one fixed price. Orders keep the price split from the moment they were placed."
        actions={
          can('menu', 'create') && (
            <Button onClick={() => setEditing('new')} disabled={!products.data}>
              <PlusIcon data-icon="inline-start" />
              New bundle
            </Button>
          )
        }
      />
      {bundles.error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load bundles</AlertTitle>
          <AlertDescription>{errorMessage(bundles.error)}</AlertDescription>
        </Alert>
      )}
      <DataTable
        columns={columns}
        data={bundles.data}
        isLoading={bundles.isLoading || products.isLoading}
        cardTitle="name"
        exportName="bundles"
        onRowClick={(b) => setEditing(b)}
        emptyTitle="No bundles yet"
        emptyDescription="Create a combo deal, for example a burger, fries and a drink at one price."
      />
      <BundleSheet
        target={editing}
        onClose={() => setEditing(null)}
        canEdit={can('menu', 'edit')}
        products={(products.data ?? []).map((p) => ({ id: p.id, name: p.name }))}
      />
    </>
  )
}

interface SubDraft {
  key: number
  itemId: string
  variantId: string
  upcharge: string
}
interface SlotDraft {
  key: number
  itemId: string
  variantId: string
  quantity: string
  allowed: string[]
  subs: SubDraft[]
}
interface Draft {
  code: string
  name: string
  description: string
  price: string
  active: boolean
  allowPromotions: boolean
  branchIds: string[]
  channels: string[]
  scheduled: boolean
  days: number[]
  from: string
  to: string
  slots: SlotDraft[]
}

let seq = 0
const emptySlot = (): SlotDraft => ({ key: ++seq, itemId: '', variantId: DEFAULT_VARIANT, quantity: '1', allowed: [], subs: [] })

const draftFrom = (b: Bundle | null): Draft =>
  b
    ? {
        code: b.code,
        name: bundleName(b),
        description: text(b.description_i18n),
        price: fromMinorInput(b.price_minor),
        active: b.is_active,
        allowPromotions: b.allow_promotions,
        branchIds: b.branch_ids,
        channels: b.channels,
        scheduled: !!b.schedule,
        days: b.schedule?.days ?? [1, 2, 3, 4, 5],
        from: b.schedule?.from ?? '11:00',
        to: b.schedule?.to ?? '15:00',
        slots: b.components
          .slice()
          .sort((x, y) => x.position - y.position)
          .map((c) => ({
            key: ++seq,
            itemId: c.menu_item_id,
            variantId: c.variant_id ?? DEFAULT_VARIANT,
            quantity: String(c.quantity),
            allowed: c.allowed_variant_ids,
            subs: c.substitutions.map((s) => ({ key: ++seq, itemId: s.menu_item_id, variantId: s.variant_id ?? ANY_VARIANT, upcharge: fromMinorInput(s.upcharge_minor) })),
          })),
      }
    : {
        code: '',
        name: '',
        description: '',
        price: '',
        active: true,
        allowPromotions: false,
        branchIds: [],
        channels: [],
        scheduled: false,
        days: [1, 2, 3, 4, 5],
        from: '11:00',
        to: '15:00',
        slots: [emptySlot()],
      }

function toBody(d: Draft, currency: string): CreateBundleDto {
  const components: BundleComponentInputDto[] = d.slots.map((s, i) => ({
    position: i + 1,
    menu_item_id: s.itemId,
    ...(s.variantId !== DEFAULT_VARIANT ? { variant_id: s.variantId } : {}),
    quantity: Number(s.quantity),
    allowed_variant_ids: s.allowed.filter((v) => v !== s.variantId),
    substitutions: s.subs.map((x) => ({
      menu_item_id: x.itemId,
      ...(x.variantId !== ANY_VARIANT ? { variant_id: x.variantId } : {}),
      upcharge_minor: toMinorInput(x.upcharge || '0'),
    })),
  }))
  return {
    code: d.code.trim(),
    name: { en: d.name.trim() },
    ...(d.description.trim() ? { description: { en: d.description.trim() } } : {}),
    price_minor: toMinorInput(d.price),
    currency,
    is_active: d.active,
    branch_ids: d.branchIds,
    channels: d.channels,
    schedule: d.scheduled ? { days: [...d.days].sort(), from: d.from, to: d.to } : null,
    allow_promotions: d.allowPromotions,
    components,
  }
}

function problemsOf(d: Draft): string[] {
  const out: string[] = []
  if (!CODE.test(d.code.trim())) out.push('Code: letters, digits, - or _ (no spaces).')
  if (!d.name.trim()) out.push('Name is required.')
  const price = toMinorInput(d.price)
  if (!Number.isFinite(price) || price <= 0) out.push('Price must be above zero.')
  if (!d.slots.length) out.push('Add at least one slot.')
  d.slots.forEach((s, i) => {
    if (!s.itemId) out.push(`Slot ${i + 1}: choose an item.`)
    if (!/^[1-9]\d*$/.test(s.quantity)) out.push(`Slot ${i + 1}: quantity must be a whole number above zero.`)
    s.subs.forEach((x, j) => {
      if (!x.itemId) out.push(`Slot ${i + 1}, alternative ${j + 1}: choose an item.`)
      if (!Number.isFinite(toMinorInput(x.upcharge || '0'))) out.push(`Slot ${i + 1}, alternative ${j + 1}: upcharge cannot be negative.`)
    })
  })
  if (d.scheduled && (!d.days.length || !HHMM.test(d.from) || !HHMM.test(d.to))) out.push('Schedule: pick days and HH:MM times.')
  return out
}

function BundleSheet({
  target,
  onClose,
  canEdit,
  products,
}: {
  target: Bundle | 'new' | null
  onClose: () => void
  canEdit: boolean
  products: { id: string; name: string }[]
}) {
  const existing = target && target !== 'new' ? target : null
  const detail = useBundle(existing?.id ?? null)
  const bundle = detail.data ?? existing
  const currency = useSession((s) => s.tenant?.default_currency ?? 'PKR')
  const { run } = useTenantWrite()
  const [draft, setDraft] = useState<Draft>(() => draftFrom(null))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)

  // Seed the form when a bundle opens, and again when its server copy changes version.
  useEffect(() => {
    if (!target) return
    setError(null)
    setTouched(false)
    setDraft(draftFrom(target === 'new' ? null : (detail.data ?? target)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, detail.data?.version])

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const setSlot = (key: number, patch: Partial<SlotDraft>) => setDraft((d) => ({ ...d, slots: d.slots.map((s) => (s.key === key ? { ...s, ...patch } : s)) }))
  const toggle = <T,>(list: T[], v: T, on: boolean) => (on ? [...list, v] : list.filter((x) => x !== v))
  const problems = problemsOf(draft)
  const itemOptions = products.map((p) => ({ value: p.id, label: p.name }))
  const editable = canEdit

  const save = async () => {
    setTouched(true)
    if (problems.length) return
    setBusy(true)
    setError(null)
    try {
      const body = toBody(draft, bundle?.currency ?? currency)
      const saved = await run(() => (bundle ? updateBundle(bundle, body) : createBundle(body)))
      toast.success(bundle ? 'Bundle updated. Orders already placed keep their price split.' : 'Bundle created')
      if (bundle) await detail.mutate(saved, { revalidate: false })
      else onClose()
    } catch (err) {
      if (isVersionConflict(err)) {
        setError('Someone else changed this bundle. The latest version has been loaded — your edits were replaced; re-apply them and save again.')
        void detail.mutate()
      } else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{bundle ? bundleName(bundle) : 'New bundle'}</SheetTitle>
          <SheetDescription>
            {bundle ? `Version ${bundle.version}. Saving replaces the deal; orders already placed keep their snapshot.` : 'Enter the price in your business currency.'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          {existing && detail.isLoading ? (
            <Skeleton className="h-96" />
          ) : (
            <FieldGroup>
              <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                <Field>
                  <FieldLabel htmlFor="bundle-code">Code</FieldLabel>
                  <Input id="bundle-code" value={draft.code} disabled={!editable} onChange={(e) => set({ code: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="bundle-name">Name</FieldLabel>
                  <Input id="bundle-name" value={draft.name} disabled={!editable} onChange={(e) => set({ name: e.target.value })} />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="bundle-desc">Description</FieldLabel>
                <Textarea id="bundle-desc" rows={2} value={draft.description} disabled={!editable} onChange={(e) => set({ description: e.target.value })} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="bundle-price">Bundle price ({bundle?.currency ?? currency})</FieldLabel>
                  <Input id="bundle-price" inputMode="decimal" value={draft.price} disabled={!editable} onChange={(e) => set({ price: e.target.value })} />
                  <FieldDescription>The server splits this across the items when a bundle is sold.</FieldDescription>
                </Field>
                <div className="flex flex-col gap-3 pt-1">
                  <Field orientation="horizontal">
                    <Switch id="bundle-active" checked={draft.active} disabled={!editable} onCheckedChange={(v) => set({ active: v })} />
                    <FieldLabel htmlFor="bundle-active">Sellable</FieldLabel>
                  </Field>
                  <Field orientation="horizontal">
                    <Switch id="bundle-promos" checked={draft.allowPromotions} disabled={!editable} onCheckedChange={(v) => set({ allowPromotions: v })} />
                    <FieldLabel htmlFor="bundle-promos">Promotions and coupons may apply</FieldLabel>
                  </Field>
                </div>
              </div>

              <Separator />
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Slots</h3>
                  {editable && (
                    <Button size="sm" variant="outline" onClick={() => set({ slots: [...draft.slots, emptySlot()] })}>
                      <PlusIcon data-icon="inline-start" />
                      Add slot
                    </Button>
                  )}
                </div>
                {draft.slots.map((s, i) => {
                  const variants = s.itemId ? variantsOf(s.itemId) : []
                  return (
                    <div key={s.key} className="flex flex-col gap-3 rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Slot {i + 1}</span>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove slot ${i + 1}`}
                          disabled={!editable || draft.slots.length === 1}
                          onClick={() => set({ slots: draft.slots.filter((x) => x.key !== s.key) })}
                        >
                          <XIcon />
                        </Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_5rem]">
                        <OptionSelect
                          aria-label={`Slot ${i + 1} item`}
                          value={s.itemId}
                          disabled={!editable}
                          placeholder="Default item"
                          onValueChange={(v) => setSlot(s.key, { itemId: v, variantId: DEFAULT_VARIANT, allowed: [] })}
                          options={itemOptions}
                        />
                        <OptionSelect
                          aria-label={`Slot ${i + 1} variant`}
                          value={s.variantId}
                          disabled={!editable || !variants.length}
                          onValueChange={(v) => setSlot(s.key, { variantId: v })}
                          options={[{ value: DEFAULT_VARIANT, label: 'Item default' }, ...variants.map((v) => ({ value: v.id, label: variantLabel(v) }))]}
                        />
                        <Input
                          aria-label={`Slot ${i + 1} quantity`}
                          inputMode="numeric"
                          value={s.quantity}
                          disabled={!editable}
                          onChange={(e) => setSlot(s.key, { quantity: e.target.value })}
                        />
                      </div>
                      {variants.length > 1 && (
                        <div className="flex flex-col gap-1.5">
                          <p className="text-xs text-muted-foreground">Other variants the customer may pick at no extra charge</p>
                          <div className="flex flex-wrap gap-3">
                            {variants
                              .filter((v) => v.id !== s.variantId)
                              .map((v) => (
                                <label key={v.id} className="flex items-center gap-1.5 text-sm">
                                  <Checkbox
                                    checked={s.allowed.includes(v.id)}
                                    disabled={!editable}
                                    onCheckedChange={(on) => setSlot(s.key, { allowed: toggle(s.allowed, v.id, !!on) })}
                                  />
                                  {variantLabel(v)}
                                </label>
                              ))}
                          </div>
                        </div>
                      )}
                      <div className="flex flex-col gap-2">
                        <p className="text-xs text-muted-foreground">Alternatives (swap the default for another item, with an optional upcharge)</p>
                        {s.subs.map((x, j) => {
                          const subVariants = x.itemId ? variantsOf(x.itemId) : []
                          const setSub = (patch: Partial<SubDraft>) => setSlot(s.key, { subs: s.subs.map((y) => (y.key === x.key ? { ...y, ...patch } : y)) })
                          return (
                            <div key={x.key} className="grid grid-cols-[1fr_8rem_6rem_auto] items-center gap-2">
                              <OptionSelect
                                aria-label={`Slot ${i + 1} alternative ${j + 1}`}
                                value={x.itemId}
                                disabled={!editable}
                                placeholder="Item"
                                onValueChange={(v) => setSub({ itemId: v, variantId: ANY_VARIANT })}
                                options={itemOptions.filter((o) => o.value !== s.itemId)}
                              />
                              <OptionSelect
                                aria-label={`Slot ${i + 1} alternative ${j + 1} variant`}
                                value={x.variantId}
                                disabled={!editable || !subVariants.length}
                                onValueChange={(v) => setSub({ variantId: v })}
                                options={[{ value: ANY_VARIANT, label: 'Default' }, ...subVariants.map((v) => ({ value: v.id, label: variantLabel(v) }))]}
                              />
                              <Input
                                aria-label={`Slot ${i + 1} alternative ${j + 1} upcharge`}
                                inputMode="decimal"
                                placeholder="+0"
                                value={x.upcharge}
                                disabled={!editable}
                                onChange={(e) => setSub({ upcharge: e.target.value })}
                              />
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Remove alternative ${j + 1}`}
                                disabled={!editable}
                                onClick={() => setSlot(s.key, { subs: s.subs.filter((y) => y.key !== x.key) })}
                              >
                                <XIcon />
                              </Button>
                            </div>
                          )
                        })}
                        {editable && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="w-fit"
                            disabled={!s.itemId}
                            onClick={() => setSlot(s.key, { subs: [...s.subs, { key: ++seq, itemId: '', variantId: ANY_VARIANT, upcharge: '' }] })}
                          >
                            <PlusIcon data-icon="inline-start" />
                            Add alternative
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              <Separator />
              <Field>
                <FieldLabel>Branches</FieldLabel>
                <FieldDescription>None selected: sold in every branch.</FieldDescription>
                <div className="flex flex-wrap gap-3">
                  {currentTenantBranches.map((b) => (
                    <label key={b.id} className="flex items-center gap-1.5 text-sm">
                      <Checkbox checked={draft.branchIds.includes(b.id)} disabled={!editable} onCheckedChange={(on) => set({ branchIds: toggle(draft.branchIds, b.id, !!on) })} />
                      {b.name}
                    </label>
                  ))}
                </div>
              </Field>
              <Field>
                <FieldLabel>Channels</FieldLabel>
                <FieldDescription>None selected: sold on every channel.</FieldDescription>
                <div className="flex flex-wrap gap-3">
                  {CHANNELS.map((c) => (
                    <label key={c.value} className="flex items-center gap-1.5 text-sm">
                      <Checkbox checked={draft.channels.includes(c.value)} disabled={!editable} onCheckedChange={(on) => set({ channels: toggle(draft.channels, c.value, !!on) })} />
                      {c.label}
                    </label>
                  ))}
                  {draft.channels
                    .filter((c) => !CHANNELS.some((x) => x.value === c))
                    .map((c) => (
                      <Badge key={c} variant="secondary">
                        {c}
                      </Badge>
                    ))}
                </div>
              </Field>
              <Field orientation="horizontal">
                <Switch id="bundle-scheduled" checked={draft.scheduled} disabled={!editable} onCheckedChange={(v) => set({ scheduled: v })} />
                <FieldLabel htmlFor="bundle-scheduled">Only at certain times</FieldLabel>
              </Field>
              {draft.scheduled && (
                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <div className="flex flex-wrap gap-3">
                    {WEEKDAYS.map((d, i) => (
                      <label key={d} className="flex items-center gap-1.5 text-sm">
                        <Checkbox checked={draft.days.includes(i)} disabled={!editable} onCheckedChange={(on) => set({ days: toggle(draft.days, i, !!on) })} />
                        {d}
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Input type="time" className="h-9 w-32" aria-label="From" value={draft.from} disabled={!editable} onChange={(e) => set({ from: e.target.value })} />
                    to
                    <Input type="time" className="h-9 w-32" aria-label="To" value={draft.to} disabled={!editable} onChange={(e) => set({ to: e.target.value })} />
                  </div>
                  <p className="text-xs text-muted-foreground">In each branch&apos;s time zone. An end earlier than the start runs overnight.</p>
                </div>
              )}

              {touched && problems.length > 0 && (
                <ul className="flex list-disc flex-col gap-0.5 pl-5 text-sm text-destructive">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
              {error && <p className="text-sm text-destructive">{error}</p>}
            </FieldGroup>
          )}
        </div>

        {editable && (
          <SheetFooter className="flex-row justify-end gap-2">
            {bundle && bundle.is_active && (
              <Button
                variant="ghost"
                className="mr-auto text-destructive"
                disabled={busy}
                onClick={() => {
                  set({ active: false })
                  toast.message('Marked not sellable. Save to apply.')
                }}
              >
                <Trash2Icon data-icon="inline-start" />
                Stop selling
              </Button>
            )}
            <Button onClick={save} disabled={busy || (touched && problems.length > 0)}>
              {busy && <Spinner data-icon="inline-start" />}
              {bundle ? 'Save changes' : 'Create bundle'}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
