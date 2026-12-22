import { categoryMap } from './categories'
import { addMonthKey, daysInMonth, diffDays, monthEnd, monthKey, monthStart, monthsBetween, weekday } from './dates'
import { mean, median, stdev, sum } from './money'
import type { Category, Transaction } from './types'

/**
 * Definitions used everywhere:
 *   spend  = money out of expense categories, net of refunds posted to those categories
 *   income = money into income categories
 *   transfers and savings/investing are neither
 */

export interface Totals {
  income: number
  spend: number
  net: number
  /** `net / income`, or 0 when there was no income. */
  savingsRate: number
  count: number
}

export type CatMap = Map<string, Category>

export function flow(t: Transaction, cats: CatMap): 'income' | 'spend' | 'none' {
  const c = cats.get(t.categoryId)
  if (!c || c.kind === 'transfer') return 'none'
  if (c.kind === 'income') return t.amount > 0 ? 'income' : 'spend' // a reversal of income reduces income below
  return 'spend'
}

/** Positive cents spent by a transaction (negative for a refund). */
export const spendOf = (t: Transaction): number => -t.amount

export function inRange(txs: readonly Transaction[], from: string, to: string): Transaction[] {
  return txs.filter((t) => t.date >= from && t.date <= to)
}

export function totals(txs: readonly Transaction[], cats: CatMap): Totals {
  let income = 0, spend = 0, count = 0
  for (const t of txs) {
    const f = flow(t, cats)
    if (f === 'none') continue
    count++
    if (cats.get(t.categoryId)?.kind === 'income') income += t.amount
    else spend += spendOf(t)
  }
  const net = income - spend
  return { income, spend, net, savingsRate: income > 0 ? net / income : 0, count }
}

export const monthTotals = (txs: readonly Transaction[], cats: CatMap, key: string): Totals =>
  totals(inRange(txs, monthStart(key), monthEnd(key)), cats)

export interface MonthPoint extends Totals { month: string }

export function monthlySeries(txs: readonly Transaction[], cats: CatMap, from: string, to: string): MonthPoint[] {
  const by = new Map<string, Transaction[]>()
  for (const t of txs) {
    const k = monthKey(t.date)
    if (k < from || k > to) continue
    const list = by.get(k)
    if (list) list.push(t)
    else by.set(k, [t])
  }
  return monthsBetween(from, to).map((month) => ({ month, ...totals(by.get(month) ?? [], cats) }))
}

export interface CategorySlice { categoryId: string; amount: number; share: number; count: number }

