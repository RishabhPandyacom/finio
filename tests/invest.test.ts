import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { demoInvestments } from '../src/lib/demoInvest'
import { actionOf, analyseTrades, readTrades } from '../src/lib/import/trades'
import { due } from '../src/lib/market/alerts'
import { usSession } from '../src/lib/market/hours'
import { allocationBy, buildHoldings, closeAt, performance, quantityAt, valuate } from '../src/lib/portfolio'
import type { Trade } from '../src/lib/types'

let n = 0
const tr = (symbol: string, date: string, type: Trade['type'], quantity: number, price: number, fees = 0, currency = 'USD'): Trade =>
  ({ id: `t${++n}`, symbol, date, type, quantity, price, fees, currency, key: `k${n}` })

describe('holdings (average cost)', () => {
  const trades = [
    tr('AAA', '2026-01-05', 'buy', 10, 100, 1),
    tr('AAA', '2026-02-05', 'buy', 10, 120, 1),
    tr('AAA', '2026-03-05', 'sell', 5, 150, 2),
    tr('AAA', '2026-03-20', 'dividend', 0, 7.5),
    tr('BBB', '2026-01-10', 'buy', 2, 50),
    tr('BBB', '2026-04-10', 'sell', 2, 40),
  ]
  const hs = buildHoldings(trades)
  const a = hs.find((h) => h.symbol === 'AAA')!
  it('averages cost including fees and realises gains on sale', () => {
    expect(a.quantity).toBe(15)
    // cost 2202 for 20 units → 110.1 each. Sold 5 at 150 less 2 fee: 748 - 550.5 = 197.5
    expect(a.realized).toBeCloseTo(197.5, 6)
    expect(a.avgCost).toBeCloseTo(110.1, 6)
    expect(a.cost).toBeCloseTo(1651.5, 6)
    expect(a.dividends).toBe(7.5)
  })
  it('closes a position completely and keeps the realised loss', () => {
    const b = hs.find((h) => h.symbol === 'BBB')!
    expect(b.quantity).toBe(0)
    expect(b.cost).toBe(0)
    expect(b.realized).toBeCloseTo(-20, 6)
  })
  it('ignores overselling and flags it', () => {
    const h = buildHoldings([tr('C', '2026-01-01', 'buy', 1, 10), tr('C', '2026-01-02', 'sell', 3, 12)])[0]!
    expect(h.quantity).toBe(0)
    expect(h.oversold).toBe(true)
    expect(h.realized).toBeCloseTo(2, 6)
  })
  it('processes same-day buys before sells', () => {
    const h = buildHoldings([tr('D', '2026-01-01', 'sell', 1, 12), tr('D', '2026-01-01', 'buy', 1, 10)])[0]!
    expect(h.oversold).toBe(false)
    expect(h.realized).toBeCloseTo(2, 6)
  })
  it('knows the quantity held on a date', () => {
    expect(quantityAt(trades, 'AAA', '2026-02-10')).toBe(20)
    expect(quantityAt(trades, 'AAA', '2026-03-10')).toBe(15)
    expect(quantityAt(trades, 'AAA', '2025-12-31')).toBe(0)
  })
})

describe('valuation', () => {
  const trades = [tr('AAA', '2026-01-05', 'buy', 10, 100), tr('EUR1', '2026-01-05', 'buy', 4, 50, 0, 'EUR'), tr('ZZZ', '2026-01-05', 'buy', 1, 20)]
  const v = valuate(buildHoldings(trades), { AAA: { price: 110, prevClose: 105, currency: 'USD' }, EUR1: { price: 55, prevClose: 55, currency: 'EUR' } }, {}, (c) => (c === 'EUR' ? 1.1 : 1))
  it('values in home-currency cents with FX and day change', () => {
    const a = v.rows.find((r) => r.symbol === 'AAA')!
    expect(a.value).toBe(110000)
    expect(a.dayChange).toBe(5000)
    expect(a.unrealized).toBe(10000)
    const e = v.rows.find((r) => r.symbol === 'EUR1')!
    expect(e.value).toBe(24200)
    expect(e.costBase).toBe(22000)
  })
  it('falls back to cost when no price is known, and says so', () => {
    const z = v.rows.find((r) => r.symbol === 'ZZZ')!
    expect(z.priced).toBe(false)
    expect(z.value).toBe(2000)
    expect(v.totals.priced).toBe(false)
  })
  it('weights sum to one and totals add up', () => {
    expect(v.rows.reduce((a, r) => a + r.weight, 0)).toBeCloseTo(1, 9)
    expect(v.totals.value).toBe(110000 + 24200 + 2000)
    expect(v.totals.totalReturn).toBe(v.totals.unrealized)
    expect(allocationBy(v.rows, (r) => r.currency)[0]).toEqual({ key: 'USD', value: 112000 })
  })
})

