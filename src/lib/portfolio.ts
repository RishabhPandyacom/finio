import type { AssetKind, Instrument, Trade } from './types'

/**
 * Portfolio maths. Cost basis uses the average-cost method (what most brokers report for funds and crypto):
 * a sale realises the difference between its proceeds and the average cost of the units sold.
 */

export interface Holding {
  symbol: string
  currency: string
  quantity: number
  /** Remaining cost basis, including buy fees, in the instrument currency. */
  cost: number
  avgCost: number
  realized: number
  dividends: number
  fees: number
  firstDate: string
  lastDate: string
  trades: Trade[]
  /** A sale was larger than the units held; the excess was ignored. */
  oversold: boolean
}

const EPS = 1e-9
const ORDER: Record<Trade['type'], number> = { buy: 0, dividend: 1, sell: 2 }
export const sortTrades = (ts: readonly Trade[]): Trade[] => [...ts].sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.type] - ORDER[b.type])

export function buildHoldings(trades: readonly Trade[], upTo?: string): Holding[] {
  const by = new Map<string, Holding>()
  for (const t of sortTrades(trades)) {
    if (upTo && t.date > upTo) continue
    let h = by.get(t.symbol)
    if (!h) {
      h = { symbol: t.symbol, currency: t.currency, quantity: 0, cost: 0, avgCost: 0, realized: 0, dividends: 0, fees: 0, firstDate: t.date, lastDate: t.date, trades: [], oversold: false }
      by.set(t.symbol, h)
    }
    h.trades.push(t)
    h.lastDate = t.date
    h.fees += t.fees
    if (t.type === 'buy') {
      h.quantity += t.quantity
      h.cost += t.quantity * t.price + t.fees
    } else if (t.type === 'sell') {
      const q = Math.min(t.quantity, h.quantity)
      if (t.quantity > h.quantity + EPS) h.oversold = true
      const avg = h.quantity > EPS ? h.cost / h.quantity : 0
      h.realized += q * t.price - t.fees - q * avg
      h.cost -= q * avg
      h.quantity -= q
      if (h.quantity < EPS) { h.quantity = 0; h.cost = 0 }
    } else {
      h.dividends += t.price - t.fees
    }
    h.avgCost = h.quantity > EPS ? h.cost / h.quantity : 0
  }
  return [...by.values()]
}

export function quantityAt(trades: readonly Trade[], symbol: string, date: string): number {
  let q = 0
  for (const t of sortTrades(trades)) {
    if (t.symbol !== symbol || t.date > date) continue
    if (t.type === 'buy') q += t.quantity
    else if (t.type === 'sell') q = Math.max(0, q - t.quantity)
  }
  return q
}

export interface PriceLike { price: number; prevClose: number; currency: string }

export interface Valued extends Holding {
  name: string
  kind: AssetKind
  /** Latest price (instrument currency); falls back to average cost when no quote has arrived. */
  price: number
  priced: boolean
  /** All in home-currency cents from here. */
  value: number
  costBase: number
  dayChange: number
  unrealized: number
  totalReturn: number
  returnPct: number
  weight: number
}

export interface Totals { value: number; cost: number; dayChange: number; dayChangePct: number; unrealized: number; realized: number; dividends: number; totalReturn: number; returnPct: number; priced: boolean }

/**
 * Values holdings in home-currency cents. `fx(currency)` returns how many home units one unit of `currency` buys.
 */
export function valuate(hs: readonly Holding[], quotes: Readonly<Record<string, PriceLike | undefined>>, instruments: Readonly<Record<string, Instrument | undefined>>, fx: (cur: string) => number, asOf?: string): { rows: Valued[]; closed: Valued[]; totals: Totals } {
  const all: Valued[] = hs.map((h) => {
    const q = quotes[h.symbol]
    const inst = instruments[h.symbol]
    const rate = fx(h.currency)
    const price = q?.price ?? (h.avgCost || lastTradePrice(h))
    const c = (v: number): number => Math.round(v * rate * 100)
    const value = c(h.quantity * price)
    const costBase = c(h.cost)
    const unrealized = value - costBase
    const totalReturn = unrealized + c(h.realized) + c(h.dividends)
    const invested = c(h.trades.filter((t) => t.type === 'buy').reduce((a, t) => a + t.quantity * t.price + t.fees, 0))
    return {
      ...h, name: inst?.name ?? h.symbol, kind: inst?.kind ?? 'stock', price, priced: !!q,
      value, costBase, dayChange: q ? c(dayMove(h, q, asOf)) : 0, unrealized, totalReturn,
      returnPct: invested ? totalReturn / invested : 0, weight: 0,
    }
  })
  const rows = all.filter((r) => r.quantity > EPS).sort((a, b) => b.value - a.value)
  const closed = all.filter((r) => r.quantity <= EPS)
  const value = rows.reduce((a, r) => a + r.value, 0)
  for (const r of rows) r.weight = value ? r.value / value : 0
  const cost = rows.reduce((a, r) => a + r.costBase, 0)
  const dayChange = rows.reduce((a, r) => a + r.dayChange, 0)
  const realized = all.reduce((a, r) => a + Math.round(r.realized * fx(r.currency) * 100), 0)
  const dividends = all.reduce((a, r) => a + Math.round(r.dividends * fx(r.currency) * 100), 0)
  const unrealized = value - cost
  const totalReturn = unrealized + realized + dividends
  const invested = all.reduce((a, r) => a + Math.round(r.trades.filter((t) => t.type === 'buy').reduce((s, t) => s + t.quantity * t.price + t.fees, 0) * fx(r.currency) * 100), 0)
  return {
    rows, closed,
    totals: { value, cost, dayChange, dayChangePct: value - dayChange ? dayChange / (value - dayChange) : 0, unrealized, realized, dividends, totalReturn, returnPct: invested ? totalReturn / invested : 0, priced: rows.every((r) => r.priced) },
  }
}

