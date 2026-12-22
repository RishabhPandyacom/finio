/** Date helpers on ISO `YYYY-MM-DD` strings. All arithmetic is done in UTC so DST never shifts a day. */

export type ISODate = string

const pad = (n: number): string => String(n).padStart(2, '0')

export const iso = (y: number, m: number, d: number): ISODate => `${y}-${pad(m)}-${pad(d)}`

export function isValidYMD(y: number, m: number, d: number): boolean {
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1) return false
  return d <= daysInMonth(y, m)
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function parts(d: ISODate): { y: number; m: number; d: number } {
  return { y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)), d: Number(d.slice(8, 10)) }
}

const toUTC = (d: ISODate): number => {
  const p = parts(d)
  return Date.UTC(p.y, p.m - 1, p.d)
}
const fromUTC = (ms: number): ISODate => {
  const dt = new Date(ms)
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export const addDays = (d: ISODate, n: number): ISODate => fromUTC(toUTC(d) + n * 86400000)
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((toUTC(a) - toUTC(b)) / 86400000)

export function addMonths(d: ISODate, n: number): ISODate {
  const p = parts(d)
  const total = p.y * 12 + (p.m - 1) + n
  const y = Math.floor(total / 12)
  const m = (total % 12) + 1
  return iso(y, m, Math.min(p.d, daysInMonth(y, m)))
}

export const monthKey = (d: ISODate): string => d.slice(0, 7)
export const monthStart = (key: string): ISODate => `${key}-01`
export const monthEnd = (key: string): ISODate => {
  const [y, m] = key.split('-').map(Number) as [number, number]
  return iso(y, m, daysInMonth(y, m))
}
export const addMonthKey = (key: string, n: number): string => monthKey(addMonths(monthStart(key), n))

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let k = from; k <= to; k = addMonthKey(k, 1)) out.push(k)
  return out
}

/** 0 = Sunday … 6 = Saturday. */
export const weekday = (d: ISODate): number => new Date(toUTC(d)).getUTCDay()

export function today(): ISODate {
  const n = new Date()
  return iso(n.getFullYear(), n.getMonth() + 1, n.getDate())
}

export function formatDate(d: ISODate, locale = 'en-US', style: 'short' | 'long' | 'day' | 'monthYear' = 'short'): string {
  const dt = new Date(toUTC(d))
  const base: Intl.DateTimeFormatOptions = { timeZone: 'UTC' }
  switch (style) {
    case 'long': return dt.toLocaleDateString(locale, { ...base, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    case 'day': return dt.toLocaleDateString(locale, { ...base, month: 'short', day: 'numeric' })
    case 'monthYear': return dt.toLocaleDateString(locale, { ...base, month: 'long', year: 'numeric' })
    default: return dt.toLocaleDateString(locale, { ...base, month: 'short', day: 'numeric', year: 'numeric' })
  }
}

export function formatMonth(key: string, locale = 'en-US', style: 'long' | 'short' = 'long'): string {
  return new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1)).toLocaleDateString(locale, {
    timeZone: 'UTC',
    month: style === 'long' ? 'long' : 'short',
    year: style === 'long' ? 'numeric' : '2-digit',
  })
}

/** "3 days ago", "in 5 days", "today". */
export function relativeDays(d: ISODate, from: ISODate = today()): string {
  const n = diffDays(d, from)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}
