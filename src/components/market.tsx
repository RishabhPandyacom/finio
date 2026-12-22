import { ArrowDownRight, ArrowUpRight, Loader2, Newspaper, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { searchSymbols, type NewsItem, type Quote, type SymbolHit } from '../lib/market/api'
import { exchangeOf, sessionOf, type Exchange } from '../lib/market/exchanges'
import { useHomeMarket } from '../hooks/useMarket'
import type { AssetKind } from '../lib/types'
import { useMarket } from '../store/market'
import { useStore } from '../store/useStore'
import { cx } from './ui'

/* ───────── Formatting ───────── */

const nfCache = new Map<string, Intl.NumberFormat>()
function nf(key: string, make: () => Intl.NumberFormat): Intl.NumberFormat {
  let f = nfCache.get(key)
  if (!f) { f = make(); nfCache.set(key, f) }
  return f
}

let defaultLocale = 'en-US'
/** Follow the number format chosen in Settings. */
export const setPriceLocale = (l: string): void => { defaultLocale = l }

/** Market prices keep their precision: $46,726.58, $0.3412, ¥2,841. */
export function fmtPrice(v: number, currency = 'USD', locale = defaultLocale, opts: { currency?: boolean } = {}): string {
  const abs = Math.abs(v)
  const zeroDp = ['JPY', 'KRW', 'VND', 'IDR', 'CLP', 'HUF', 'TWD'].includes(currency) && abs >= 100
  const dp = zeroDp ? 0 : abs >= 1 || abs === 0 ? 2 : abs >= 0.01 ? 4 : 6
  const withCur = opts.currency !== false && /^[A-Z]{3}$/.test(currency)
  const key = `${locale}|${withCur ? currency : ''}|${dp}`
  try {
    return nf(key, () => new Intl.NumberFormat(locale, { ...(withCur ? { style: 'currency', currency } : {}), minimumFractionDigits: dp, maximumFractionDigits: dp })).format(v)
  } catch { return v.toFixed(dp) }
}

/** Index levels and FX rates read better without a currency sign. */
export const showsCurrency = (k?: AssetKind): boolean => k !== 'index' && k !== 'fx'

export function fmtPct(p: number, sign = true): string {
  if (!Number.isFinite(p)) return '–'
  const s = `${Math.abs(p * 100).toFixed(2)}%`
  return p > 0 && sign ? `+${s}` : p < 0 ? `−${s}` : s
}

export function fmtVolume(v?: number): string {
  if (v === undefined) return '–'
  return nf('vol', () => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })).format(v)
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, (now - ms) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Friendly names for the symbols people look at most. */
export const NAMES: Record<string, string> = {
  '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq', '^DJI': 'Dow Jones', '^RUT': 'Russell 2000', '^VIX': 'VIX', '^TNX': 'US 10Y yield', '^FTSE': 'FTSE 100', '^N225': 'Nikkei 225',
  '^GDAXI': 'DAX', '^FCHI': 'CAC 40', '^STOXX50E': 'Euro Stoxx 50', '^AEX': 'AEX', '^SSMI': 'SMI', '^IBEX': 'IBEX 35', 'FTSEMIB.MI': 'FTSE MIB', '^OMX': 'OMX Stockholm 30',
  '^HSI': 'Hang Seng', '000001.SS': 'Shanghai Composite', '^NSEI': 'Nifty 50', '^BSESN': 'Sensex', '^KS11': 'KOSPI', '^TWII': 'TAIEX', '^STI': 'Straits Times', '^AXJO': 'S&P/ASX 200', '^NZ50': 'NZX 50',
  '^GSPTSE': 'S&P/TSX', '^BVSP': 'Ibovespa', '^MXX': 'S&P/BMV IPC', '^J203.JO': 'JSE All Share', '^TASI.SR': 'Tadawul', '^TA125.TA': 'TA-125',
  'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', 'SOL-USD': 'Solana', 'XRP-USD': 'XRP', 'DOGE-USD': 'Dogecoin',
  'EURUSD=X': 'EUR / USD', 'GBPUSD=X': 'GBP / USD', 'USDJPY=X': 'USD / JPY', 'AUDUSD=X': 'AUD / USD',
  'GC=F': 'Gold', 'SI=F': 'Silver', 'CL=F': 'Crude oil', 'NG=F': 'Natural gas',
}
export const nameOf = (symbol: string, q?: Pick<Quote, 'name'>, fallback?: string): string => {
  const fx = /^([A-Z]{3})([A-Z]{3})=X$/.exec(symbol)
  return NAMES[symbol] ?? (fx ? `${fx[1]} / ${fx[2]}` : undefined) ?? fallback ?? q?.name ?? symbol
}
/** "NVIDIA Corporation" → "NVIDIA" for tight rows. */
export const shortName = (n: string): string => n.replace(/,?\s+(Inc\.?|Corporation|Corp\.?|Incorporated|Holdings,? Inc\.?|plc|Ltd\.?|Limited|N\.V\.|S\.A\.|Co\.)$/i, '')
export const displaySymbol = (s: string): string => s.replace(/^\^/, '').replace(/=X$/, '').replace(/=F$/, '')

