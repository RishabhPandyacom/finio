import { ArrowLeft, Bell, BellOff, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AreaChart } from '../components/charts/charts'
import { AlertDialog, TradeDialog, TYPE_TONE, type TradeDraft } from '../components/invest'
import { AssetMark, Change, displaySymbol, fmtPct, fmtPrice, fmtVolume, LivePrice, MarketStatus, nameOf, NewsList, RangeBar, showsCurrency } from '../components/market'
import { Badge, Button, Card, CardHead, IconButton, Segmented, cx, toast } from '../components/ui'
import { useFmt } from '../hooks/useData'
import { useInstruments, usePortfolio, useQuotes, useSeries } from '../hooks/useMarket'
import { describeAlert } from '../lib/market/alerts'
import { fetchNews, type NewsItem, type Range } from '../lib/market/api'
import { formatDate } from '../lib/dates'
import { exchangeOf, sessionOf } from '../lib/market/exchanges'
import { sortTrades } from '../lib/portfolio'
import { useStore } from '../store/useStore'
import { fmtQty } from './Portfolio'

const RANGES: { value: Range; label: string }[] = [{ value: '1d', label: '1D' }, { value: '5d', label: '5D' }, { value: '1mo', label: '1M' }, { value: '6mo', label: '6M' }, { value: 'ytd', label: 'YTD' }, { value: '1y', label: '1Y' }, { value: '5y', label: '5Y' }, { value: 'max', label: 'Max' }]
const KIND_NAME = { stock: 'Stock', etf: 'ETF', fund: 'Fund', crypto: 'Crypto', fx: 'Currency', index: 'Index', future: 'Futures', other: 'Asset' } as const

