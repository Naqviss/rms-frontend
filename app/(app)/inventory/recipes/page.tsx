'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircleIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { DataTable } from '@/components/common/data-table'
import { OptionSelect } from '@/components/common/option-select'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAccess } from '@/hooks/use-access'
import { useProducts } from '@/hooks/use-data'
import { useInventoryItems, useRecipe, useRecipes, useStockWrite } from '@/hooks/use-stock-ops'
import { useT } from '@/lib/i18n/use-t'
import { formatMoney, formatQty } from '@/lib/utils/format'
import { errorMessage, isVersionConflict } from '@/services/api/client'
import { text } from '@/services/api/mappers'
import { productService } from '@/services'
import { deleteRecipe, isQuantity, itemLabel, saveRecipe, UNITS, type Recipe, type Unit } from '@/services/api/modules/stock-control'
import type { VariantResponseDto } from '@/services/api/generated/schemas'

const BASE = '__base__'
const WHOLE = '__item__'

const variantsOf = (menuItemId: string): VariantResponseDto[] => productService.cached(menuItemId)?.dto.variants.filter((v) => v.is_active) ?? []
const variantName = (menuItemId: string, variantId?: string | null) => {
  if (!variantId) return ''
  const v = productService.cached(menuItemId)?.dto.variants.find((x) => x.id === variantId)
  return v ? v.name || text(v.name_i18n) : 'Unknown variant'
}

/**
 * Recipes: what one portion of a menu item (or one of its variants) consumes. Sales of an item
 * with an active recipe consume stock by it; without one the item falls back to its sale links.
 * Portion cost comes from the server at current unit costs.
 */
export default function RecipesPage() {
  const { t } = useT()
  const { can } = useAccess()
  const recipes = useRecipes()
  const products = useProducts()
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null)

  const productName = useMemo(() => {
    const m = new Map((products.data ?? []).map((p) => [p.id, p.name]))
    return (id: string) => m.get(id) ?? 'Unknown menu item'
  }, [products.data])

  const columns = useMemo<ColumnDef<Recipe, unknown>[]>(
    () => [
      {
        id: 'item',
        accessorFn: (r) => `${productName(r.menu_item_id)} ${variantName(r.menu_item_id, r.variant_id)}`,
        header: 'Menu item',
        cell: ({ row }) => (
          <span className="font-medium">
            {productName(row.original.menu_item_id)}
            {row.original.variant_id && <span className="text-muted-foreground"> · {variantName(row.original.menu_item_id, row.original.variant_id)}</span>}
          </span>
        ),
      },
      { id: 'lines', accessorFn: (r) => r.lines.length, header: 'Ingredients', cell: ({ getValue }) => <span className="tabular-nums">{getValue() as number}</span> },
      {
        accessorKey: 'is_active',
        header: t('common.status'),
        cell: ({ row }) => <StatusBadge status={row.original.is_active ? 'active' : 'inactive'} />,
      },
      { accessorKey: 'note', header: t('common.notes'), cell: ({ row }) => <span className="text-muted-foreground">{row.original.note || '-'}</span> },
    ],
    [t, productName],
  )

  return (
    <>
      <PageHeader
        title="Recipes"
        description="What one portion of each menu item consumes. Sales deduct stock by the active recipe."
        actions={
          can('inventory', 'create') && (
            <Button onClick={() => setEditing('new')} disabled={!products.data}>
              <PlusIcon data-icon="inline-start" />
              New recipe
            </Button>
          )
        }
      />
      {recipes.error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Could not load recipes</AlertTitle>
          <AlertDescription>{errorMessage(recipes.error)}</AlertDescription>
        </Alert>
      )}
      <DataTable
        columns={columns}
        data={recipes.data}
        isLoading={recipes.isLoading || products.isLoading}
        cardTitle="item"
        exportName="recipes"
        onRowClick={(r) => setEditing(r)}
        emptyTitle="No recipes yet"
        emptyDescription="Add a recipe so sales of that menu item consume stock."
      />
      <RecipeSheet
        target={editing}
        onClose={() => setEditing(null)}
        canEdit={can('inventory', 'edit')}
        products={(products.data ?? []).map((p) => ({ id: p.id, name: p.name }))}
        taken={new Set((recipes.data ?? []).map((r) => `${r.menu_item_id}:${r.variant_id ?? ''}`))}
      />
    </>
  )
}