describe('day change', () => {
  it('measures units bought today from their purchase price, not the previous close', () => {
    const hs = buildHoldings([tr('X', '2026-03-01', 'buy', 10, 90), tr('X', '2026-03-10', 'buy', 5, 101)])
    const v = valuate(hs, { X: { price: 102, prevClose: 100, currency: 'USD' } }, {}, () => 1, '2026-03-10')
    // 10 overnight × $2 + 5 bought today × $1
    expect(v.rows[0]!.dayChange).toBe(2500)
  })
})

describe('performance series', () => {
  const hist = { AAA: { t: [Date.parse('2026-01-02'), Date.parse('2026-02-02'), Date.parse('2026-03-02')], c: [100, 130, 90] } }
  it('values holdings at historical closes and tracks money invested', () => {
    const p = performance([tr('AAA', '2026-01-15', 'buy', 2, 105), tr('AAA', '2026-02-20', 'buy', 1, 128)], ['2026-01-01', '2026-01-31', '2026-02-28', '2026-03-31'], hist, () => 1)
    expect(p.map((x) => x.value)).toEqual([0, 20000, 39000, 27000])
    expect(p.map((x) => x.invested)).toEqual([0, 21000, 33800, 33800])
  })
  it('finds the close on or before a time', () => {
    expect(closeAt(hist.AAA, Date.parse('2026-02-15'))).toBe(130)
    expect(closeAt(hist.AAA, Date.parse('2025-06-01'))).toBeUndefined()
  })
})

describe('broker imports', () => {
  const read = (f: string) => readTrades(analyseTrades(readFileSync(new URL(`../samples/${f}`, import.meta.url), 'utf8')))
  it('reads Robinhood activity: buys, sells, dividends; skips deposits', () => {
    const { trades, skipped } = read('robinhood-activity.csv')
    expect(trades).toHaveLength(5)
    expect(skipped).toBe(1)
    const div = trades.find((t) => t.type === 'dividend')!
    expect(div).toMatchObject({ symbol: 'AAPL', price: 3.38, date: '2026-09-15' })
    expect(trades.find((t) => t.type === 'sell')).toMatchObject({ symbol: 'NVDA', quantity: 5, price: 181.2 })
    expect(trades.find((t) => t.date === '2026-06-03')).toMatchObject({ quantity: 10, price: 201.45 })
  })
  it('reads Fidelity history past its preamble and footer, with negative sell quantities', () => {
    const { trades } = read('fidelity-history.csv')
    expect(trades.map((t) => t.type).sort()).toEqual(['buy', 'buy', 'buy', 'dividend', 'sell'])
    expect(trades.find((t) => t.type === 'sell')).toMatchObject({ symbol: 'MSFT', quantity: 4, price: 505.1, fees: 0.05 })
    expect(trades.find((t) => t.type === 'dividend')).toMatchObject({ price: 6.41 })
    expect(trades.find((t) => t.date === '2026-11-03')!.quantity).toBe(1.5)
  })
  it('reads Coinbase transactions and maps assets to USD pairs later', () => {
    const { trades, skipped } = read('coinbase-transactions.csv')
    expect(trades).toHaveLength(3)
    expect(skipped).toBe(1)
    expect(trades[0]).toMatchObject({ symbol: 'BTC-USD', type: 'buy', quantity: 0.0125, price: 61200, fees: 11.48, date: '2026-11-20' })
  })
  it('gives repeat imports the same keys', () => {
    expect(read('fidelity-history.csv').trades.map((t) => t.key)).toEqual(read('fidelity-history.csv').trades.map((t) => t.key))
  })
  it('understands action words', () => {
    expect(actionOf('YOU BOUGHT APPLE')).toBe('buy')
    expect(actionOf('Reinvestment')).toBe('buy')
    expect(actionOf('STC')).toBe('sell')
    expect(actionOf('Qualified Dividend')).toBe('dividend')
    expect(actionOf('Interest')).toBeNull()
    expect(actionOf('', -2)).toBe('sell')
  })
})

