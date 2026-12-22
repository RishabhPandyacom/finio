/**
 * Finio market relay.
 *
 * A small stateless proxy for public market data. The browser cannot call these sources directly (CORS), so this
 * relays a fixed set of read-only requests and normalises the answers. It only ever receives ticker symbols and
 * search words: never balances, holdings or anything personal. It runs as a Vercel Edge Function in production and
 * as Vite middleware in development, and uses nothing but `fetch`.
 */

export type AssetKind = 'stock' | 'etf' | 'fund' | 'crypto' | 'fx' | 'index' | 'future' | 'other'

export interface Quote {
  symbol: string
  name: string
  kind: AssetKind
  currency: string
  exchange: string
  price: number
  prevClose: number
  change: number
  changePct: number
  dayHigh?: number
  dayLow?: number
  yearHigh?: number
  yearLow?: number
  volume?: number
  /** Unix ms of the last trade. */
  time: number
  /** Today's intraday closes, for sparklines. */
  spark: number[]
  timezone?: string
  /** The exchange's regular session for the latest trading day (unix seconds). Accounts for holidays. */
  session?: { start: number; end: number }
}

export interface Series { symbol: string; range: string; t: number[]; c: number[]; quote: Quote }
export interface SymbolHit { symbol: string; name: string; kind: AssetKind; exchange: string }
export interface NewsItem { id: string; title: string; publisher: string; url: string; time: number; image?: string; tickers: string[] }

import { EXCHANGE } from '../src/lib/market/exchanges'

const UA = 'Mozilla/5.0 (compatible; Finio/1.0)'
const Y1 = 'https://query1.finance.yahoo.com'
const Y2 = 'https://query2.finance.yahoo.com'

export const RANGES: Record<string, string> = { '1d': '5m', '5d': '15m', '1mo': '1d', '3mo': '1d', '6mo': '1d', ytd: '1d', '1y': '1d', '2y': '1d', '5y': '1wk', max: '1mo' }
const SYMBOL = /^[A-Za-z0-9.^=-]{1,24}$/

const KIND: Record<string, AssetKind> = { EQUITY: 'stock', ETF: 'etf', MUTUALFUND: 'fund', CRYPTOCURRENCY: 'crypto', CURRENCY: 'fx', INDEX: 'index', FUTURE: 'future' }
export const kindOf = (t?: string): AssetKind => KIND[(t ?? '').toUpperCase()] ?? 'other'

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

interface YMeta {
  symbol: string; currency?: string; instrumentType?: string; exchangeName?: string; fullExchangeName?: string; longName?: string; shortName?: string
  regularMarketPrice?: number; regularMarketChangePercent?: number; previousClose?: number; chartPreviousClose?: number; regularMarketTime?: number
  regularMarketDayHigh?: number; regularMarketDayLow?: number; fiftyTwoWeekHigh?: number; fiftyTwoWeekLow?: number; regularMarketVolume?: number; exchangeTimezoneName?: string
  currentTradingPeriod?: { regular?: { start: number; end: number } }
}

/** Pence-quoted listings (London) and similar minor units are converted to the major currency. */
function majorUnit(currency: string | undefined): { currency: string; scale: number } {
  if (currency === 'GBp' || currency === 'GBX') return { currency: 'GBP', scale: 0.01 }
  if (currency === 'ZAc') return { currency: 'ZAR', scale: 0.01 }
  if (currency === 'ILA') return { currency: 'ILS', scale: 0.01 }
  return { currency: (currency ?? 'USD').toUpperCase(), scale: 1 }
}