interface LineDraft {
  key: number
  itemId: string
  quantity: string
  unit: string
}

let lineKey = 0
const emptyLine = (): LineDraft => ({ key: ++lineKey, itemId: '', quantity: '', unit: BASE })

function RecipeSheet({
  target,
  onClose,
  canEdit,
  products,
  taken,
}: {
  target: Recipe | 'new' | null
  onClose: () => void
  canEdit: boolean
  products: { id: string; name: string }[]
  taken: Set<string>
}) {
  const existing = target && target !== 'new' ? target : null
  const detail = useRecipe(existing?.id ?? null)
  const recipe = detail.data ?? existing
  const items = useInventoryItems()
  const { run } = useStockWrite()

  const [menuItemId, setMenuItemId] = useState('')
  const [variantId, setVariantId] = useState(WHOLE)
  const [lines, setLines] = useState<LineDraft[]>([])
  const [note, setNote] = useState('')
  const [active, setActive] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Seed the form when a recipe opens (and again when its server copy changes version).
  useEffect(() => {
    if (!target) return
    setError(null)
    if (target === 'new') {
      setMenuItemId('')
      setVariantId(WHOLE)
      setLines([emptyLine()])
      setNote('')
      setActive(true)
      return
    }
    const r = detail.data ?? target
    setMenuItemId(r.menu_item_id)
    setVariantId(r.variant_id ?? WHOLE)
    setLines(r.lines.map((l) => ({ key: ++lineKey, itemId: l.inventory_item_id, quantity: l.quantity, unit: l.unit })))
    setNote(r.note ?? '')
    setActive(r.is_active)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, detail.data?.version])

  const variants = menuItemId ? variantsOf(menuItemId) : []
  const duplicate = !existing && !!menuItemId && taken.has(`${menuItemId}:${variantId === WHOLE ? '' : variantId}`)
  const linesValid = lines.length > 0 && lines.every((l) => l.itemId && isQuantity(l.quantity)) && new Set(lines.map((l) => l.itemId)).size === lines.length
  const valid = !!menuItemId && linesValid && !duplicate
  const editable = canEdit

  const setLine = (key: number, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const save = async () => {
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      const saved = await run(() =>
        saveRecipe({
          menu_item_id: menuItemId,
          ...(variantId !== WHOLE ? { variant_id: variantId } : {}),
          ...(recipe ? { expected_version: recipe.version } : {}),
          is_active: active,
          ...(note.trim() ? { note: note.trim() } : {}),
          lines: lines.map((l) => ({
            inventory_item_id: l.itemId,
            quantity: l.quantity.trim(),
            ...(l.unit !== BASE ? { unit: l.unit as Unit } : {}),
          })),
        }),
      )
      toast.success(recipe ? 'Recipe updated' : 'Recipe created')
      await detail.mutate(saved, { revalidate: true })
      if (!recipe) onClose()
    } catch (err) {
      setError(
        isVersionConflict(err)
          ? 'Someone else changed this recipe. The latest version has been loaded below — your edits were replaced; re-apply them and save again.'
          : errorMessage(err),
      )
      if (isVersionConflict(err)) void detail.mutate()
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!recipe) return
    await run(() => deleteRecipe(recipe.id))
    toast.success('Recipe removed. The menu item now falls back to its sale links.')
    onClose()
  }

  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{recipe ? 'Recipe' : 'New recipe'}</SheetTitle>
          <SheetDescription>Quantities are for one portion. Units can be the item&apos;s base or purchase unit, or any convertible unit.</SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          {existing && detail.isLoading ? (
            <Skeleton className="h-64" />
          ) : (
            <FieldGroup>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="recipe-item">Menu item</FieldLabel>
                  <OptionSelect
                    id="recipe-item"
                    value={menuItemId}
                    disabled={!!recipe}
                    onValueChange={(v) => {
                      setMenuItemId(v)
                      setVariantId(WHOLE)
                    }}
                    placeholder="Choose a menu item"
                    options={products.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="recipe-variant">Variant</FieldLabel>
                  <OptionSelect
                    id="recipe-variant"
                    value={variantId}
                    disabled={!!recipe || !variants.length}
                    onValueChange={setVariantId}
                    options={[{ value: WHOLE, label: 'All variants' }, ...variants.map((v) => ({ value: v.id, label: v.name || text(v.name_i18n) }))]}
                  />
                </Field>
              </div>
              {duplicate && <p className="text-sm text-destructive">This menu item already has a recipe. Open it from the list to change it.</p>}

              <Separator />
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Ingredients</h3>
                  {editable && (
                    <Button size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
                      <PlusIcon data-icon="inline-start" />
                      Add ingredient
                    </Button>
                  )}
                </div>
                {lines.map((l, idx) => {
                  const item = items.byId.get(l.itemId)
                  return (
                    <div key={l.key} className="grid grid-cols-[1fr_6rem_6rem_auto] items-end gap-2">
                      <OptionSelect
                        aria-label={`Ingredient ${idx + 1}`}
                        value={l.itemId}
                        disabled={!editable}
                        onValueChange={(v) => setLine(l.key, { itemId: v, unit: BASE })}
                        placeholder="Ingredient"
                        options={items.active.map((i) => ({ value: i.id, label: itemLabel(i) }))}
                      />
                      <Input
                        aria-label={`Quantity ${idx + 1}`}
                        inputMode="decimal"
                        value={l.quantity}
                        disabled={!editable}
                        onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                        aria-invalid={!!l.quantity && !isQuantity(l.quantity)}
                      />
                      <OptionSelect
                        aria-label={`Unit ${idx + 1}`}
                        value={l.unit}
                        disabled={!editable}
                        onValueChange={(v) => setLine(l.key, { unit: v })}
                        options={[
                          { value: BASE, label: item?.base_unit ?? 'Base' },
                          ...UNITS.filter((u) => u !== item?.base_unit).map((u) => ({ value: u, label: u })),
                          ...(l.unit !== BASE && !(UNITS as string[]).includes(l.unit) ? [{ value: l.unit, label: l.unit }] : []),
                        ]}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ingredient ${idx + 1}`}
                        disabled={!editable || lines.length === 1}
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      >
                        <XIcon />
                      </Button>
                    </div>
                  )
                })}
                {!linesValid && lines.some((l) => l.itemId) && (
                  <p className="text-xs text-muted-foreground">Each ingredient needs a quantity above zero and can appear only once.</p>
                )}
              </div>

              <Field>
                <FieldLabel htmlFor="recipe-note">Note</FieldLabel>
                <Textarea id="recipe-note" rows={2} value={note} disabled={!editable} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Field orientation="horizontal">
                <Switch id="recipe-active" checked={active} disabled={!editable} onCheckedChange={setActive} />
                <FieldLabel htmlFor="recipe-active">Active</FieldLabel>
                <FieldDescription>Inactive recipes are kept but sales do not consume by them.</FieldDescription>
              </Field>

              {recipe?.cost && (
                <div className="rounded-lg bg-muted/50 p-3 text-sm">
                  <p className="font-medium">
                    Portion cost: {recipe.cost.length ? recipe.cost.map((c) => formatMoney(c.cost_minor, c.currency)).join(' · ') : '—'}
                  </p>
                  {!!recipe.uncosted_item_ids?.length && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Not included (no unit cost): {recipe.uncosted_item_ids.map((id) => itemLabel(items.byId.get(id))).join(', ')}
                    </p>
                  )}
                  <ul className="mt-2 flex flex-col gap-0.5 text-xs text-muted-foreground">
                    {recipe.lines.map((l) => (
                      <li key={l.line_no}>
                        {itemLabel(items.byId.get(l.inventory_item_id))}: {formatQty(l.base_quantity, items.byId.get(l.inventory_item_id)?.base_unit)} per portion
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {error && <p className="text-sm text-destructive">{error}</p>}
            </FieldGroup>
          )}
        </div>

        {editable && (
          <SheetFooter className="flex-row justify-between">
            {recipe ? (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2Icon data-icon="inline-start" />
                Remove
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={save} disabled={!valid || busy}>
              {busy && <Spinner data-icon="inline-start" />}
              {recipe ? 'Save new version' : 'Create recipe'}
            </Button>
          </SheetFooter>
        )}
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Remove recipe"
          description="Sales of this menu item will stop consuming by this recipe and fall back to its sale links."
          confirmLabel="Remove"
          destructive
          onConfirm={remove}
        />
      </SheetContent>
    </Sheet>
  )
}