/** Today's move: units held overnight move from the previous close; units bought today move from their purchase price. */
function dayMove(h: Holding, q: PriceLike, asOf?: string): number {
  if (!asOf) return h.quantity * (q.price - q.prevClose)
  let boughtToday = 0, fromCost = 0
  for (const t of h.trades) if (t.date === asOf && t.type === 'buy') { boughtToday += t.quantity; fromCost += t.quantity * (q.price - t.price) }
  const overnight = Math.max(0, h.quantity - boughtToday)
  return overnight * (q.price - q.prevClose) + Math.min(boughtToday, h.quantity) / (boughtToday || 1) * fromCost
}

const lastTradePrice = (h: Holding): number => [...h.trades].reverse().find((t) => t.type !== 'dividend')?.price ?? 0

export interface Slice { key: string; value: number }

export function allocationBy(rows: readonly Valued[], key: (r: Valued) => string): Slice[] {
  const m = new Map<string, number>()
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.value)
  return [...m].map(([k, v]) => ({ key: k, value: v })).sort((a, b) => b.value - a.value)
}

export interface History { t: number[]; c: number[] }
export interface PerfPoint { date: string; value: number; invested: number }

/** Close on or before `ms` (binary search). */
export function closeAt(h: History | undefined, ms: number): number | undefined {
  if (!h || !h.t.length || ms < h.t[0]! - 86400000 * 4) return undefined
  let lo = 0, hi = h.t.length - 1, ans = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (h.t[mid]! <= ms) { ans = mid; lo = mid + 1 } else hi = mid - 1 }
  return ans >= 0 ? h.c[ans] : h.c[0]
}

const endOfDay = (d: string): number => Date.parse(`${d}T23:59:59Z`)

/**
 * Value of the portfolio on each date (home cents), and the money put in so far (net of sales at cost).
 * Missing prices fall back to the most recent trade price, so the line never drops to zero for lack of data.
 */
export function performance(trades: readonly Trade[], dates: readonly string[], histories: Readonly<Record<string, History | undefined>>, fx: (cur: string) => number): PerfPoint[] {
  const sorted = sortTrades(trades)
  const qty = new Map<string, number>(), cost = new Map<string, number>(), last = new Map<string, number>(), cur = new Map<string, string>()
  let i = 0
  return dates.map((date) => {
    while (i < sorted.length && sorted[i]!.date <= date) {
      const t = sorted[i++]!
      cur.set(t.symbol, t.currency)
      const q = qty.get(t.symbol) ?? 0, c = cost.get(t.symbol) ?? 0
      if (t.type === 'buy') { qty.set(t.symbol, q + t.quantity); cost.set(t.symbol, c + t.quantity * t.price + t.fees); last.set(t.symbol, t.price) }
      else if (t.type === 'sell') { const s = Math.min(q, t.quantity); const avg = q ? c / q : 0; qty.set(t.symbol, q - s); cost.set(t.symbol, c - s * avg); last.set(t.symbol, t.price) }
    }
    let value = 0, invested = 0
    const ms = endOfDay(date)
    for (const [sym, q] of qty) {
      const rate = fx(cur.get(sym) ?? 'USD')
      const p = closeAt(histories[sym], ms) ?? last.get(sym) ?? 0
      value += q * p * rate
      invested += (cost.get(sym) ?? 0) * rate
    }
    return { date, value: Math.round(value * 100), invested: Math.round(invested * 100) }
  })
}