/** Spend by category for a set of transactions, largest first. */
export function spendByCategory(txs: readonly Transaction[], cats: CatMap): CategorySlice[] {
  const m = new Map<string, { amount: number; count: number }>()
  for (const t of txs) {
    if (flow(t, cats) !== 'spend' || cats.get(t.categoryId)?.kind === 'income') continue
    const e = m.get(t.categoryId) ?? { amount: 0, count: 0 }
    e.amount += spendOf(t)
    e.count++
    m.set(t.categoryId, e)
  }
  const total = sum([...m.values()].map((v) => Math.max(0, v.amount)))
  return [...m.entries()]
    .map(([categoryId, v]) => ({ categoryId, amount: v.amount, count: v.count, share: total > 0 ? Math.max(0, v.amount) / total : 0 }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

export interface MerchantRow { merchant: string; amount: number; count: number; categoryId: string; last: string }

export function topMerchants(txs: readonly Transaction[], cats: CatMap, n = 8): MerchantRow[] {
  const m = new Map<string, MerchantRow & { cats: Map<string, number> }>()
  for (const t of txs) {
    if (flow(t, cats) !== 'spend' || cats.get(t.categoryId)?.kind === 'income') continue
    const e = m.get(t.merchant) ?? { merchant: t.merchant, amount: 0, count: 0, categoryId: t.categoryId, last: t.date, cats: new Map() }
    e.amount += spendOf(t)
    e.count++
    if (t.date > e.last) e.last = t.date
    e.cats.set(t.categoryId, (e.cats.get(t.categoryId) ?? 0) + 1)
    m.set(t.merchant, e)
  }
  return [...m.values()]
    .map((e) => ({ merchant: e.merchant, amount: e.amount, count: e.count, last: e.last, categoryId: [...e.cats.entries()].sort((a, b) => b[1] - a[1])[0]![0] }))
    .filter((e) => e.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n)
}

/** Spend per calendar day of one month (index 0 = day 1). */
export function dailySpend(txs: readonly Transaction[], cats: CatMap, key: string): number[] {
  const out = Array.from({ length: daysInMonth(Number(key.slice(0, 4)), Number(key.slice(5, 7))) }, () => 0)
  for (const t of inRange(txs, monthStart(key), monthEnd(key))) {
    if (flow(t, cats) === 'spend' && cats.get(t.categoryId)?.kind !== 'income') out[Number(t.date.slice(8, 10)) - 1]! += spendOf(t)
  }
  return out
}

/** Average spend by weekday (0 = Sunday) over a range, per occurrence of that weekday. */
export function weekdayAverages(txs: readonly Transaction[], cats: CatMap, from: string, to: string): number[] {
  const totalsByDay = Array(7).fill(0) as number[]
  const counts = Array(7).fill(0) as number[]
  for (let d = from, i = 0; d <= to && i < 4000; i++) {
    counts[weekday(d)]!++
    d = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + 1)).toISOString().slice(0, 10)
  }
  for (const t of inRange(txs, from, to)) {
    if (flow(t, cats) === 'spend' && cats.get(t.categoryId)?.kind !== 'income') totalsByDay[weekday(t.date)]! += spendOf(t)
  }
  return totalsByDay.map((v, i) => (counts[i]! ? v / counts[i]! : 0))
}

export interface Mover { categoryId: string; current: number; previous: number; delta: number; pct: number }

/** Category movers between two periods, biggest absolute change first. */
export function movers(cur: readonly Transaction[], prev: readonly Transaction[], cats: CatMap): Mover[] {
  const a = new Map(spendByCategory(cur, cats).map((s) => [s.categoryId, s.amount]))
  const b = new Map(spendByCategory(prev, cats).map((s) => [s.categoryId, s.amount]))
  const ids = new Set([...a.keys(), ...b.keys()])
  return [...ids]
    .map((categoryId) => {
      const current = a.get(categoryId) ?? 0
      const previous = b.get(categoryId) ?? 0
      return { categoryId, current, previous, delta: current - previous, pct: previous > 0 ? (current - previous) / previous : current > 0 ? 1 : 0 }
    })
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
}

export interface Anomaly { tx: Transaction; typical: number; ratio: number }

/** Charges far above what that category normally costs, judged against the prior months. */
export function findAnomalies(window: readonly Transaction[], history: readonly Transaction[], cats: CatMap, minAmount = 7500): Anomaly[] {
  const byCat = new Map<string, number[]>()
  for (const t of history) {
    if (flow(t, cats) === 'spend' && t.amount < 0 && cats.get(t.categoryId)?.kind === 'expense') {
      const l = byCat.get(t.categoryId) ?? []
      l.push(-t.amount)
      byCat.set(t.categoryId, l)
    }
  }
  const out: Anomaly[] = []
  for (const t of window) {
    if (t.amount >= 0 || cats.get(t.categoryId)?.kind !== 'expense') continue
    const base = byCat.get(t.categoryId)
    if (!base || base.length < 8) continue
    const med = median(base)
    const limit = Math.max(mean(base) + 3 * stdev(base), med * 3)
    if (-t.amount > limit && -t.amount >= minAmount) out.push({ tx: t, typical: med, ratio: -t.amount / Math.max(1, med) })
  }
  return out.sort((a, b) => b.ratio - a.ratio)
}

/** Same merchant and amount within two days: probably a double charge. */
export function findDuplicates(txs: readonly Transaction[], minAmount = 500): [Transaction, Transaction][] {
  const out: [Transaction, Transaction][] = []
  const spent = txs.filter((t) => t.amount <= -minAmount)
  const by = new Map<string, Transaction[]>()
  for (const t of spent) {
    const k = `${t.merchant}|${t.amount}|${t.accountId}`
    const l = by.get(k) ?? []
    l.push(t)
    by.set(k, l)
  }
  for (const l of by.values()) {
    l.sort((a, b) => a.date.localeCompare(b.date))
    for (let i = 1; i < l.length; i++) if (diffDays(l[i]!.date, l[i - 1]!.date) <= 2) out.push([l[i - 1]!, l[i]!])
  }
  return out
}

export interface DataRange { from: string; to: string }

export function dataRange(txs: readonly Transaction[]): DataRange | null {
  if (!txs.length) return null
  let from = txs[0]!.date, to = txs[0]!.date
  for (const t of txs) {
    if (t.date < from) from = t.date
    if (t.date > to) to = t.date
  }
  return { from, to }
}

export const catMapOf = categoryMap
export { addMonthKey }
