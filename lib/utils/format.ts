import { config } from '@/lib/config'

const pkr = new Intl.NumberFormat('en-PK', {
  style: 'currency',
  currency: 'PKR',
  maximumFractionDigits: 0,
})

const compact = new Intl.NumberFormat('en-PK', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

export function formatCurrency(value: number) {
  return pkr.format(Math.round(value)).replace('PKR', 'Rs').replace(/\s/g, ' ')
}

/** Server money: integer minor units of `currency`. PKR keeps the app's "Rs" style. */
export function formatMoney(minor: number, currency = 'PKR') {
  if (currency === 'PKR') return formatCurrency(minor / 100)
  return new Intl.NumberFormat('en-PK', { style: 'currency', currency }).format(minor / 100)
}

/** Display an exact decimal quantity string from the API (never sent back). */
export function formatQty(value: string | null | undefined, unit?: string | null) {
  if (value == null || value === '') return '-'
  const n = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 3 }).format(Number(value))
  return unit ? `${n} ${unit}` : n
}

export function formatCompactCurrency(value: number) {
  return `Rs ${compact.format(value)}`
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat('en-PK').format(value)
}

export function formatPercent(value: number, digits = 0) {
  return `${value.toFixed(digits)}%`
}

export function formatDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(iso: string) {
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function formatRelative(iso: string) {
  const ref = new Date(`${config.referenceDate}T18:00:00`).getTime()
  const diff = Math.max(0, ref - new Date(iso).getTime())
  const mins = Math.round(diff / 60000)
  if (mins < 60) return `${Math.max(mins, 1)}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export function titleCase(value: string) {
  return value
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
