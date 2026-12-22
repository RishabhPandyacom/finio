import { isValidYMD, iso } from '../dates'
import type { ISODate } from '../dates'

/** Parse a bank-formatted amount into integer cents. Returns null when it is not a number. */
export function parseAmount(raw: string | undefined | null): number | null {
  if (raw == null) return null
  let s = String(raw).replace(/[  \s]/g, '').trim()
  if (!s) return null
  let neg = false
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1) }
  const dr = /(dr|debit)$/i.test(s)
  const cr = /(cr|credit)$/i.test(s)
  s = s.replace(/(dr|cr|debit|credit)$/i, '')
  s = s.replace(/^(us|a|c|nz|hk|s)?[$€£¥₹]|^(usd|aud|cad|gbp|eur|nzd)/i, '').replace(/[$€£¥₹]|(usd|aud|cad|gbp|eur|nzd)$/i, '')
  if (s.startsWith('−') || s.startsWith('–')) s = '-' + s.slice(1)
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1) } else if (s.startsWith('+')) s = s.slice(1)
  if (s.endsWith('-')) { neg = !neg; s = s.slice(0, -1) }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null

  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  let decimalSep: ',' | '.' | null = null
  const commas = (s.match(/,/g) ?? []).length
  const dots = (s.match(/\./g) ?? []).length
  if (lastComma >= 0 && lastDot >= 0) decimalSep = lastComma > lastDot ? ',' : '.'
  else if (commas === 1 && dots === 0) {
    const after = s.length - lastComma - 1
    decimalSep = after === 3 && !s.startsWith('0') ? null : ',' // "1,234" is thousands, "12,34" is decimal
  } else if (dots === 1 && commas === 0) decimalSep = '.'
  let normal: string
  if (decimalSep === ',') normal = s.replace(/\./g, '').replace(',', '.')
  else if (decimalSep === '.') normal = s.replace(/,/g, '')
  else normal = s.replace(/[.,]/g, '')
  const n = Number(normal)
  if (!Number.isFinite(n)) return null
  let cents = Math.round(n * 100)
  if (neg) cents = -cents
  if (dr && cents > 0) cents = -cents
  if (cr && cents < 0) cents = -cents
  return cents === 0 ? 0 : cents
}

export type DateOrder = 'MDY' | 'DMY'

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
}

const fullYear = (y: number, digits: number): number => (digits <= 2 ? (y < 70 ? 2000 + y : 1900 + y) : y)

export interface NumericDate { a: number; b: number; y: number }

function numericParts(s: string): NumericDate | null {
  const m = /^(\d{1,2})[/.\-'\s](\d{1,2})[/.\-'\s](\d{2}|\d{4})$/.exec(s)
  if (!m) return null
  return { a: Number(m[1]), b: Number(m[2]), y: fullYear(Number(m[3]), m[3]!.length) }
}

/** Parse one date. Unambiguous formats ignore `order`. */
export function parseDate(raw: string | undefined | null, order: DateOrder = 'MDY'): ISODate | null {
  if (raw == null) return null
  let s = String(raw).trim()
  if (!s) return null
  s = s.replace(/[T\s]\d{1,2}:\d{2}.*$/, '').replace(/\s*\(.*\)$/, '').trim() // strip time
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)
  if (m) return isValidYMD(+m[1]!, +m[2]!, +m[3]!) ? iso(+m[1]!, +m[2]!, +m[3]!) : null
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s)
  if (m) return isValidYMD(+m[1]!, +m[2]!, +m[3]!) ? iso(+m[1]!, +m[2]!, +m[3]!) : null
  const n = numericParts(s)
  if (n) {
    const [mo, d] = order === 'MDY' ? [n.a, n.b] : [n.b, n.a]
    if (isValidYMD(n.y, mo, d)) return iso(n.y, mo, d)
    // A day above 12 settles the order even when the caller guessed wrong.
    if (isValidYMD(n.y, n.a, n.b) && n.b > 12) return iso(n.y, n.a, n.b)
    if (isValidYMD(n.y, n.b, n.a) && n.a > 12) return iso(n.y, n.b, n.a)
    return null
  }
  // 15 Mar 2026, 15-Mar-26, Mar 15, 2026, March 15 2026, 15 March 2026
  m = /^(\d{1,2})[\s\-/.]([A-Za-z]{3,9})[\s\-/.,]+(\d{2}|\d{4})$/.exec(s)
  if (m && MONTHS[m[2]!.toLowerCase()]) {
    const y = fullYear(+m[3]!, m[3]!.length), mo = MONTHS[m[2]!.toLowerCase()]!
    return isValidYMD(y, mo, +m[1]!) ? iso(y, mo, +m[1]!) : null
  }
  m = /^([A-Za-z]{3,9})\.?[\s\-/.]+(\d{1,2})(?:st|nd|rd|th)?[\s,\-/.]+(\d{2}|\d{4})$/.exec(s)
  if (m && MONTHS[m[1]!.toLowerCase()]) {
    const y = fullYear(+m[3]!, m[3]!.length), mo = MONTHS[m[1]!.toLowerCase()]!
    return isValidYMD(y, mo, +m[2]!) ? iso(y, mo, +m[2]!) : null
  }
  return null
}

export interface DateDetection {
  order: DateOrder
  /** True when every numeric sample is valid either way, so the order is a guess. */
  ambiguous: boolean
  /** Fraction of samples that parsed. */
  rate: number
}

/** Decide MDY vs DMY from a column of samples. Day > 12 anywhere settles it. */
export function detectDateOrder(samples: readonly string[], prefer: DateOrder = 'MDY'): DateDetection {
  let sawA = false, sawB = false, numeric = 0, ok = 0
  for (const raw of samples) {
    const s = raw.trim().replace(/[T\s]\d{1,2}:\d{2}.*$/, '')
    const n = numericParts(s)
    if (n) {
      numeric++
      if (n.a > 12) sawA = true
      if (n.b > 12) sawB = true
    }
    if (parseDate(s, prefer) ?? parseDate(s, prefer === 'MDY' ? 'DMY' : 'MDY')) ok++
  }
  const rate = samples.length ? ok / samples.length : 0
  if (sawA && !sawB) return { order: 'DMY', ambiguous: false, rate }
  if (sawB && !sawA) return { order: 'MDY', ambiguous: false, rate }
  return { order: prefer, ambiguous: numeric > 0 && !sawA && !sawB, rate }
}

/** Normalised text used inside de-duplication keys. */
export const normDesc = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 60)
