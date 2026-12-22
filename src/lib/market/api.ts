import type { NewsItem, Quote, Series, SymbolHit } from '../../../server/market'

export type { NewsItem, Quote, Series, SymbolHit }
export type Range = '1d' | '5d' | '1mo' | '6mo' | 'ytd' | '1y' | '2y' | '5y' | 'max'

/** The relay lives at /api/market. A static deployment can point at a relay elsewhere with VITE_MARKET_API. */
const BASE: string = (import.meta.env.VITE_MARKET_API as string | undefined) ?? '/api/market'

export class MarketError extends Error {}

async function get<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  let r: Response
  try { r = await fetch(`${BASE}?${new URLSearchParams(params)}`, { signal }) } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new MarketError('You appear to be offline.')
  }
  const body = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new MarketError(body.error ?? 'Market data is unavailable right now.')
  return body
}

export const fetchQuotes = (symbols: readonly string[], signal?: AbortSignal): Promise<Quote[]> =>
  get<{ quotes: Quote[] }>({ fn: 'quotes', symbols: symbols.join(',') }, signal).then((r) => r.quotes)
export const fetchChart = (symbol: string, range: Range, signal?: AbortSignal): Promise<Series> => get<Series>({ fn: 'chart', symbol, range }, signal)
export const searchSymbols = (q: string, signal?: AbortSignal): Promise<SymbolHit[]> => get<{ symbols: SymbolHit[] }>({ fn: 'search', q }, signal).then((r) => r.symbols)
/** Headlines about these symbols, or the home market's business news when none are given. */
export const fetchNews = (symbols: readonly string[] = [], signal?: AbortSignal, region = 'US'): Promise<NewsItem[]> =>
  get<{ news: NewsItem[] }>(symbols.length ? { fn: 'news', symbols: symbols.slice(0, 12).join(',') } : { fn: 'news', region }, signal).then((r) => r.news)

/** FX pair that converts `from` into `to`, in Yahoo notation. */
export const fxSymbol = (from: string, to: string): string => `${from}${to}=X`
