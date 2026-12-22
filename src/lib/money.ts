/** Money helpers. Amounts are integer cents everywhere inside the app. */

const cache = new Map<string, Intl.NumberFormat>()

function nf(currency: string, locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${currency}|${JSON.stringify(opts)}`
  let f = cache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(locale, { style: 'currency', currency, ...opts })
    cache.set(key, f)
  }
  return f
}

export interface Fmt {
  currency: string
  locale: string
}

export const DEFAULT_FMT: Fmt = { currency: 'USD', locale: 'en-US' }

/** `$1,234.56`. */
export function money(cents: number, fmt: Fmt = DEFAULT_FMT, opts: { cents?: boolean; sign?: boolean } = {}): string {
  const showCents = opts.cents ?? true
  const v = cents / 100
  const out = nf(fmt.currency, fmt.locale, {
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(Math.abs(v))
  if (v < 0) return `−${out}`
  if (opts.sign && v > 0) return `+${out}`
  return out
}

/** `$1.2K`, `$3.4M`. For tight spaces and chart axes. */
export function compact(cents: number, fmt: Fmt = DEFAULT_FMT): string {
  const v = cents / 100
  const abs = Math.abs(v)
  const out = nf(fmt.currency, fmt.locale, { notation: 'compact', maximumFractionDigits: abs < 1000 ? 0 : 1 }).format(abs)
  return v < 0 ? `−${out}` : out
}

export function percent(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '–'
  return `${(n * 100).toFixed(digits)}%`
}

export function toCents(dollars: number): number {
  return Math.round(dollars * 100 + Number.EPSILON * Math.sign(dollars))
}

export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
export const mean = (xs: readonly number[]): number => (xs.length ? sum(xs) / xs.length : 0)

export function median(xs: readonly number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

export function stdev(xs: readonly number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1))
}

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/** Parse a user-typed amount like `1,234.5`, `$12`, `(40)` into cents, or null. */
export function parseCentsInput(s: string): number | null {
  const t = s.trim().replace(/[$€£¥\s]/g, '')
  if (!t) return null
  const neg = /^\(.*\)$/.test(t) || t.startsWith('-') || t.startsWith('−')
  const n = Number(t.replace(/[(),−-]/g, '').replace(/,/g, ''))
  if (!Number.isFinite(n)) return null
  return toCents(neg ? -n : n)
}

/** Cents as an editable string: 12345 -> "123.45", 12300 -> "123". */
export function centsToInput(cents: number): string {
  const v = cents / 100
  return Number.isInteger(v) ? String(v) : v.toFixed(2)
}