describe('world exchanges', () => {
  it('maps tickers to their exchanges', async () => {
    const { exchangeOf } = await import('../src/lib/market/exchanges')
    expect(exchangeOf('7203.T')?.id).toBe('JP')
    expect(exchangeOf('SHEL.L')?.id).toBe('GB')
    expect(exchangeOf('RELIANCE.NS')?.id).toBe('IN')
    expect(exchangeOf('ASML.AS')?.id).toBe('NL')
    expect(exchangeOf('^N225')?.id).toBe('JP')
    expect(exchangeOf('AAPL')?.id).toBe('US')
    expect(exchangeOf('BTC-USD', 'crypto')).toBeUndefined()
    expect(exchangeOf('EURUSD=X')).toBeUndefined()
  })
  it('knows each market’s hours in its own time zone', async () => {
    const { EXCHANGE, sessionOf } = await import('../src/lib/market/exchanges')
    const wedNoonUTC = new Date('2026-12-16T12:00:00Z')
    expect(sessionOf(EXCHANGE.GB!, wedNoonUTC).session).toBe('open') // 12:00 London
    expect(sessionOf(EXCHANGE.JP!, wedNoonUTC).session).toBe('closed') // 21:00 Tokyo
    expect(sessionOf(EXCHANGE.IN!, new Date('2026-12-16T05:00:00Z')).session).toBe('open') // 10:30 Mumbai
    expect(sessionOf(EXCHANGE.SA!, new Date('2026-12-20T08:00:00Z')).session).toBe('open') // Sunday 11:00 Riyadh
    expect(sessionOf(EXCHANGE.AU!, new Date('2026-12-19T00:00:00Z')).detail).toMatch(/Monday 10:00 am/) // Saturday in Sydney
  })
  it('trusts the session the market data reports, so holidays close the market', async () => {
    const { EXCHANGE, sessionOf } = await import('../src/lib/market/exchanges')
    const at = new Date('2026-12-16T12:00:00Z')
    const yesterday = { start: at.getTime() / 1000 - 86400 - 3600, end: at.getTime() / 1000 - 86400 + 3600 * 5 }
    expect(sessionOf(EXCHANGE.GB!, at, yesterday).session).toBe('closed')
  })
  it('guesses a home market from the time zone or language', async () => {
    const { guessHomeMarket } = await import('../src/lib/market/exchanges')
    expect(guessHomeMarket('Australia/Melbourne', 'en-AU')).toBe('AU')
    expect(guessHomeMarket('Asia/Tokyo', 'ja-JP')).toBe('JP')
    expect(guessHomeMarket('Europe/Lisbon', 'pt-PT')).toBe('NL')
    expect(guessHomeMarket('America/Chicago', 'en-US')).toBe('US')
    expect(guessHomeMarket('Asia/Kolkata', 'en-IN')).toBe('IN')
  })
})

describe('alerts and market hours', () => {
  it('fires armed alerts whose condition holds', () => {
    const a = [{ id: '1', symbol: 'X', op: 'above' as const, price: 10, createdAt: 0 }, { id: '2', symbol: 'X', op: 'below' as const, price: 5, createdAt: 0 }, { id: '3', symbol: 'X', op: 'above' as const, price: 1, createdAt: 0, triggeredAt: 9 }]
    expect(due(a, { X: 12 }).map((x) => x.id)).toEqual(['1'])
    expect(due(a, { X: 4 }).map((x) => x.id)).toEqual(['2'])
    expect(due(a, {})).toEqual([])
  })
  it('knows when New York is trading', () => {
    expect(usSession(new Date('2026-12-16T15:00:00Z')).session).toBe('open') // Wed 10:00 ET
    expect(usSession(new Date('2026-12-16T13:00:00Z')).session).toBe('pre')
    expect(usSession(new Date('2026-12-16T22:00:00Z')).session).toBe('after')
    expect(usSession(new Date('2026-12-19T15:00:00Z')).session).toBe('closed') // Saturday
    expect(usSession(new Date('2026-12-25T15:00:00Z')).session).toBe('closed') // Christmas
    expect(usSession(new Date('2026-12-25T02:00:00Z')).detail).toMatch(/Monday/) // Thu night before Christmas: reopens Monday
  })
})

describe('sample portfolio', () => {
  it('is consistent: no future trades, no overselling, positions open', () => {
    const d = demoInvestments('2026-12-20')
    expect(d.trades.every((t) => t.date <= '2026-12-20')).toBe(true)
    const hs = buildHoldings(d.trades)
    expect(hs.some((h) => h.oversold)).toBe(false)
    expect(hs.filter((h) => h.quantity > 0).map((h) => h.symbol).sort()).toEqual(['7203.T', 'AAPL', 'ASML.AS', 'BTC-USD', 'ETH-USD', 'MSFT', 'NVDA', 'VOO'])
    expect(d.trades.find((t) => t.symbol === '7203.T')!.currency).toBe('JPY')
    expect(hs.find((h) => h.symbol === 'NVDA')!.quantity).toBe(20)
    expect(d.trades.filter((t) => t.symbol === 'VOO' && t.type === 'buy').length).toBeGreaterThanOrEqual(14)
  })
  it('uses real prices when given', () => {
    const d = demoInvestments('2026-12-20', (s) => (s === 'AAPL' ? 199 : undefined))
    expect(d.trades.filter((t) => t.symbol === 'AAPL').every((t) => t.price === 199)).toBe(true)
  })
})
