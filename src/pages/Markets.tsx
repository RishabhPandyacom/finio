import { ArrowRight, Bell, Star, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Sparkline } from '../components/charts/charts'
import { useNow, ExchangeTag, AssetMark, Change, displaySymbol, fmtVolume, LivePrice, MarketStatus, nameOf, NewsList, QuoteRow, RangeBar, SymbolSearch, symbolPath } from '../components/market'
import { PageHead } from '../components/PageHead'
import { Card, CardHead, EmptyState, IconButton, cx, toast } from '../components/ui'
import { useQuotes } from '../hooks/useMarket'
import { fetchNews, type NewsItem } from '../lib/market/api'
import { useStore } from '../store/useStore'
import { EXCHANGES, sessionOf, type Exchange } from '../lib/market/exchanges'
import { useHomeMarket } from '../hooks/useMarket'

const MAJORS = ['^GSPC', '^FTSE', '^N225', '^GDAXI', '^HSI', '^NSEI', '^IXIC']

/** The home market's indices first, then the world's biggest, four in all. */
export function headlineIndices(home: Exchange): string[] {
  return [...new Set([...home.indices.slice(0, home.id === 'US' ? 4 : 2), ...MAJORS])].slice(0, 4)
}

/** Major currencies priced in the home currency: "1 USD in AUD". */
export function currencyPairs(home: string): string[] {
  return ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'INR'].filter((c) => c !== home).slice(0, 5).map((c) => `${c}${home}=X`)
}

const CRYPTO = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD']
const COMMODITIES = ['GC=F', 'SI=F', 'CL=F', 'NG=F', '^TNX']
const WORLD = EXCHANGES.map((e) => e.indices[0]!)