export function quoteFromMeta(m: YMeta, closes: (number | null)[] = []): Quote | null {
  const raw = num(m.regularMarketPrice)
  if (raw === undefined) return null
  const { currency, scale } = majorUnit(m.currency)
  const price = raw * scale
  // `regularMarketChangePercent` is the exchange's own day change. `previousClose` is unreliable for 24h markets.
  const pct = num(m.regularMarketChangePercent)
  const prevRaw = pct !== undefined ? raw / (1 + pct / 100) : num(m.previousClose) ?? num(m.chartPreviousClose) ?? raw
  const prevClose = prevRaw * scale
  const s = (v: number | undefined): number | undefined => (v === undefined ? undefined : v * scale)
  return {
    symbol: m.symbol, name: m.longName || m.shortName || m.symbol, kind: kindOf(m.instrumentType), currency,
    exchange: m.fullExchangeName || m.exchangeName || '', price, prevClose, change: price - prevClose, changePct: prevClose ? (price - prevClose) / prevClose : 0,
    dayHigh: s(num(m.regularMarketDayHigh)), dayLow: s(num(m.regularMarketDayLow)), yearHigh: s(num(m.fiftyTwoWeekHigh)), yearLow: s(num(m.fiftyTwoWeekLow)),
    volume: num(m.regularMarketVolume), time: (num(m.regularMarketTime) ?? 0) * 1000,
    spark: closes.filter((c): c is number => typeof c === 'number').map((c) => c * scale), timezone: m.exchangeTimezoneName,
    session: m.currentTradingPeriod?.regular ? { start: m.currentTradingPeriod.regular.start, end: m.currentTradingPeriod.regular.end } : undefined,
  }
}

interface SparkJson { spark?: { result?: { symbol: string; response?: { meta: YMeta; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }[] } }

export function parseSpark(j: SparkJson): Quote[] {
  const out: Quote[] = []
  for (const r of j.spark?.result ?? []) {
    const x = r.response?.[0]
    if (!x) continue
    // Key by the symbol asked for: Yahoo sometimes answers USDAUD=X as its alias AUD=X.
    const q = quoteFromMeta({ ...x.meta, symbol: r.symbol }, x.indicators?.quote?.[0]?.close ?? [])
    if (q) out.push(q)
  }
  return out
}

interface ChartJson { chart?: { result?: { meta: YMeta; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[]; adjclose?: { adjclose?: (number | null)[] }[] } }[] } }

export function parseChart(j: ChartJson, range: string, asked?: string): Series | null {
  const r = j.chart?.result?.[0]
  if (!r) return null
  const closes = r.indicators?.quote?.[0]?.close ?? []
  const quote = quoteFromMeta(asked ? { ...r.meta, symbol: asked } : r.meta, range === '1d' ? closes : [])
  if (!quote) return null
  const { scale } = majorUnit(r.meta.currency)
  const t: number[] = [], c: number[] = []
  ;(r.timestamp ?? []).forEach((ts, i) => {
    const v = closes[i]
    if (typeof v === 'number' && Number.isFinite(v)) { t.push(ts * 1000); c.push(v * scale) }
  })
  return { symbol: quote.symbol, range, t, c, quote }
}

interface SearchJson {
  quotes?: { symbol?: string; shortname?: string; longname?: string; quoteType?: string; exchDisp?: string; isYahooFinance?: boolean }[]
  news?: { uuid: string; title: string; publisher: string; link: string; providerPublishTime: number; thumbnail?: { resolutions?: { url: string; width: number }[] }; relatedTickers?: string[] }[]
}

export function parseSearch(j: SearchJson): { symbols: SymbolHit[]; news: NewsItem[] } {
  const symbols = (j.quotes ?? [])
    .filter((q) => q.symbol && q.isYahooFinance !== false && KIND[(q.quoteType ?? '').toUpperCase()] && !/stock futures/i.test(`${q.longname ?? ''} ${q.shortname ?? ''}`))
    .map((q) => ({ symbol: q.symbol!, name: q.longname || q.shortname || q.symbol!, kind: kindOf(q.quoteType), exchange: q.exchDisp ?? '' }))
  const news = (j.news ?? []).map((n) => {
    const res = n.thumbnail?.resolutions ?? []
    const img = res.find((r) => r.width <= 400) ?? res[res.length - 1]
    return { id: n.uuid, title: n.title, publisher: n.publisher, url: n.link, time: n.providerPublishTime * 1000, image: img?.url, tickers: n.relatedTickers ?? [] }
  })
  return { symbols, news }
}

