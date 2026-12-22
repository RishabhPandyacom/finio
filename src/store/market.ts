import { create } from 'zustand'
import { fetchChart, fetchQuotes, type Quote, type Range, type Series } from '../lib/market/api'

/**
 * Live market state, in memory only. Screens subscribe to the symbols they show; one timer refreshes them all,
 * and crypto pairs also stream trade-by-trade from Coinbase's public feed. The last prices are kept in
 * localStorage so holdings still show a value when offline.
 */

export type Status = 'idle' | 'loading' | 'live' | 'delayed' | 'offline'

interface MarketState {
  quotes: Record<string, Quote>
  /** Direction of the last tick per symbol, with its time, for the flash animation. */
  ticks: Record<string, { dir: 1 | -1; at: number }>
  status: Status
  updatedAt: number
  enabled: boolean
  charts: Record<string, { at: number; data?: Series; error?: string }>
  setEnabled: (on: boolean) => void
  subscribe: (symbols: readonly string[]) => () => void
  refresh: () => Promise<void>
  loadChart: (symbol: string, range: Range) => Promise<Series | undefined>
  ingest: (qs: Quote[]) => void
}

const STORE_KEY = 'finio-quotes'
const POLL_MS = 20_000

function hydrate(): Record<string, Quote> {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, Quote> } catch { return {} }
}

const subs = new Map<string, number>()
let timer: ReturnType<typeof setInterval> | null = null
let inflight: Promise<void> | null = null
/** Symbols subscribed while a request was in flight get their own request straight after it. */
let again = false

export const useMarket = create<MarketState>((set, get) => ({
  quotes: typeof localStorage === 'undefined' ? {} : hydrate(),
  ticks: {},
  status: 'idle',
  updatedAt: 0,
  enabled: true,
  charts: {},

  setEnabled(on) {
    set({ enabled: on, status: on ? get().status : 'idle' })
    if (on) void get().refresh()
    syncStream()
  },

  subscribe(symbols) {
    const fresh = symbols.filter((s) => !subs.has(s))
    for (const s of symbols) subs.set(s, (subs.get(s) ?? 0) + 1)
    if (fresh.length) void get().refresh()
    ensureTimer()
    syncStream()
    return () => {
      for (const s of symbols) {
        const n = (subs.get(s) ?? 1) - 1
        if (n <= 0) subs.delete(s)
        else subs.set(s, n)
      }
      syncStream()
    }
  },

  async refresh() {
    if (!get().enabled || !subs.size) return
    if (inflight) { again = true; return inflight }
    const symbols = [...subs.keys()]
    if (!Object.keys(get().quotes).length) set({ status: 'loading' })
    inflight = (async () => {
      try {
        const chunks: string[][] = []
        for (let i = 0; i < symbols.length; i += 60) chunks.push(symbols.slice(i, i + 60))
        const qs = (await Promise.all(chunks.map((c) => fetchQuotes(c)))).flat()
        get().ingest(qs)
        set({ status: 'live', updatedAt: Date.now() })
      } catch {
        set({ status: 'offline' })
      } finally {
        inflight = null
        if (again) { again = false; void get().refresh() }
      }
    })()
    return inflight
  },

  ingest(qs) {
    const prev = get().quotes
    const quotes = { ...prev }
    const ticks = { ...get().ticks }
    const now = Date.now()
    for (const q of qs) {
      const old = prev[q.symbol]
      // Keep a streamed price if it is newer than what the poll returned.
      const merged = old && old.time > q.time && q.kind === 'crypto' ? { ...q, price: old.price, change: old.price - q.prevClose, changePct: q.prevClose ? (old.price - q.prevClose) / q.prevClose : 0, time: old.time } : q
      if (old && merged.price !== old.price) ticks[q.symbol] = { dir: merged.price > old.price ? 1 : -1, at: now }
      quotes[q.symbol] = merged
    }
    set({ quotes, ticks })
    persist(quotes)
  },

  async loadChart(symbol, range) {
    const key = `${symbol}|${range}`
    const hit = get().charts[key]
    const ttl = range === '1d' ? 30_000 : range === '5d' ? 120_000 : 900_000
    if (hit?.data && Date.now() - hit.at < ttl) return hit.data
    if (!get().enabled) return hit?.data
    try {
      const data = await fetchChart(symbol, range)
      set({ charts: { ...get().charts, [key]: { at: Date.now(), data } } })
      return data
    } catch (e) {
      set({ charts: { ...get().charts, [key]: { at: Date.now(), data: hit?.data, error: (e as Error).message } } })
      return hit?.data
    }
  },
}))

