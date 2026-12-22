import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { handle, parseChart, parseRss, parseSearch, parseSpark, quoteFromMeta } from '../server/market'

const fx = (f: string): string => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8')

describe('market relay parsing', () => {
  it('normalises spark quotes for stocks, crypto, indices and currencies', () => {
    const q = parseSpark(JSON.parse(fx('yahoo-spark.json')))
    expect(q.map((x) => x.symbol).sort()).toEqual(['AAPL', 'BTC-USD', 'EURUSD=X', '^GSPC'])
    const aapl = q.find((x) => x.symbol === 'AAPL')!
    expect(aapl.kind).toBe('stock')
    expect(aapl.name).toBe('Apple Inc.')
    expect(aapl.changePct).toBeCloseTo(0.02747, 4)
    expect(aapl.spark.length).toBeGreaterThan(10)
    expect(q.find((x) => x.symbol === 'BTC-USD')!.kind).toBe('crypto')
    expect(q.find((x) => x.symbol === '^GSPC')!.kind).toBe('index')
    expect(q.find((x) => x.symbol === 'EURUSD=X')!.kind).toBe('fx')
  })

  it('derives the day change from the exchange percent, not the 24h low', () => {
    const btc = parseSpark(JSON.parse(fx('yahoo-spark.json'))).find((x) => x.symbol === 'BTC-USD')!
    expect(btc.changePct).toBeCloseTo(0.01994, 4)
    expect(btc.prevClose).not.toBeCloseTo(btc.dayLow!, 0)
  })

  it('converts pence listings to pounds', () => {
    const q = quoteFromMeta({ symbol: 'VOD.L', currency: 'GBp', regularMarketPrice: 7250, previousClose: 7000, instrumentType: 'EQUITY' })!
    expect(q.currency).toBe('GBP')
    expect(q.price).toBeCloseTo(72.5)
    expect(q.change).toBeCloseTo(2.5)
  })

  it('reads chart series and drops gaps', () => {
    const s = parseChart(JSON.parse(fx('yahoo-chart.json')), '1mo')!
    expect(s.symbol).toBe('BTC-USD')
    expect(s.t.length).toBe(s.c.length)
    expect(s.t.length).toBeGreaterThan(15)
    expect(s.c.every(Number.isFinite)).toBe(true)
    expect(s.t[1]! > s.t[0]!).toBe(true)
  })

  it('reads search symbols and news', () => {
    const r = parseSearch(JSON.parse(fx('yahoo-search.json')))
    expect(r.symbols[0]).toMatchObject({ symbol: 'AAPL', kind: 'stock' })
    expect(r.news.length).toBeGreaterThan(0)
    expect(r.news[0]!.url).toMatch(/^https:/)
    expect(r.news[0]!.time).toBeGreaterThan(1.6e12)
  })

  it('parses Google News RSS and splits the publisher from the title', () => {
    const n = parseRss(fx('google-news.xml'))
    expect(n.length).toBe(5)
    for (const x of n) { expect(x.title).not.toMatch(/ - [^-]+$/); expect(x.publisher.length).toBeGreaterThan(1); expect(x.time).toBeGreaterThan(0) }
  })
})

describe('market relay validation', () => {
  const call = (q: string): Promise<Response> => handle(new URL(`http://x/api/market?${q}`))
  it('rejects unknown functions, bad symbols and ranges without calling upstream', async () => {
    expect((await call('fn=nope')).status).toBe(404)
    expect((await call('fn=quotes&symbols=')).status).toBe(400)
    expect((await call('fn=quotes&symbols=AAPL;DROP')).status).toBe(400)
    expect((await call(`fn=quotes&symbols=${Array.from({ length: 61 }, (_, i) => `S${i}`).join(',')}`)).status).toBe(400)
    expect((await call('fn=chart&symbol=AAPL&range=forever')).status).toBe(400)
    expect((await call('fn=search&q=')).status).toBe(400)
  })
})