/* ───────── Pieces ───────── */

export function Change({ pct, abs, currency, className, pill = false }: { pct: number; abs?: number; currency?: string; className?: string; pill?: boolean }) {
  const up = pct > 0, flat = pct === 0
  const tone = flat ? 'text-muted' : up ? 'text-pos' : 'text-neg'
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cx('num inline-flex items-center gap-0.5 whitespace-nowrap font-[520]', tone, pill && (flat ? 'rounded-pill bg-subtle px-2 py-0.5' : up ? 'rounded-pill bg-pos/12 px-2 py-0.5' : 'rounded-pill bg-neg/12 px-2 py-0.5'), className)}>
      {!flat && <Icon size={13} strokeWidth={2.4} />}
      {abs !== undefined && <span>{abs > 0 ? '+' : abs < 0 ? '−' : ''}{fmtPrice(Math.abs(abs), currency ?? 'USD', undefined, { currency: !!currency })}</span>}
      <span>{abs !== undefined ? ` (${fmtPct(pct, false)})` : fmtPct(pct)}</span>
    </span>
  )
}

/** A price that flashes green or red when it ticks. */
export function LivePrice({ symbol, quote, className, currency = true }: { symbol: string; quote?: Quote; className?: string; currency?: boolean }) {
  const tick = useMarket((s) => s.ticks[symbol])
  const [cls, setCls] = useState('')
  useEffect(() => {
    if (!tick || Date.now() - tick.at > 1500) return
    setCls(tick.dir > 0 ? 'flash-up' : 'flash-down')
    const t = setTimeout(() => setCls(''), 1100)
    return () => clearTimeout(t)
  }, [tick])
  if (!quote) return <span className={cx('skeleton inline-block h-[1em] w-16 align-middle', className)} />
  return <span key={tick?.at} className={cx('num -mx-1 rounded-[5px] px-1', cls, className)}>{fmtPrice(quote.price, quote.currency, undefined, { currency: currency && showsCurrency(quote.kind) })}</span>
}

const PALETTE = ['#5266eb', '#0f9d76', '#d1568a', '#d08a1e', '#7a5af5', '#1f8fbf', '#c2513a', '#3b7d4f']
const hash = (s: string): number => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

/** A monogram mark for a symbol. Coins get a gold rim. */
export function AssetMark({ symbol, kind, size = 36 }: { symbol: string; kind?: AssetKind; size?: number }) {
  const label = displaySymbol(symbol).replace(/-USD$/, '').slice(0, kind === 'crypto' ? 3 : 4)
  const color = PALETTE[hash(symbol) % PALETTE.length]!
  const fs = label.length > 3 ? size * 0.28 : size * 0.33
  if (kind === 'crypto') {
    return (
      <span className="grid shrink-0 place-items-center rounded-full font-[640] text-[#5b4410]" style={{ width: size, height: size, fontSize: fs, background: 'radial-gradient(circle at 35% 30%, #fbe7a6, #e2b552 55%, #b8862c)', boxShadow: 'inset 0 0 0 1.5px rgba(120,84,20,.35)' }}>{label}</span>
    )
  }
  return (
    <span className="grid shrink-0 place-items-center rounded-[10px] font-[620] tracking-[-0.02em] text-white" style={{ width: size, height: size, fontSize: fs, background: `linear-gradient(145deg, ${color}, color-mix(in oklab, ${color} 70%, black))` }}>{label}</span>
  )
}

export function RangeBar({ low, high, value, className }: { low?: number; high?: number; value?: number; className?: string }) {
  if (low === undefined || high === undefined || value === undefined || high <= low) return <div className={cx('h-1.5 rounded-full bg-subtle', className)} />
  const p = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return (
    <div className={cx('relative h-1.5 rounded-full bg-subtle', className)}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-primary/35" style={{ width: `${p * 100}%` }} />
      <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow" style={{ left: `${p * 100}%` }} />
    </div>
  )
}