export default function SymbolPage() {
  const symbol = decodeURIComponent(useParams().symbol ?? '').toUpperCase()
  const quotes = useQuotes(useMemo(() => [symbol], [symbol]))
  const q = quotes[symbol]
  const inst = useInstruments()[symbol]
  const [range, setRange] = useState<Range>('1d')
  const s = useSeries(symbol, range)
  const { m } = useFmt()
  const p = usePortfolio()
  const pos = p.rows.find((r) => r.symbol === symbol) ?? p.closed.find((r) => r.symbol === symbol)
  const trades = useMemo(() => sortTrades(p.trades.filter((t) => t.symbol === symbol)).reverse(), [p.trades, symbol])
  const watchlist = useStore((st) => st.watchlist)
  const watching = watchlist.some((w) => w.id === symbol)
  const watch = useStore((st) => st.watch)
  const unwatch = useStore((st) => st.unwatch)
  const alerts = useStore((st) => st.alerts).filter((a) => a.symbol === symbol)
  const deleteAlert = useStore((st) => st.deleteAlert)
  const rearm = useStore((st) => st.setAlertTriggered)
  const deleteTrades = useStore((st) => st.deleteTrades)
  const saveTrade = useStore((st) => st.saveTrade)
  const enabled = useStore((st) => st.settings.liveMarkets)
  const [trade, setTrade] = useState<TradeDraft | null>(null)
  const [alertOpen, setAlertOpen] = useState(false)

  const [news, setNews] = useState<NewsItem[]>([])
  const [newsBusy, setNewsBusy] = useState(true)
  const [newsErr, setNewsErr] = useState<string>()
  useEffect(() => {
    setNews([]); setNewsBusy(true); setNewsErr(undefined)
    if (!enabled) { setNewsBusy(false); setNewsErr('Live data is off in Settings.'); return }
    const ctl = new AbortController()
    fetchNews([symbol], ctl.signal).then((n) => setNews(n.slice(0, 10))).catch((e: Error) => { if (e.name !== 'AbortError') setNewsErr(e.message) }).finally(() => setNewsBusy(false))
    return () => ctl.abort()
  }, [symbol, enabled])

  const name = nameOf(symbol, q, inst?.name)
  const kind = q?.kind ?? inst?.kind ?? 'stock'
  const cur = q?.currency ?? inst?.currency ?? 'USD'
  const ex = exchangeOf(symbol, kind)
  const priceFmt = (v: number): string => fmtPrice(v, cur, 'en-US', { currency: showsCurrency(kind) })

  // On 1D the price chart's reference is the previous close; on longer ranges it is the first point.
  const pts = useMemo(() => {
    const d = s.data
    if (!d) return []
    const out = d.t.map((t, i) => ({ x: String(t), y: d.c[i]! }))
    if (q && out.length && range === '1d') out.push({ x: String(q.time || Date.now()), y: q.price })
    return out
  }, [s.data, q, range])
  const first = range === '1d' ? q?.prevClose ?? pts[0]?.y : pts[0]?.y
  const last = pts[pts.length - 1]?.y
  const periodChange = first && last ? (last - first) / first : 0
  const tLabel = (x: string): string => {
    const d = new Date(Number(x))
    if (range === '1d') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: q?.timezone })
    if (range === '5d') return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: q?.timezone })
    if (range === '5y' || range === 'max') return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  const tipLabel = (x: string): string => new Date(Number(x)).toLocaleString('en-US', range === '1d' || range === '5d' ? { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: q?.timezone } : { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <>
      <Link to="/app/markets" className="mb-5 inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-text"><ArrowLeft size={15} />Markets</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <AssetMark symbol={symbol} kind={kind} size={52} />
          <div>
            <h1 className="text-[28px] font-[500] leading-tight tracking-[-0.018em]">{name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-muted"><b className="font-[560] text-text">{displaySymbol(symbol)}</b>{ex ? <span>· {ex.flag} {ex.venue}, {ex.name}</span> : q?.exchange ? <span>· {q.exchange}</span> : null}<Badge>{KIND_NAME[kind]}</Badge>{ex ? <MarketStatus className="text-[13px]" exchange={ex} period={q?.session} /> : <span className="text-[13px] text-faint">{kind === 'crypto' ? 'Trades around the clock' : kind === 'fx' ? 'Trades 24 hours, Monday to Friday' : 'Futures market'}</span>}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { if (watching) { void unwatch(symbol); toast(`Removed ${displaySymbol(symbol)} from your watchlist`) } else { void watch(symbol, q ? { id: symbol, name: q.name, kind: q.kind, currency: q.currency, exchange: q.exchange } : undefined); toast(`Watching ${displaySymbol(symbol)}`) } }}>
            <Star size={16} className={watching ? 'text-warn' : ''} fill={watching ? 'currentColor' : 'none'} />{watching ? 'Watching' : 'Watch'}
          </Button>
          <Button onClick={() => setAlertOpen(true)} disabled={!q}><Bell size={16} />Alert</Button>
          {kind !== 'index' && kind !== 'fx' && <Button variant="primary" onClick={() => setTrade({ symbol })}><Plus size={16} />Add trade</Button>}
        </div>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[40px] font-[460] leading-none tracking-[-0.025em]"><LivePrice symbol={symbol} quote={q} currency={showsCurrency(kind)} /></p>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[14px]">
                {q && <Change pct={range === '1d' ? q.changePct : periodChange} abs={range === '1d' ? q.change : last && first ? last - first : undefined} currency={showsCurrency(kind) ? cur : undefined} />}
                <span className="text-faint">{range === '1d' ? (!ex || sessionOf(ex, new Date(), q?.session).session !== 'closed' ? 'today' : 'last session') : RANGES.find((r) => r.value === range)!.label === 'Max' ? 'all time' : `past ${RANGES.find((r) => r.value === range)!.label}`}</span>
                {q?.time ? <span className="text-[12.5px] text-faint">· {new Date(q.time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: q.timezone, timeZoneName: 'short' })}</span> : null}
              </p>
            </div>
            <div className="scroll-thin -mx-1 max-w-full overflow-x-auto px-1"><Segmented value={range} onChange={setRange} options={RANGES} /></div>
          </div>
          <div className="mt-5">
            {pts.length > 1 ? (
              <AreaChart data={pts} height={320} yWidth={64} fmt={(v) => priceFmt(v).replace(/\.\d+$/, (x) => (Math.abs(v) >= 1000 ? '' : x))} label={tLabel} tipLabel={tipLabel}
                color={periodChange >= 0 ? 'var(--c-pos)' : 'var(--c-neg)'} baseline={range === '1d' ? q?.prevClose : undefined} xTicks={range === '1d' ? 5 : 6} />
            ) : s.error ? <div className="grid h-[320px] place-items-center text-[14px] text-muted">{s.error}</div> : <div className="skeleton h-[320px]" />}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-[15px] font-[560]">Key stats</h3>
          <dl className="mt-4 space-y-4 text-[14px]">
            <div><div className="mb-1.5 flex justify-between"><dt className="text-muted">Day range</dt><dd className="num">{q?.dayLow !== undefined ? `${priceFmt(q.dayLow)} – ${priceFmt(q.dayHigh!)}` : '–'}</dd></div><RangeBar low={q?.dayLow} high={q?.dayHigh} value={q?.price} /></div>
            <div><div className="mb-1.5 flex justify-between"><dt className="text-muted">52-week range</dt><dd className="num">{q?.yearLow !== undefined ? `${priceFmt(q.yearLow)} – ${priceFmt(q.yearHigh!)}` : '–'}</dd></div><RangeBar low={q?.yearLow} high={q?.yearHigh} value={q?.price} /></div>
            {q?.yearHigh ? <div className="flex justify-between"><dt className="text-muted">From 52-week high</dt><dd className={cx('num', q.price < q.yearHigh ? 'text-neg' : 'text-pos')}>{fmtPct(q.price / q.yearHigh - 1)}</dd></div> : null}
            <div className="flex justify-between"><dt className="text-muted">Previous close</dt><dd className="num">{q ? priceFmt(q.prevClose) : '–'}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Volume</dt><dd className="num">{fmtVolume(q?.volume)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Currency</dt><dd>{cur}</dd></div>
          </dl>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-4">
          {pos && (
            <Card className="overflow-hidden">
              <CardHead title="Your position" right={<Button size="sm" onClick={() => setTrade({ symbol })}><Plus size={14} />Trade</Button>} />
              <div className="mt-4 grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-4">
                {[
                  ['Market value', m(pos.value), `${fmtQty(pos.quantity)} ${kind === 'crypto' ? 'units' : pos.quantity === 1 ? 'share' : 'shares'}`],
                  ['Average cost', fmtPrice(pos.avgCost, pos.currency), pos.quantity ? `Cost basis ${m(pos.costBase)}` : 'Position closed'],
                  ['Total gain', <span className={pos.totalReturn >= 0 ? 'text-pos' : 'text-neg'}>{m(pos.totalReturn, { sign: true })}</span>, fmtPct(pos.returnPct)],
                  ['Today', <span className={pos.dayChange >= 0 ? 'text-pos' : 'text-neg'}>{m(pos.dayChange, { sign: true })}</span>, `${fmtPct(pos.weight, false)} of portfolio`],
                ].map(([l, v, sub]) => <div key={l as string} className="bg-card p-4"><p className="text-[12.5px] text-muted">{l}</p><p className="num mt-1 text-[18px] font-[520]">{v}</p><p className="text-[12px] text-faint">{sub}</p></div>)}
              </div>
              <ul className="divide-y divide-line">
                {trades.map((t) => (
                  <li key={t.id} className="group flex items-center gap-3 px-5 py-2.5 text-[14px]">
                    <span className="num w-24 text-[13px] text-faint">{formatDate(t.date)}</span>
                    <Badge tone={TYPE_TONE[t.type]} className="w-[68px] justify-center capitalize">{t.type}</Badge>
                    <span className="num flex-1 text-muted">{t.type === 'dividend' ? 'Cash dividend' : `${fmtQty(t.quantity)} at ${fmtPrice(t.price, t.currency)}`}</span>
                    <span className="num font-[520]">{fmtPrice(t.type === 'dividend' ? t.price : t.quantity * t.price, t.currency)}</span>
                    <span className="flex opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <IconButton label="Edit trade" onClick={() => setTrade({ ...t })}><Pencil size={14} /></IconButton>
                      <IconButton label="Delete trade" onClick={() => { void deleteTrades([t.id]); toast('Trade deleted', { action: { label: 'Undo', run: () => void saveTrade(t) } }) }}><Trash2 size={14} /></IconButton>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="overflow-hidden">
            <CardHead title={`News about ${displaySymbol(symbol)}`} />
            <div className="mt-1"><NewsList items={news} loading={newsBusy} error={newsErr} quotes={quotes} /></div>
          </Card>
        </div>

        <Card className="content-start self-start">
          <CardHead title="Price alerts" hint="Checked while Finio is open." right={<Button size="sm" disabled={!q} onClick={() => setAlertOpen(true)}><Plus size={14} />New</Button>} />
          {alerts.length ? (
            <ul className="mt-3 divide-y divide-line">
              {alerts.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-[14px]">
                  <span className={cx('grid size-8 place-items-center rounded-full', a.triggeredAt ? 'bg-subtle text-faint' : 'bg-primary/10 text-primary')}>{a.triggeredAt ? <BellOff size={15} /> : <Bell size={15} />}</span>
                  <span className="flex-1">{describeAlert(a, priceFmt)}<span className="block text-[12px] text-faint">{a.triggeredAt ? `Triggered ${formatDate(new Date(a.triggeredAt).toISOString().slice(0, 10))}` : q ? `${fmtPct(a.price / q.price - 1)} from now` : 'Armed'}</span></span>
                  {a.triggeredAt && <Button size="sm" variant="ghost" onClick={() => void rearm([a.id], undefined)}>Re-arm</Button>}
                  <IconButton label="Delete alert" onClick={() => void deleteAlert(a.id)}><Trash2 size={14} /></IconButton>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 pb-5 pt-3 text-[14px] text-faint">No alerts. Set one to hear when {displaySymbol(symbol)} crosses a price.</p>}
        </Card>
      </div>

      <TradeDialog open={!!trade} onClose={() => setTrade(null)} draft={trade ?? undefined} quote={q} />
      {alertOpen && <AlertDialog open onClose={() => setAlertOpen(false)} symbol={symbol} quote={q} />}
    </>
  )
}