const decode = (s: string): string =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&')

/** Google News RSS. Titles arrive as "Headline - Publisher". */
export function parseRss(xml: string): NewsItem[] {
  const out: NewsItem[] = []
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (n: string): string => decode(m[1]!.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? '').trim()
    let title = tag('title')
    let publisher = tag('source')
    const dash = title.lastIndexOf(' - ')
    if (dash > 0) { publisher ||= title.slice(dash + 3); title = title.slice(0, dash) }
    const url = tag('link')
    const time = Date.parse(tag('pubDate'))
    if (title && url) out.push({ id: tag('guid') || url, title, publisher, url, time: Number.isFinite(time) ? time : 0, tickers: [] })
  }
  return out
}

/* ───────── Regional news ───────── */

const GN = 'https://news.google.com/rss'
/** Google News has English business editions for these markets; the rest get an English search about their market. */
const EDITIONS: Record<string, string> = { US: 'en-US&gl=US&ceid=US:en', GB: 'en-GB&gl=GB&ceid=GB:en', CA: 'en-CA&gl=CA&ceid=CA:en', AU: 'en-AU&gl=AU&ceid=AU:en', NZ: 'en-NZ&gl=NZ&ceid=NZ:en', IN: 'en-IN&gl=IN&ceid=IN:en', SG: 'en-SG&gl=SG&ceid=SG:en', ZA: 'en-ZA&gl=ZA&ceid=ZA:en', IL: 'en-IL&gl=IL&ceid=IL:en' }
const SEARCH: Record<string, string> = { WORLD: 'global markets stocks economy', MX: 'Mexico stock market', BR: 'Brazil stocks Ibovespa', DE: 'DAX German stocks', FR: 'CAC 40 French stocks', NL: 'AEX Amsterdam stocks', CH: 'Swiss stocks SMI', ES: 'IBEX 35 Spain stocks', IT: 'FTSE MIB Italy stocks', SE: 'Stockholm stocks OMX', SA: 'Saudi stocks Tadawul', HK: 'Hang Seng Hong Kong stocks', CN: 'China stocks Shanghai', TW: 'Taiwan stocks TAIEX', KR: 'KOSPI Korea stocks', JP: 'Nikkei Japan stocks' }
export const NEWS_REGIONS = new Set([...Object.keys(EDITIONS), ...Object.keys(SEARCH)])
export function regionFeed(region: string): string {
  if (EDITIONS[region]) return `${GN}/headlines/section/topic/BUSINESS?hl=${EDITIONS[region]}`
  return `${GN}/search?q=${encodeURIComponent(SEARCH[region] ?? 'stock market')}+when:2d&hl=en-US&gl=US&ceid=US:en`
}

/* ───────── Relay ───────── */

const cache = new Map<string, { at: number; body: string }>()

async function getText(url: string, ttl: number): Promise<string> {
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < ttl) return hit.body
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/xml, */*' } })
  if (!r.ok) {
    if (hit) return hit.body // serve stale rather than fail
    throw new UpstreamError(r.status)
  }
  const body = await r.text()
  cache.set(url, { at: Date.now(), body })
  if (cache.size > 500) cache.delete(cache.keys().next().value!)
  return body
}

class UpstreamError extends Error { constructor(public status: number) { super(`upstream ${status}`) } }

const json = (data: unknown, maxAge: number, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${Math.min(maxAge, 30)}, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}`, 'Access-Control-Allow-Origin': '*' } })
const bad = (msg: string, status = 400): Response => json({ error: msg }, 0, status)

const symbolsParam = (u: URL, max: number): string[] | null => {
  const list = [...new Set((u.searchParams.get('symbols') ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))]
  if (!list.length || list.length > max || !list.every((s) => SYMBOL.test(s))) return null
  return list
}

export async function quotes(symbols: string[]): Promise<Quote[]> {
  const chunks: string[][] = []
  for (let i = 0; i < symbols.length; i += 20) chunks.push(symbols.slice(i, i + 20))
  const parts = await Promise.all(chunks.map(async (c) =>
    parseSpark(JSON.parse(await getText(`${Y1}/v7/finance/spark?symbols=${encodeURIComponent(c.join(','))}&range=1d&interval=15m&includePrePost=false`, 12_000)) as SparkJson)))
  return parts.flat()
}

/**
 * Business headlines for a market. Google News is the first choice, but it answers some datacentre traffic with a consent
 * page instead of a feed; when that happens, fall back to Yahoo's news for the market's headline index.
 */