/** An exchange's session plus whether the data is live. Defaults to the home market. */
export function MarketStatus({ className, exchange, period, short = false }: { className?: string; exchange?: Exchange; period?: { start: number; end: number }; short?: boolean }) {
  const status = useMarket((s) => s.status)
  const enabled = useStore((s) => s.settings.liveMarkets)
  const home = useHomeMarket()
  const ex = exchange ?? home
  // The index quote carries the exchange's real session for today (holidays included).
  const idxPeriod = useMarket((s) => s.quotes[ex.indices[0]!]?.session)
  const now = useNow(30_000)
  const s = sessionOf(ex, new Date(now), period ?? idxPeriod)
  const dot = !enabled ? 'bg-faint' : status === 'offline' ? 'bg-warn' : s.session === 'open' ? 'bg-pos live-dot' : s.session === 'closed' ? 'bg-faint' : 'bg-warn'
  return (
    <span className={cx('inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted', className)}>
      <span className={cx('size-2 rounded-full', dot)} />
      <span aria-hidden>{ex.flag}</span><b className="font-[540] text-text">{s.label}</b>{!short && <span className="text-faint">{s.detail} · {s.localTime} in {ex.name}</span>}
      {!enabled && <span className="text-faint">· Live data is off in Settings</span>}
      {enabled && status === 'offline' && <span className="text-warn">· Offline, showing last known prices</span>}
    </span>
  )
}

/** "🇯🇵 Tokyo" for listings outside the home market. */
export function ExchangeTag({ symbol, kind, always = false }: { symbol: string; kind?: AssetKind; always?: boolean }) {
  const home = useHomeMarket()
  const ex = exchangeOf(symbol, kind)
  if (!ex || (!always && ex.id === home.id)) return null
  return <span className="whitespace-nowrap text-faint" title={`${ex.venue}, ${ex.country}`}><span aria-hidden>{ex.flag}</span> {ex.name}</span>
}

/* ───────── Symbol search ───────── */

