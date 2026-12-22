import { useEffect, useMemo, useState } from 'react'
import { fxSymbol, type Quote, type Range, type Series } from '../lib/market/api'
import { buildHoldings, performance, valuate, type History } from '../lib/portfolio'
import type { Instrument } from '../lib/types'
import { useMarket } from '../store/market'
import { useStore } from '../store/useStore'
import { addDays, today } from '../lib/dates'
import { EXCHANGE, guessHomeMarket, type Exchange } from '../lib/market/exchanges'

/** The user's home exchange: chosen in Settings, otherwise detected from their time zone. */
export function useHomeMarket(): Exchange {
  const id = useStore((s) => s.settings.market)
  return useMemo(() => EXCHANGE[id || guessHomeMarket()] ?? EXCHANGE.US!, [id])
}

/** Subscribe to live quotes for these symbols while the component is mounted. */
export function useQuotes(symbols: readonly string[]): Record<string, Quote | undefined> {
  const key = useMemo(() => [...new Set(symbols.filter(Boolean))].sort().join(','), [symbols])
  const subscribe = useMarket((s) => s.subscribe)
  useEffect(() => (key ? subscribe(key.split(',')) : undefined), [key, subscribe])
  return useMarket((s) => s.quotes)
}

/** A chart series, fetched (and cached) on demand. */
export function useSeries(symbol: string | undefined, range: Range): { data?: Series; loading: boolean; error?: string } {
  const load = useMarket((s) => s.loadChart)
  const hit = useMarket((s) => (symbol ? s.charts[`${symbol}|${range}`] : undefined))
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!symbol) return
    let live = true
    setLoading(true)
    void load(symbol, range).finally(() => { if (live) setLoading(false) })
    const t = range === '1d' ? setInterval(() => void load(symbol, range), 60_000) : undefined
    return () => { live = false; if (t) clearInterval(t) }
  }, [symbol, range, load])
  return { data: hit?.data, loading: loading && !hit?.data, error: hit?.data ? undefined : hit?.error }
}

/**
 * Home-currency converter fed by live FX quotes. Both directions are watched because quotes carry four decimals:
 * JPY→AUD reads 0.0096 (1% off), while AUD→JPY reads 104.17, so the larger side is inverted for precision.
 */
export function useFx(currencies: readonly string[]): { fx: (c: string) => number; missing: string[] } {
  const base = useStore((s) => s.settings.currency)
  const foreign = useMemo(() => [...new Set(currencies)].filter((c) => c && c !== base), [currencies, base])
  const pairs = useMemo(() => foreign.flatMap((c) => [fxSymbol(c, base), fxSymbol(base, c)]), [foreign, base])
  const quotes = useQuotes(pairs)
  return useMemo(() => {
    const missing: string[] = []
    const rate = (c: string): number | undefined => {
      if (c === base) return 1
      const direct = quotes[fxSymbol(c, base)]?.price, inverse = quotes[fxSymbol(base, c)]?.price
      if (direct && direct >= 1) return direct
      if (inverse && inverse > 0) return 1 / inverse
      return direct
    }
    for (const c of foreign) if (rate(c) === undefined) missing.push(c)
    return { fx: (c: string) => rate(c) ?? 1, missing }
  }, [quotes, base, foreign])
}

export function useInstruments(): Record<string, Instrument | undefined> {
  const list = useStore((s) => s.instruments)
  const quotes = useMarket((s) => s.quotes)
  return useMemo(() => {
    const m: Record<string, Instrument> = {}
    for (const q of Object.values(quotes)) m[q.symbol] = { id: q.symbol, name: q.name, kind: q.kind, currency: q.currency, exchange: q.exchange }
    for (const i of list) m[i.id] = { ...m[i.id], ...i, name: i.name || m[i.id]?.name || i.id }
    return m
  }, [list, quotes])
}

/** Holdings valued at live prices, in home-currency cents. */
export function usePortfolio() {
  const trades = useStore((s) => s.trades)
  const holdings = useMemo(() => buildHoldings(trades), [trades])
  const open = useMemo(() => holdings.filter((h) => h.quantity > 0).map((h) => h.symbol), [holdings])
  const currencies = useMemo(() => holdings.map((h) => h.currency), [holdings])
  const quotes = useQuotes(open)
  const { fx, missing } = useFx(currencies)
  const inst = useInstruments()
  const v = useMemo(() => valuate(holdings, quotes, inst, fx, today()), [holdings, quotes, inst, fx])
  const base = useStore((s) => s.settings.currency)
  return { trades, holdings, quotes, fx, fxMissing: missing, inst, base, ...v }
}

/** Daily (or weekly) portfolio value back to `from`, from real closes. */
export function usePerformance(from: string | undefined) {
  const trades = useStore((s) => s.trades)
  const symbols = useMemo(() => [...new Set(trades.map((t) => t.symbol))], [trades])
  const first = useMemo(() => trades.reduce<string | undefined>((a, t) => (!a || t.date < a ? t.date : a), undefined), [trades])
  const end = today()
  const start = from && first && from > first ? from : first
  const long = !!start && start < addDays(end, -720)
  const range: Range = long ? '5y' : '2y'
  const load = useMarket((s) => s.loadChart)
  const charts = useMarket((s) => s.charts)
  const enabled = useMarket((s) => s.enabled)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    setReady(false)
    void Promise.all(symbols.map((s) => load(s, range))).finally(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [symbols, range, load, enabled])
  const { fx } = useFx(useMemo(() => [...new Set(trades.map((t) => t.currency))], [trades]))
  const points = useMemo(() => {
    if (!start) return []
    const hist: Record<string, History | undefined> = {}
    for (const s of symbols) hist[s] = charts[`${s}|${range}`]?.data
    const step = long ? 7 : 1
    const dates: string[] = []
    for (let d = start; d <= end; d = addDays(d, step)) dates.push(d)
    if (dates[dates.length - 1] !== end) dates.push(end)
    return performance(trades, dates, hist, fx)
  }, [start, end, symbols, charts, range, long, trades, fx])
  return { points, ready, first }
}

/** Month-end portfolio values for net worth, from monthly closes. */
export function useInvestmentHistory(): ((monthEnd: string) => number) | undefined {
  const trades = useStore((s) => s.trades)
  const first = useMemo(() => trades.reduce<string | undefined>((a, t) => (!a || t.date < a ? t.date : a), undefined), [trades])
  const { points } = usePerformance(first)
  return useMemo(() => {
    if (!trades.length) return undefined
    const by = new Map(points.map((p) => [p.date, p.value]))
    const dates = points.map((p) => p.date)
    return (monthEnd: string) => {
      if (by.has(monthEnd)) return by.get(monthEnd)!
      let lo = 0, hi = dates.length - 1, ans = -1
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (dates[mid]! <= monthEnd) { ans = mid; lo = mid + 1 } else hi = mid - 1 }
      return ans >= 0 ? points[ans]!.value : 0
    }
  }, [points, trades.length])
}
