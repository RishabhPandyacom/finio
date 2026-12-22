import { addDays, addMonths, diffDays } from './dates'
import { mean, median, stdev } from './money'
import type { CatMap } from './analytics'
import type { Transaction } from './types'

export type Cadence = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'

export interface Recurring {
  id: string
  merchant: string
  categoryId: string
  accountId: string
  direction: 'in' | 'out'
  cadence: Cadence
  intervalDays: number
  /** Typical charge in cents (signed). */
  amount: number
  lastAmount: number
  lastDate: string
  nextDate: string
  occurrences: number
  /** Positive cents per month / per year, whichever direction. */
  monthly: number
  annual: number
  confidence: number
  /** Amount drifts month to month (utilities). */
  variable: boolean
  status: 'active' | 'lapsed'
  priceChange?: { from: number; to: number; pct: number }
  txIds: string[]
}

const CADENCES: { name: Cadence; days: number; min: number; max: number; occ: number }[] = [
  { name: 'weekly', days: 7, min: 6, max: 8, occ: 4 },
  { name: 'biweekly', days: 14, min: 12, max: 16, occ: 4 },
  { name: 'monthly', days: 30.44, min: 26, max: 35, occ: 3 },
  { name: 'quarterly', days: 91, min: 84, max: 98, occ: 3 },
  { name: 'yearly', days: 365, min: 350, max: 380, occ: 2 },
]

interface Group { merchant: string; categoryId: string; accountId: string; direction: 'in' | 'out'; txs: Transaction[] }

function evaluate(g: Group, txs: Transaction[], strictAmount: boolean, asOf: string): Recurring | null {
  if (txs.length < 2) return null
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date))
  // Collapse same-day duplicates (a split charge) so they do not look like a zero-day interval.
  const days = sorted.filter((t, i) => i === 0 || t.date !== sorted[i - 1]!.date)
  if (days.length < 2) return null
  const intervals = days.slice(1).map((t, i) => diffDays(t.date, days[i]!.date))
  const m = median(intervals)
  const cad = CADENCES.find((c) => m >= c.min && m <= c.max)
  if (!cad || days.length < cad.occ) return null
  const tol = Math.max(2.5, m * 0.14)
  const regular = intervals.filter((d) => Math.abs(d - m) <= tol || Math.abs(d - 2 * m) <= tol).length / intervals.length
  if (regular < 0.75) return null
  const abs = sorted.map((t) => Math.abs(t.amount))
  const mu = mean(abs)
  const cv = mu > 0 ? stdev(abs) / mu : 0
  if (strictAmount ? cv > 0.12 : cv > 0.45) return null

  const last = sorted[sorted.length - 1]!
  const recent = abs.slice(-3)
  const typical = Math.round(median(recent)) * (g.direction === 'in' ? 1 : -1)
  // Most recent price move (>= 3%) among the last eight charges of a fixed-price stream.
  let change: Recurring['priceChange']
  if (strictAmount) {
    for (let i = abs.length - 1; i >= Math.max(1, abs.length - 8); i--) {
      const was = abs[i - 1]!
      if (was > 0 && Math.abs(abs[i]! - was) / was >= 0.03) { change = { from: was, to: abs[i]!, pct: (abs[i]! - was) / was }; break }
    }
  }
  const monthsFactor = 30.44 / (cad.name === 'monthly' ? 30.44 : cad.days)
  const monthly = Math.round(Math.abs(typical) * monthsFactor)
  const nextDate = cad.name === 'monthly' ? addMonths(last.date, 1) : cad.name === 'quarterly' ? addMonths(last.date, 3) : cad.name === 'yearly' ? addMonths(last.date, 12) : addDays(last.date, cad.days)
  const interval = diffDays(nextDate, last.date)
  const status = diffDays(asOf, last.date) > interval * 1.6 + 5 ? 'lapsed' : 'active'
  const confidence = Math.min(1, regular * Math.min(1, days.length / 5) * (1 - Math.min(cv, 0.5) / 2))
  return {
    id: `${g.direction}|${g.merchant}|${g.accountId}|${strictAmount ? Math.round(median(abs) / 100) : 'v'}`,
    merchant: g.merchant,
    categoryId: g.categoryId,
    accountId: g.accountId,
    direction: g.direction,
    cadence: cad.name,
    intervalDays: interval,
    amount: typical,
    lastAmount: last.amount,
    lastDate: last.date,
    nextDate,
    occurrences: days.length,
    monthly,
    annual: monthly * 12,
    confidence,
    variable: cv > 0.06 && !change,
    status,
    priceChange: change,
    txIds: sorted.map((t) => t.id),
  }
}

/** Cluster charges whose amounts sit within 12% (or $1.50) of each other. */
function clusterByAmount(txs: Transaction[]): Transaction[][] {
  const sorted = [...txs].sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount))
  const out: Transaction[][] = []
  for (const t of sorted) {
    const cur = out[out.length - 1]
    const ref = cur ? Math.abs(cur[Math.floor(cur.length / 2)]!.amount) : 0
    if (cur && Math.abs(Math.abs(t.amount) - ref) <= Math.max(ref * 0.12, 150)) cur.push(t)
    else out.push([t])
  }
  return out
}

/** Find repeating charges and income: subscriptions, bills, rent, salary. */
export function detectRecurring(txs: readonly Transaction[], cats: CatMap, asOf: string): Recurring[] {
  const groups = new Map<string, Group>()
  for (const t of txs) {
    const cat = cats.get(t.categoryId)
    if (!cat || cat.kind === 'transfer' || t.amount === 0) continue
    const direction = t.amount > 0 ? 'in' : 'out'
    const key = `${direction}|${t.merchant}|${t.accountId}`
    const g = groups.get(key) ?? { merchant: t.merchant, categoryId: t.categoryId, accountId: t.accountId, direction, txs: [] }
    g.txs.push(t)
    groups.set(key, g)
  }
  const found: Recurring[] = []
  for (const g of groups.values()) {
    if (g.txs.length < 2) continue
    // 1. one fixed-price stream (also catches price rises), 2. several plans from one merchant, 3. a variable bill.
    const strict = evaluate(g, g.txs, true, asOf)
    if (strict) { found.push(strict); continue }
    const clusters = clusterByAmount(g.txs).filter((c) => c.length >= 2).map((c) => evaluate(g, c, true, asOf)).filter((r): r is Recurring => !!r)
    if (clusters.length) { found.push(...clusters); continue }
    const loose = evaluate(g, g.txs, false, asOf)
    if (loose) found.push(loose)
  }
  return found.sort((a, b) => b.monthly - a.monthly)
}

/** Occurrences of one recurring item inside (from, to]. */
export function occurrencesBetween(r: Recurring, from: string, to: string): string[] {
  const out: string[] = []
  let d = r.nextDate
  let guard = 0
  while (d <= to && guard++ < 500) {
    if (d > from) out.push(d)
    d = r.cadence === 'monthly' ? addMonths(d, 1) : r.cadence === 'quarterly' ? addMonths(d, 3) : r.cadence === 'yearly' ? addMonths(d, 12) : addDays(d, r.intervalDays)
  }
  return out
}

export const CADENCE_LABEL: Record<Cadence, string> = { weekly: 'Weekly', biweekly: 'Every 2 weeks', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' }