async function regionNews(region: string): Promise<NewsItem[]> {
  try {
    const items = parseRss(await getText(regionFeed(region), 300_000))
    if (items.length) return items
  } catch { /* fall through */ }
  const idx = region === 'WORLD' ? ['^GSPC', '^FTSE', '^N225', '^HSI'] : [EXCHANGE[region]?.indices[0] ?? '^GSPC']
  const lists = await Promise.all(idx.map(async (sym) => {
    try { return parseSearch(JSON.parse(await getText(`${Y2}/v1/finance/search?q=${encodeURIComponent(sym)}&quotesCount=0&newsCount=8`, 300_000)) as SearchJson).news } catch { return [] as NewsItem[] }
  }))
  return lists.flat()
}

export async function handle(u: URL): Promise<Response> {
  try {
    switch (u.searchParams.get('fn')) {
      case 'quotes': {
        const s = symbolsParam(u, 60)
        if (!s) return bad('Pass up to 60 symbols, comma separated.')
        return json({ quotes: await quotes(s) }, 15)
      }
      case 'chart': {
        const symbol = (u.searchParams.get('symbol') ?? '').toUpperCase()
        const range = u.searchParams.get('range') ?? '1mo'
        if (!SYMBOL.test(symbol) || !RANGES[range]) return bad('Unknown symbol or range.')
        const ttl = range === '1d' ? 20_000 : range === '5d' ? 120_000 : 900_000
        const s = parseChart(JSON.parse(await getText(`${Y1}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${RANGES[range]}&includePrePost=false`, ttl)) as ChartJson, range, symbol)
        return s ? json(s, ttl / 1000) : bad('No data for that symbol.', 404)
      }
      case 'search': {
        const q = (u.searchParams.get('q') ?? '').trim().slice(0, 60)
        if (!q) return bad('Missing query.')
        const r = parseSearch(JSON.parse(await getText(`${Y2}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&enableFuzzyQuery=false`, 3_600_000)) as SearchJson)
        return json({ symbols: r.symbols }, 3600)
      }
      case 'news': {
        const s = u.searchParams.has('symbols') ? symbolsParam(u, 12) : []
        const region = (u.searchParams.get('region') ?? 'US').toUpperCase()
        if (s === null) return bad('Pass up to 12 symbols.')
        const lists = await Promise.all([
          ...s.map(async (sym) => parseSearch(JSON.parse(await getText(`${Y2}/v1/finance/search?q=${encodeURIComponent(sym)}&quotesCount=0&newsCount=8`, 300_000)) as SearchJson).news.map((n) => ({ ...n, tickers: n.tickers.includes(sym) ? n.tickers : [sym, ...n.tickers] }))),
          ...(s.length ? [] : [regionNews(NEWS_REGIONS.has(region) ? region : 'US')]),
        ].map((p) => p.catch(() => [] as NewsItem[])))
        const seen = new Set<string>()
        const news = lists.flat().filter((n) => { const k = n.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => b.time - a.time).slice(0, 60)
        return json({ news }, 300)
      }
      default:
        return bad('Unknown function. Use fn=quotes, chart, search or news.', 404)
    }
  } catch (e) {
    return bad(e instanceof UpstreamError ? 'The market data source is busy. Try again shortly.' : 'Market data is unavailable right now.', 502)
  }
}
