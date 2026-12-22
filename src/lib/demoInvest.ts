import { addDays, addMonths, iso, parts, weekday } from './dates'
import type { Instrument, PriceAlert, Trade, WatchItem } from './types'

/** Prices used when sample data is built offline. Online, real historical closes replace them. */
const FALLBACK: Record<string, number> = { VOO: 560, AAPL: 230, NVDA: 140, MSFT: 440, 'BTC-USD': 80000, 'ETH-USD': 3000, 'ASML.AS': 650, '7203.T': 2800 }

export const DEMO_INSTRUMENTS: Instrument[] = [
  { id: 'VOO', name: 'Vanguard S&P 500 ETF', kind: 'etf', currency: 'USD', exchange: 'NYSEArca' },
  { id: 'AAPL', name: 'Apple Inc.', kind: 'stock', currency: 'USD', exchange: 'NasdaqGS' },
  { id: 'NVDA', name: 'NVIDIA Corporation', kind: 'stock', currency: 'USD', exchange: 'NasdaqGS' },
  { id: 'MSFT', name: 'Microsoft Corporation', kind: 'stock', currency: 'USD', exchange: 'NasdaqGS' },
  { id: 'BTC-USD', name: 'Bitcoin', kind: 'crypto', currency: 'USD', exchange: 'CCC' },
  { id: 'ETH-USD', name: 'Ethereum', kind: 'crypto', currency: 'USD', exchange: 'CCC' },
  { id: 'ASML.AS', name: 'ASML Holding N.V.', kind: 'stock', currency: 'EUR', exchange: 'Amsterdam' },
  { id: '7203.T', name: 'Toyota Motor Corporation', kind: 'stock', currency: 'JPY', exchange: 'Tokyo' },
]
const CUR = Object.fromEntries(DEMO_INSTRUMENTS.map((i) => [i.id, i.currency]))
export const DEMO_SYMBOLS = DEMO_INSTRUMENTS.map((i) => i.id)
export const DEMO_WATCH = ['TSLA', 'SHEL.L', '0700.HK', 'RELIANCE.NS', '005930.KS', 'SAP.DE', 'SOL-USD']

/** Next weekday on or after `d` (stocks only trade Monday to Friday). */
const tradingDay = (d: string): string => { let x = d; while (weekday(x) === 0 || weekday(x) === 6) x = addDays(x, 1); return x }
const round = (v: number, dp: number): number => Math.round(v * 10 ** dp) / 10 ** dp

/**
 * A year and a bit of believable investing: a monthly index-fund habit, a few single stocks, a partial
 * NVIDIA sale and some crypto. `priceAt` returns a real close when available.
 */
export function demoInvestments(asOf: string, priceAt: (symbol: string, date: string) => number | undefined = () => undefined): { trades: Trade[]; instruments: Instrument[]; watchlist: WatchItem[]; alerts: PriceAlert[] } {
  let seq = 0
  const trades: Trade[] = []
  const p = (s: string, d: string, drift: number): number => priceAt(s, d) ?? FALLBACK[s]! * drift
  const add = (symbol: string, date: string, type: Trade['type'], quantity: number, price: number, fees = 0): void => {
    if (date > asOf) return
    trades.push({ id: `demo-tr-${++seq}`, symbol, date, type, quantity, price: round(price, 2), fees: round(fees, 2), currency: CUR[symbol] ?? 'USD', key: `demo|${seq}` })
  }
  const m = (n: number, day: number, stock = true): string => { const d = addMonths(asOf, -n); const x = iso(parts(d).y, parts(d).m, day); return stock ? tradingDay(x) : x }

  for (let i = 14; i >= 0; i--) {
    const d = m(i, 3)
    if (d <= asOf) add('VOO', d, 'buy', round(500 / p('VOO', d, 1 - i * 0.012), 4), p('VOO', d, 1 - i * 0.012))
  }
  for (const i of [11, 8, 5, 2]) {
    const d = m(i, 26)
    const held = trades.filter((t) => t.symbol === 'VOO' && t.date <= d).reduce((a, t) => a + t.quantity, 0)
    add('VOO', d, 'dividend', 0, held * p('VOO', d, 1 - i * 0.012) * 0.0031)
  }
  add('AAPL', m(13, 9), 'buy', 15, p('AAPL', m(13, 9), 0.9))
  add('AAPL', m(7, 14), 'buy', 10, p('AAPL', m(7, 14), 0.96))
  add('NVDA', m(12, 5), 'buy', 30, p('NVDA', m(12, 5), 0.82))
  add('NVDA', m(3, 18), 'sell', 10, p('NVDA', m(3, 18), 1.04))
  add('MSFT', m(10, 21), 'buy', 8, p('MSFT', m(10, 21), 0.95))
  for (const [i, usd] of [[14, 1500], [6, 500]] as const) {
    const d = m(i, 12, false)
    const px = p('BTC-USD', d, 0.85)
    add('BTC-USD', d, 'buy', round((usd * 0.985) / px, 6), px, usd * 0.015)
  }
  // A global investor: a Dutch chipmaker in euros and a Japanese carmaker in yen.
  add('ASML.AS', m(11, 12), 'buy', 3, p('ASML.AS', m(11, 12), 0.95))
  add('7203.T', m(8, 20), 'buy', 100, p('7203.T', m(8, 20), 0.97))
  const ed = m(9, 2, false)
  add('ETH-USD', ed, 'buy', round((800 * 0.985) / p('ETH-USD', ed, 0.9), 5), p('ETH-USD', ed, 0.9), 12)

  const now = (s: string): number => priceAt(s, asOf) ?? FALLBACK[s]!
  const alerts: PriceAlert[] = [
    { id: 'demo-al-1', symbol: 'NVDA', op: 'below', price: round(now('NVDA') * 0.9, 2), createdAt: Date.now() },
    { id: 'demo-al-2', symbol: 'BTC-USD', op: 'above', price: round(now('BTC-USD') * 1.1, -2), createdAt: Date.now() },
  ]
  return { trades, instruments: DEMO_INSTRUMENTS.map((x) => ({ ...x })), watchlist: DEMO_WATCH.map((id, i) => ({ id, addedAt: Date.now() - i })), alerts }
}