let persistT: ReturnType<typeof setTimeout> | null = null
function persist(_q: Record<string, Quote>): void {
  if (persistT) return
  persistT = setTimeout(() => {
    persistT = null
    const q = useMarket.getState().quotes
    try { localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(Object.entries(q).slice(-300).map(([k, v]) => [k, { ...v, spark: v.spark.filter((_, i) => i % 2 === 0) }])))) } catch { /* storage full or blocked */ }
  }, 2000)
}

function ensureTimer(): void {
  if (timer || typeof window === 'undefined') return
  timer = setInterval(() => { if (document.visibilityState === 'visible') void useMarket.getState().refresh() }, POLL_MS)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void useMarket.getState().refresh() })
}

/* ───────── Crypto stream (Coinbase public ticker, no key) ───────── */

const FEED = 'wss://ws-feed.exchange.coinbase.com'
let ws: WebSocket | null = null
let streamed = new Set<string>()
let backoff = 1000
/** After a failure, wait out the backoff; after repeated failures (a network that blocks the feed), rely on polling. */
let retryAt = 0
let failures = 0
let pending: Record<string, { price: number; time: number }> = {}
let flushT: ReturnType<typeof setTimeout> | null = null

const isPair = (s: string): boolean => /^[A-Z0-9]{2,10}-USD$/.test(s)

function syncStream(): void {
  if (typeof WebSocket === 'undefined') return
  const want = new Set(useMarket.getState().enabled ? [...subs.keys()].filter(isPair) : [])
  if (!want.size) { ws?.close(); ws = null; streamed = new Set(); return }
  if (failures >= 4 || Date.now() < retryAt) return
  const same = want.size === streamed.size && [...want].every((s) => streamed.has(s))
  if (ws && ws.readyState <= 1 && same) return
  if (ws && ws.readyState === 1) {
    const add = [...want].filter((s) => !streamed.has(s)), drop = [...streamed].filter((s) => !want.has(s))
    if (drop.length) ws.send(JSON.stringify({ type: 'unsubscribe', product_ids: drop, channels: ['ticker'] }))
    if (add.length) ws.send(JSON.stringify({ type: 'subscribe', product_ids: add, channels: ['ticker'] }))
    streamed = want
    return
  }
  ws?.close()
  try { ws = new WebSocket(FEED) } catch { return }
  const sock = ws
  streamed = want
  sock.onopen = () => { backoff = 1000; failures = 0; sock.send(JSON.stringify({ type: 'subscribe', product_ids: [...streamed], channels: ['ticker'] })) }
  sock.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as { type?: string; product_id?: string; price?: string; time?: string }
    if (m.type !== 'ticker' || !m.product_id || !m.price) return
    pending[m.product_id] = { price: Number(m.price), time: m.time ? Date.parse(m.time) : Date.now() }
    flushT ??= setTimeout(flush, 400)
  }
  sock.onclose = (e) => {
    if (ws !== sock) return
    ws = null
    streamed = new Set()
    if (!e.wasClean) failures++
    backoff = Math.min(backoff * 2, 60_000)
    retryAt = Date.now() + backoff
    if (useMarket.getState().enabled && [...subs.keys()].some(isPair)) setTimeout(syncStream, backoff + 50)
  }
}

function flush(): void {
  flushT = null
  const st = useMarket.getState()
  const quotes = { ...st.quotes }, ticks = { ...st.ticks }
  const now = Date.now()
  for (const [sym, p] of Object.entries(pending)) {
    const q = quotes[sym]
    if (!q || !Number.isFinite(p.price)) continue
    if (p.price !== q.price) ticks[sym] = { dir: p.price > q.price ? 1 : -1, at: now }
    quotes[sym] = { ...q, price: p.price, change: p.price - q.prevClose, changePct: q.prevClose ? (p.price - q.prevClose) / q.prevClose : 0, time: p.time }
  }
  pending = {}
  useMarket.setState({ quotes, ticks, status: 'live', updatedAt: now })
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __market: typeof useMarket }).__market = useMarket