export function SymbolSearch({ onPick, placeholder = 'Search stocks, ETFs, crypto…', autoFocus, className }: { onPick: (h: SymbolHit) => void; placeholder?: string; autoFocus?: boolean; className?: string }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SymbolHit[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const s = q.trim()
    if (!s) { setHits([]); setErr(null); return }
    const ctl = new AbortController()
    const t = setTimeout(() => {
      setBusy(true)
      searchSymbols(s, ctl.signal).then((h) => { setHits(h); setErr(null); setI(0) }).catch((e: Error) => { if (e.name !== 'AbortError') setErr(e.message) }).finally(() => setBusy(false))
    }, 220)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q])
  useEffect(() => {
    const off = (e: MouseEvent): void => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [])
  const pick = (h?: SymbolHit): void => { if (!h) return; onPick(h); setQ(''); setHits([]); setOpen(false) }
  return (
    <div ref={box} className={cx('relative', className)}>
      <div className="flex h-10 items-center gap-2 rounded-md border border-line-strong bg-card px-3 transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
        {busy ? <Loader2 size={16} className="animate-spin text-faint" /> : <Search size={16} className="text-faint" />}
        <input value={q} autoFocus={autoFocus} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder={placeholder} aria-label="Search symbols"
          className="h-full flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-faint"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(hits.length - 1, x + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
            if (e.key === 'Enter') { e.preventDefault(); pick(hits[i]) }
            if (e.key === 'Escape') setOpen(false)
          }} />
      </div>
      {open && q.trim() && (
        <ul className="absolute inset-x-0 top-12 z-30 max-h-80 overflow-y-auto rounded-lg border border-line bg-card p-1.5 shadow-float" role="listbox">
          {err && <li className="px-3 py-3 text-[13.5px] text-warn">{err}</li>}
          {!err && !busy && !hits.length && <li className="px-3 py-3 text-[13.5px] text-faint">No matches for “{q}”.</li>}
          {hits.map((h, k) => (
            <li key={h.symbol} role="option" aria-selected={k === i} onMouseMove={() => setI(k)} onMouseDown={(e) => { e.preventDefault(); pick(h) }}
              className={cx('flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2', k === i && 'bg-primary/8')}>
              <AssetMark symbol={h.symbol} kind={h.kind} size={30} />
              <span className="min-w-0 flex-1"><b className="block text-[14px] font-[560]">{displaySymbol(h.symbol)}</b><span className="block truncate text-[12.5px] text-muted">{h.name}</span></span>
              <span className="text-right text-[12px] text-faint">{exchangeOf(h.symbol, h.kind)?.flag} {h.exchange}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ───────── News ───────── */

export function NewsList({ items, loading, error, quotes = {}, compact = false, empty }: { items: NewsItem[]; loading?: boolean; error?: string; quotes?: Record<string, Quote | undefined>; compact?: boolean; empty?: ReactNode }) {
  const [now] = useState(() => Date.now())
  if (loading && !items.length) {
    return <ul className="divide-y divide-line">{Array.from({ length: compact ? 4 : 6 }, (_, i) => <li key={i} className="flex gap-4 px-5 py-4"><div className="flex-1 space-y-2"><div className="skeleton h-4 w-[90%]" /><div className="skeleton h-4 w-[60%]" /><div className="skeleton h-3 w-24" /></div>{!compact && <div className="skeleton size-20 shrink-0 rounded-md" />}</li>)}</ul>
  }
  if (error && !items.length) return <div className="px-5 py-10 text-center text-[14px] text-muted"><Newspaper size={20} className="mx-auto mb-2 text-faint" />{error}</div>
  if (!items.length) return <>{empty ?? <div className="px-5 py-10 text-center text-[14px] text-faint">No headlines right now.</div>}</>
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => (
        <li key={n.id} className="group relative flex gap-4 px-5 py-4 transition hover:bg-subtle/60">
          <div className="min-w-0 flex-1">
            <a href={n.url} target="_blank" rel="noopener noreferrer" className={cx('font-[540] leading-snug tracking-[-0.005em] after:absolute after:inset-0 group-hover:text-primary', compact ? 'line-clamp-2 text-[14.5px]' : 'line-clamp-3 text-[15.5px]')}>{n.title}</a>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-faint">
              <span className="font-[520] text-muted">{n.publisher}</span><span>·</span><span>{timeAgo(n.time, now)}</span>
              {n.tickers.slice(0, compact ? 2 : 4).map((t) => {
                const q = quotes[t]
                return (
                  <Link key={t} to={`/app/markets/${encodeURIComponent(t)}`} className="relative z-10 inline-flex items-center gap-1 rounded-pill bg-subtle px-2 py-0.5 font-[540] text-muted hover:text-text">
                    {displaySymbol(t)}{q && <span className={q.changePct >= 0 ? 'text-pos' : 'text-neg'}>{fmtPct(q.changePct)}</span>}
                  </Link>
                )
              })}
            </p>
          </div>
          {!compact && n.image && <img src={n.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-md object-cover sm:h-20 sm:w-28" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
        </li>
      ))}
    </ul>
  )
}

/** Small market row used in lists across the app. */
export function QuoteRow({ symbol, quote, sub, right, to }: { symbol: string; quote?: Quote; sub?: ReactNode; right?: ReactNode; to?: string }) {
  const body = (
    <>
      <AssetMark symbol={symbol} kind={quote?.kind} size={32} />
      <span className="min-w-0 flex-1"><b className="block truncate text-[14px] font-[560]">{shortName(nameOf(symbol, quote))}</b><span className="block truncate text-[12.5px] text-faint">{sub ?? <>{displaySymbol(symbol)} <ExchangeTag symbol={symbol} kind={quote?.kind} /></>}</span></span>
      <span className="text-right"><LivePrice symbol={symbol} quote={quote} className="block text-[14px] font-[540]" />{quote ? <Change pct={quote.changePct} className="text-[12.5px]" /> : <span className="skeleton mt-1 inline-block h-3 w-10" />}</span>
      {right}
    </>
  )
  return to ? <Link to={to} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-subtle/60">{body}</Link> : <div className="flex items-center gap-3 px-5 py-2.5">{body}</div>
}

export const symbolPath = (s: string): string => `/app/markets/${encodeURIComponent(s)}`

export function useNow(ms = 30_000): number {
  const [n, setN] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return n
}

export const useSorted = <T,>(xs: readonly T[], key: (x: T) => number, desc = true): T[] => useMemo(() => [...xs].sort((a, b) => (desc ? key(b) - key(a) : key(a) - key(b))), [xs, key, desc])
