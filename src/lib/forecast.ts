import { addDays, diffDays, weekday } from './dates'
import { mean, stdev } from './money'
import { flow, type CatMap } from './analytics'
import { occurrencesBetween, type Recurring } from './recurring'
import type { Transaction } from './types'

export interface ForecastEvent { merchant: string; amount: number; categoryId: string }

export interface ForecastDay {
  date: string
  /** Expected balance at end of day. */
  balance: number
  /** One standard deviation of everyday spending either side. */
  low: number
  high: number
  events: ForecastEvent[]
}

export interface Forecast {
  asOf: string
  days: ForecastDay[]
  /** Lowest expected balance over the horizon. */
  lowest: { date: string; balance: number }
  endBalance: number
  /** Everyday (non-recurring) spend per day the model assumes. */
  dailyEveryday: number
  /** Most you can spend per day over the next 30 days and still stay above the buffer. */
  safePerDay: number
  /** First date the expected balance goes below zero, if any. */
  shortfallDate: string | null
  upcoming: { date: string; merchant: string; amount: number }[]
}

export interface ForecastInput {
  balance: number
  asOf: string
  horizon?: number
  recurring: readonly Recurring[]
  history: readonly Transaction[]
  cats: CatMap
  buffer?: number
  /** What-if: scale everyday spending (1 = as usual, 0.8 = spend 20% less). */
  everydayScale?: number
  /** What-if: recurring ids to leave out of the projection (a paused bill). Their past payments still do not count as everyday spending. */
  exclude?: ReadonlySet<string>
}

/**
 * Projects cash for the next `horizon` days from: today's balance, every active recurring bill and paycheck
 * on its due date, and a weekday-shaped estimate of everyday spending learned from the last 90 days.
 */
export function forecast(o: ForecastInput): Forecast {
  const horizon = o.horizon ?? 90
  const buffer = o.buffer ?? 0
  const active = o.recurring.filter((r) => r.status === 'active')
  const recurringIds = new Set(active.flatMap((r) => r.txIds))
  const from = addDays(o.asOf, -90)

  // Everyday spend = expense transactions in the last 90 days that are not part of a recurring stream.
  const perDay = new Map<string, number>()
  for (const t of o.history) {
    if (t.date <= from || t.date > o.asOf || recurringIds.has(t.id)) continue
    if (flow(t, o.cats) !== 'spend' || o.cats.get(t.categoryId)?.kind !== 'expense') continue
    perDay.set(t.date, (perDay.get(t.date) ?? 0) + -t.amount)
  }
  const samples: number[] = []
  const wd = Array.from({ length: 7 }, () => [] as number[])
  for (let i = 0; i < 90; i++) {
    const d = addDays(from, i + 1)
    const v = Math.max(0, perDay.get(d) ?? 0)
    samples.push(v)
    wd[weekday(d)]!.push(v)
  }
  const overall = mean(samples) * (o.everydayScale ?? 1)
  const factor = wd.map((xs) => (overall > 0 ? Math.min(2, Math.max(0.5, mean(xs) / overall)) : 1))
  const sigma = stdev(samples)

  const events = new Map<string, ForecastEvent[]>()
  for (const r of active) {
    if (o.exclude?.has(r.id)) continue
    for (const d of occurrencesBetween(r, o.asOf, addDays(o.asOf, horizon))) {
      const list = events.get(d) ?? []
      list.push({ merchant: r.merchant, amount: r.amount, categoryId: r.categoryId })
      events.set(d, list)
    }
  }

  const days: ForecastDay[] = []
  let bal = o.balance
  let committed = o.balance
  const committedPath: number[] = []
  let lowest = { date: o.asOf, balance: o.balance }
  let shortfall: string | null = null
  for (let i = 1; i <= horizon; i++) {
    const date = addDays(o.asOf, i)
    const ev = events.get(date) ?? []
    const evSum = ev.reduce((a, e) => a + e.amount, 0)
    const everyday = overall * factor[weekday(date)]!
    bal += evSum - everyday
    committed += evSum
    committedPath.push(committed)
    const band = sigma * Math.sqrt(i)
    days.push({ date, balance: Math.round(bal), low: Math.round(bal - band), high: Math.round(bal + band), events: ev })
    if (bal < lowest.balance) lowest = { date, balance: Math.round(bal) }
    if (shortfall === null && bal < 0) shortfall = date
  }

  let safe = Infinity
  for (let d = 1; d <= Math.min(30, horizon); d++) safe = Math.min(safe, (committedPath[d - 1]! - buffer) / d)

  const upcoming = [...events.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([date, evs]) => evs.map((e) => ({ date, merchant: e.merchant, amount: e.amount })))
    .slice(0, 12)

  return {
    asOf: o.asOf,
    days,
    lowest,
    endBalance: days[days.length - 1]?.balance ?? o.balance,
    dailyEveryday: Math.round(overall),
    safePerDay: Math.max(0, Math.floor(Number.isFinite(safe) ? safe : 0)),
    shortfallDate: shortfall,
    upcoming,
  }
}

/** Days until the balance (at the projected pace) is gone, or null when it never is. */
export function runwayDays(f: Forecast): number | null {
  return f.shortfallDate ? diffDays(f.shortfallDate, f.asOf) : null
}