export default function Markets() {
  const watchlist = useStore((s) => s.watchlist)
  const watch = useStore((s) => s.watch)
  const unwatch = useStore((s) => s.unwatch)
  const alerts = useStore((s) => s.alerts)
  const enabled = useStore((s) => s.settings.liveMarkets)
  const nav = useNavigate()
  const home = useHomeMarket()
  const homeCur = useStore((s) => s.settings.currency)
  const watched = useMemo(() => watchlist.map((w) => w.id), [watchlist])
  const INDICES = useMemo(() => headlineIndices(home), [home])
  const BOARDS = useMemo(() => [
    { title: 'Crypto', symbols: CRYPTO },
    { title: `Currencies in ${homeCur}`, symbols: currencyPairs(homeCur) },
    { title: 'Commodities and rates', symbols: COMMODITIES },
  ], [homeCur])
  const all = useMemo(() => [...INDICES, ...WORLD, ...BOARDS.flatMap((b) => b.symbols), ...watched], [INDICES, BOARDS, watched])
  const quotes = useQuotes(all)
  const now = useNow(30_000)

  const [news, setNews] = useState<NewsItem[]>([])
  const [newsErr, setNewsErr] = useState<string>()
  const [newsBusy, setNewsBusy] = useState(true)
  useEffect(() => {
    if (!enabled) { setNewsBusy(false); setNewsErr('Live data is off. Turn it on in Settings to see headlines.'); return }
    const ctl = new AbortController()
    fetchNews([], ctl.signal, home.id).then((n) => setNews(n.slice(0, 7))).catch((e: Error) => { if (e.name !== 'AbortError') setNewsErr(e.message) }).finally(() => setNewsBusy(false))
    return () => ctl.abort()
  }, [enabled, home.id])

  const movers = useMemo(() => watched.map((s) => quotes[s]).filter(Boolean).sort((a, b) => Math.abs(b!.changePct) - Math.abs(a!.changePct)).slice(0, 3), [watched, quotes])

  return (
    <>
      <PageHead title="Markets" sub={<MarketStatus />} right={<SymbolSearch className="w-[min(340px,86vw)]" onPick={(h) => nav(symbolPath(h.symbol))} placeholder="Any stock, ETF or coin, on any exchange" />} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {INDICES.map((s) => {
          const q = quotes[s]
          const up = (q?.changePct ?? 0) >= 0
          return (
            <Link key={s} to={symbolPath(s)} className="group overflow-hidden rounded-lg border border-line bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40">
              <div className="flex items-start justify-between gap-2"><p className="text-[13px] font-[520] text-muted">{nameOf(s)}</p>{q ? <Change pct={q.changePct} pill className="text-[11.5px]" /> : <span className="skeleton h-5 w-14" />}</div>
              <p className="mt-2 text-[22px] font-[480] tracking-[-0.015em]"><LivePrice symbol={s} quote={q} /></p>
              <div className="mt-2 h-9">{q && q.spark.length > 1 ? <Sparkline values={q.spark} width={220} height={36} color={up ? 'var(--c-pos)' : 'var(--c-neg)'} /> : <div className="skeleton h-9" />}</div>
            </Link>
          )
        })}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card className="overflow-hidden">
          <CardHead title={<span className="inline-flex items-center gap-2"><Star size={15} className="text-warn" fill="currentColor" />Watchlist</span>} hint={watched.length ? `${watched.length} symbols · ${alerts.filter((a) => !a.triggeredAt).length} active alerts` : 'Follow anything you want to keep an eye on.'}
            right={<SymbolSearch className="w-[min(260px,60vw)]" placeholder="Add a symbol" onPick={(h) => { void watch(h.symbol, { id: h.symbol, name: h.name, kind: h.kind, currency: 'USD', exchange: h.exchange }); toast(`Watching ${displaySymbol(h.symbol)}`) }} />} />
          {watched.length ? (
            <div className="scroll-thin mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead><tr className="border-y border-line text-left text-[12px] text-faint"><th className="px-5 py-2 font-[500]">Symbol</th><th className="px-3 py-2 font-[500]">Today</th><th className="px-3 py-2 text-right font-[500]">Price</th><th className="px-3 py-2 text-right font-[500]">Change</th><th className="px-3 py-2 font-[500]">Day range</th><th className="px-3 py-2 text-right font-[500]">Volume</th><th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {watched.map((s) => {
                    const q = quotes[s]
                    const armed = alerts.some((a) => a.symbol === s && !a.triggeredAt)
                    return (
                      <tr key={s} className="group cursor-pointer transition hover:bg-subtle/60" onClick={() => nav(symbolPath(s))}>
                        <td className="px-5 py-2.5"><span className="flex items-center gap-3"><AssetMark symbol={s} kind={q?.kind} size={32} /><span className="min-w-0"><b className="flex items-center gap-1.5 font-[560]">{displaySymbol(s)}{armed && <Bell size={12} className="text-primary" />}</b><span className="block max-w-[200px] truncate text-[12.5px] text-faint">{nameOf(s, q)} <ExchangeTag symbol={s} kind={q?.kind} /></span></span></span></td>
                        <td className="px-3 py-2.5">{q && q.spark.length > 1 ? <Sparkline values={q.spark} width={96} height={30} fill={false} color={q.changePct >= 0 ? 'var(--c-pos)' : 'var(--c-neg)'} /> : <span className="skeleton block h-[30px] w-24" />}</td>
                        <td className="px-3 py-2.5 text-right"><LivePrice symbol={s} quote={q} className="font-[540]" /></td>
                        <td className="px-3 py-2.5 text-right">{q ? <Change pct={q.changePct} pill className="text-[12px]" /> : <span className="skeleton inline-block h-5 w-14" />}</td>
                        <td className="w-36 px-3 py-2.5"><RangeBar low={q?.dayLow} high={q?.dayHigh} value={q?.price} /></td>
                        <td className="num px-3 py-2.5 text-right text-muted">{fmtVolume(q?.volume)}</td>
                        <td className="pr-3"><IconButton label={`Stop watching ${s}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={(e) => { e.stopPropagation(); void unwatch(s); toast(`Removed ${displaySymbol(s)}`, { action: { label: 'Undo', run: () => void watch(s) } }) }}><X size={15} /></IconButton></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={<Star size={20} />} title="Your watchlist is empty" body="Search for a stock, fund or coin above to follow its price here." />}
          {movers.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3 text-[13px] text-muted">
              <span className="text-faint">Biggest moves:</span>
              {movers.map((q) => <Link key={q!.symbol} to={symbolPath(q!.symbol)} className="inline-flex items-center gap-1.5 rounded-pill bg-subtle px-2.5 py-0.5 hover:text-text"><b className="font-[560]">{displaySymbol(q!.symbol)}</b><Change pct={q!.changePct} className="text-[12.5px]" /></Link>)}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHead title={<span>{home.flag} {home.country} headlines</span>} right={<Link to="/app/news" className="inline-flex items-center gap-1 text-[13px] text-primary">All news<ArrowRight size={13} /></Link>} />
          <div className="mt-1"><NewsList items={news} loading={newsBusy} error={newsErr} compact quotes={quotes} /></div>
        </Card>
      </div>

      <Card className="mb-4 overflow-hidden">
        <CardHead title="World markets" hint="Every major exchange, its headline index and whether it is trading right now." />
        <div className="scroll-thin mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead><tr className="border-y border-line text-left text-[12px] text-faint"><th className="px-5 py-2 font-[500]">Market</th><th className="px-3 py-2 font-[500]">Index</th><th className="px-3 py-2 text-right font-[500]">Level</th><th className="px-3 py-2 text-right font-[500]">Change</th><th className="px-3 py-2 font-[500]">Today</th><th className="px-3 py-2 font-[500]">Local time</th><th className="px-5 py-2 font-[500]">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {EXCHANGES.map((e) => {
                const sym = e.indices[0]!
                const q = quotes[sym]
                const ss = sessionOf(e, new Date(now), q?.session)
                return (
                  <tr key={e.id} className={cx('cursor-pointer transition hover:bg-subtle/60', e.id === home.id && 'bg-primary/5')} onClick={() => nav(symbolPath(sym))}>
                    <td className="px-5 py-2.5"><span className="flex items-center gap-3"><span className="text-[20px] leading-none" aria-hidden>{e.flag}</span><span><b className="block font-[560]">{e.name}</b><span className="block text-[12px] text-faint">{e.venue} · {e.currency}</span></span></span></td>
                    <td className="px-3 py-2.5 text-muted">{nameOf(sym, q)}</td>
                    <td className="px-3 py-2.5 text-right"><LivePrice symbol={sym} quote={q} currency={false} className="font-[520]" /></td>
                    <td className="px-3 py-2.5 text-right">{q ? <Change pct={q.changePct} pill className="text-[12px]" /> : <span className="skeleton inline-block h-5 w-14" />}</td>
                    <td className="px-3 py-2.5">{q && q.spark.length > 1 ? <Sparkline values={q.spark} width={88} height={26} fill={false} color={q.changePct >= 0 ? 'var(--c-pos)' : 'var(--c-neg)'} /> : null}</td>
                    <td className="num px-3 py-2.5 text-muted">{ss.localTime}</td>
                    <td className="px-5 py-2.5"><span className={cx('inline-flex items-center gap-1.5 rounded-pill px-2 py-0.5 text-[12px] font-[540]', ss.session === 'open' ? 'bg-pos/12 text-pos' : ss.session === 'closed' ? 'bg-subtle text-muted' : 'bg-warn/14 text-warn')}><span className={cx('size-1.5 rounded-full', ss.session === 'open' ? 'live-dot bg-pos' : ss.session === 'closed' ? 'bg-faint' : 'bg-warn')} />{ss.session === 'open' ? 'Open' : ss.session === 'closed' ? 'Closed' : ss.label}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {BOARDS.map((b) => (
          <Card key={b.title} className="overflow-hidden pb-2">
            <CardHead title={b.title} />
            <div className="mt-2 divide-y divide-line">
              {b.symbols.map((s) => <QuoteRow key={s} symbol={s} quote={quotes[s]} to={symbolPath(s)} sub={quotes[s] ? <span className={cx(quotes[s]!.kind === 'fx' && 'num')}>{displaySymbol(s)}{quotes[s]!.kind === 'future' ? ' · futures' : ''}</span> : undefined} />)}
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-center text-[12px] text-faint">Prices from public market data and may be delayed by 15 minutes or more, depending on the exchange; crypto streams live from Coinbase. Finio is not investment advice.</p>
    </>
  )
}
