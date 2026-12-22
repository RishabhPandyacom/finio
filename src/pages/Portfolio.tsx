import { ChevronDown, FileUp, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Coin } from '../art/Art'
import { AreaChart, Donut } from '../components/charts/charts'
import { ImportTradesDialog, TradeDialog, TYPE_TONE, type TradeDraft } from '../components/invest'
import { ExchangeTag, AssetMark, Change, displaySymbol, fmtPct, fmtPrice, LivePrice, MarketStatus, nameOf, symbolPath } from '../components/market'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, CardHead, IconButton, Segmented, cx, toast } from '../components/ui'
import { useFmt } from '../hooks/useData'
import { usePerformance, usePortfolio } from '../hooks/useMarket'
import { addMonths, formatDate, today } from '../lib/dates'
import { allocationBy } from '../lib/portfolio'
import { sessionOf } from '../lib/market/exchanges'
import { useHomeMarket } from '../hooks/useMarket'
import type { AssetKind } from '../lib/types'
import { useStore } from '../store/useStore'

type Range = '1m' | '6m' | 'ytd' | '1y' | 'all'
const KIND_LABEL: Record<AssetKind, string> = { stock: 'Stocks', etf: 'ETFs', fund: 'Funds', crypto: 'Crypto', fx: 'Currencies', index: 'Indices', future: 'Futures', other: 'Other' }
const KIND_COLOR: Record<AssetKind, string> = { stock: '#5266eb', etf: '#0f9d76', fund: '#1f8fbf', crypto: '#d9a33a', fx: '#7a5af5', index: '#8a8f98', future: '#c2513a', other: '#b4b8c0' }

export default function Portfolio() {
  const p = usePortfolio()
  const home = useHomeMarket()
  const { w, m } = useFmt()
  const nav = useNavigate()
  const loadDemo = useStore((s) => s.loadDemo)
  const deleteTrades = useStore((s) => s.deleteTrades)
  const saveTrade = useStore((s) => s.saveTrade)
  const [range, setRange] = useState<Range>('1y')
  const [trade, setTrade] = useState<TradeDraft | null>(null)
  const [importing, setImporting] = useState(false)
  const [split, setSplit] = useState<'kind' | 'holding'>('holding')
  const [showClosed, setShowClosed] = useState(false)
  const [hover, setHover] = useState<string | null>(null)

  const end = today()
  const from = range === '1m' ? addMonths(end, -1) : range === '6m' ? addMonths(end, -6) : range === 'ytd' ? `${end.slice(0, 4)}-01-01` : range === '1y' ? addMonths(end, -12) : undefined
  const perf = usePerformance(from)
  const series = useMemo(() => {
    const pts = perf.points
    if (!pts.length) return pts
    // Today's point uses live prices, so the chart ends where the headline number is.
    return [...pts.slice(0, -1), { ...pts[pts.length - 1]!, value: p.totals.value }]
  }, [perf.points, p.totals.value])
  const startV = series[0]?.value ?? 0, startInv = series[0]?.invested ?? 0
  const endV = series[series.length - 1]?.value ?? 0, endInv = series[series.length - 1]?.invested ?? 0
  const periodGain = (endV - endInv) - (startV - startInv)

  const slices = useMemo(() => {
    const raw = split === 'kind' ? allocationBy(p.rows, (r) => r.kind).map((s) => ({ id: s.key, label: KIND_LABEL[s.key as AssetKind] ?? s.key, value: s.value, color: KIND_COLOR[s.key as AssetKind] ?? '#999' }))
      : p.rows.slice(0, 7).map((r, i) => ({ id: r.symbol, label: displaySymbol(r.symbol), value: r.value, color: ['#5266eb', '#0f9d76', '#d9a33a', '#d1568a', '#1f8fbf', '#7a5af5', '#c2513a'][i]! }))
    const rest = split === 'holding' ? p.rows.slice(7).reduce((a, r) => a + r.value, 0) : 0
    return rest ? [...raw, { id: 'rest', label: 'Everything else', value: rest, color: '#b4b8c0' }] : raw
  }, [p.rows, split])

  const recent = useMemo(() => [...p.trades].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12), [p.trades])

  if (!p.trades.length) {
    return (
      <>
        <PageHead title="Portfolio" sub={<MarketStatus />} />
        <Card className="relative overflow-hidden">
          <div className="bg-grid bg-grid-fade pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative flex flex-col items-center px-6 py-16 text-center">
            <div className="relative mb-6 h-24 w-40" aria-hidden>
              {[{ l: 0, t: 18, s: 64, d: 0 }, { l: 52, t: 0, s: 76, d: 0.15 }, { l: 100, t: 22, s: 58, d: 0.3 }].map((c, i) => (
                <div key={i} className="absolute" style={{ left: c.l, top: c.t, width: c.s, animation: `drop .9s ${c.d}s cubic-bezier(.3,.9,.4,1) both` }}><div style={{ animation: `bob ${5 + i}s ${1 + c.d}s ease-in-out infinite` }}><Coin /></div></div>
              ))}
            </div>
            <h2 className="text-[24px] font-[500] tracking-[-0.015em]">Track every investment, at live prices</h2>
            <p className="mt-2 max-w-md text-[15px] text-muted">Stocks, ETFs, funds and crypto in any currency. Add trades by hand or import your broker’s export, and Finio works out cost basis, gains and dividends.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => setTrade({})}><Plus size={16} />Add a trade</Button>
              <Button onClick={() => setImporting(true)}><FileUp size={16} />Import from broker</Button>
              <Button variant="ghost" onClick={() => void loadDemo().then(() => toast('Sample data loaded'))}><Sparkles size={16} />Try sample data</Button>
            </div>
          </div>
        </Card>
        <TradeDialog open={!!trade} onClose={() => setTrade(null)} draft={trade ?? undefined} />
        <ImportTradesDialog open={importing} onClose={() => setImporting(false)} />
      </>
    )
  }

  const t = p.totals
  return (
    <>
      <PageHead title="Portfolio" sub={<MarketStatus />}
        right={<><Button onClick={() => setImporting(true)}><FileUp size={16} />Import</Button><Button variant="primary" onClick={() => setTrade({})}><Plus size={16} />Add trade</Button></>} />

      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[13px] text-muted">Portfolio value</p>
              <p className="num mt-1.5 text-[40px] font-[460] leading-none tracking-[-0.025em]">{w(t.value)}</p>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
                <span className={cx('num font-[540]', t.dayChange >= 0 ? 'text-pos' : 'text-neg')}>{m(t.dayChange, { sign: true })} ({fmtPct(t.dayChangePct)}) <span className="font-[400] text-faint">{sessionOf(home).session === 'closed' && !p.rows.some((r) => r.kind === 'crypto') ? 'last session' : 'today'}</span></span>
                <span className={cx('num font-[540]', periodGain >= 0 ? 'text-pos' : 'text-neg')}>{m(periodGain, { sign: true, cents: false })} <span className="font-[400] text-faint">{range === 'all' ? 'all time' : `gain over ${range === 'ytd' ? 'the year to date' : range.toUpperCase()}`}</span></span>
              </p>
            </div>
            <div className="scroll-thin -mx-1 max-w-full overflow-x-auto px-1"><Segmented<Range> value={range} onChange={setRange} options={[{ value: '1m', label: '1M' }, { value: '6m', label: '6M' }, { value: 'ytd', label: 'YTD' }, { value: '1y', label: '1Y' }, { value: 'all', label: 'All' }]} /></div>
          </div>
          <div className="mt-4">
            {series.length > 1 ? (
              <AreaChart data={series.map((x) => ({ x: x.date, y: x.value }))} compare={series.map((x) => x.invested)} compareLabel="Invested" height={260} yWidth={60}
                color={endV - endInv >= startV - startInv ? 'var(--c-pos)' : 'var(--c-neg)'} fmt={(v) => w(v).replace(/,\d{3}$/, 'k')} label={(x) => new Date(`${x}T12:00:00Z`).toLocaleDateString('en-US', range === 'all' || range === '1y' ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' })} tipLabel={(x) => formatDate(x, 'en-US', 'short')} />
            ) : <div className="skeleton h-[260px]" />}
            <p className="mt-2 flex items-center gap-4 text-[12.5px] text-faint"><span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-current text-pos" />Value</span><span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-faint" />Money invested</span>{!perf.ready && <span>Loading price history…</span>}</p>
          </div>
        </Card>

        <div className="grid gap-4">
          <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line p-0">
            {[
              ['Total return', <span className={t.totalReturn >= 0 ? 'text-pos' : 'text-neg'}>{m(t.totalReturn, { sign: true, cents: false })}</span>, fmtPct(t.returnPct)],
              ['Unrealised', <span className={t.unrealized >= 0 ? 'text-pos' : 'text-neg'}>{m(t.unrealized, { sign: true, cents: false })}</span>, 'on open positions'],
              ['Realised', m(t.realized, { sign: true, cents: false }), 'from sales'],
              ['Dividends', m(t.dividends, { cents: false }), 'received'],
            ].map(([label, v, sub]) => (
              <div key={label as string} className="bg-card p-4"><p className="text-[12.5px] text-muted">{label}</p><p className="num mt-1 text-[19px] font-[520] tracking-[-0.01em]">{v}</p><p className="text-[12px] text-faint">{sub}</p></div>
            ))}
          </Card>
          <Card>
            <CardHead title="Allocation" right={<Segmented value={split} onChange={setSplit} options={[{ value: 'holding', label: 'Holding' }, { value: 'kind', label: 'Type' }]} />} />
            <div className="flex items-center gap-4 p-5 pt-3">
              <Donut slices={slices} size={124} thickness={16} fmt={w} active={hover} onHover={setHover} center={<span className="text-[12px] text-faint">{p.rows.length} held</span>} />
              <ul className="min-w-0 flex-1 space-y-1.5 text-[13px]">
                {slices.map((s) => (
                  <li key={s.id} className={cx('flex items-center gap-2 transition', hover && hover !== s.id && 'opacity-45')} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate">{s.label}</span>
                    <span className="num ml-auto text-muted">{fmtPct(t.value ? s.value / t.value : 0, false)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </div>
      </div>

      {(p.fxMissing.length > 0 || !t.priced) && (
        <p className="mb-3 rounded-md bg-warn/10 px-4 py-2.5 text-[13.5px] text-warn">
          {!t.priced ? 'Some prices have not loaded, so those holdings are shown at cost. ' : ''}{p.fxMissing.length ? `No exchange rate yet for ${p.fxMissing.join(', ')}; shown 1:1 for now.` : ''}
        </p>
      )}

      <Card className="mb-4 overflow-hidden">
        <CardHead title="Holdings" hint={`Average-cost basis. Each holding is priced in its own currency and converted to ${p.base}. Prices refresh every 20 seconds; crypto streams live.`} />
        <div className="scroll-thin mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-[14px]">
            <thead><tr className="border-y border-line text-left text-[12px] text-faint">
              <th className="px-5 py-2.5 font-[500]">Asset</th><th className="px-3 py-2.5 text-right font-[500]">Price</th><th className="px-3 py-2.5 text-right font-[500]">Quantity</th>
              <th className="px-3 py-2.5 text-right font-[500]">Value</th><th className="px-3 py-2.5 text-right font-[500]">Today</th><th className="px-3 py-2.5 text-right font-[500]">Total gain</th><th className="w-36 px-5 py-2.5 font-[500]">Weight</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {p.rows.map((r) => {
                const q = p.quotes[r.symbol]
                return (
                  <tr key={r.symbol} className="cursor-pointer transition hover:bg-subtle/60" onClick={() => nav(symbolPath(r.symbol))}>
                    <td className="px-5 py-3"><Link to={symbolPath(r.symbol)} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}><AssetMark symbol={r.symbol} kind={r.kind} size={34} /><span className="min-w-0"><b className="block font-[560]">{displaySymbol(r.symbol)}</b><span className="block max-w-[240px] truncate text-[12.5px] text-faint">{nameOf(r.symbol, undefined, r.name)} <ExchangeTag symbol={r.symbol} kind={r.kind} /></span></span></Link></td>
                    <td className="px-3 py-3 text-right"><LivePrice symbol={r.symbol} quote={q ?? { ...fakeQuote(r.price, r.currency) }} className="font-[520]" /><span className="block">{q ? <Change pct={q.changePct} className="text-[12px]" /> : <span className="text-[12px] text-faint">at cost</span>}</span></td>
                    <td className="num px-3 py-3 text-right text-muted">{fmtQty(r.quantity)}<span className="block text-[12px] text-faint">avg {fmtPrice(r.avgCost, r.currency)}</span></td>
                    <td className="num px-3 py-3 text-right font-[540]">{m(r.value)}</td>
                    <td className={cx('num px-3 py-3 text-right', r.dayChange > 0 ? 'text-pos' : r.dayChange < 0 ? 'text-neg' : 'text-faint')}>{m(r.dayChange, { sign: true })}</td>
                    <td className={cx('num px-3 py-3 text-right', r.totalReturn >= 0 ? 'text-pos' : 'text-neg')}>{m(r.totalReturn, { sign: true })}<span className="block text-[12px]">{fmtPct(r.returnPct)}</span></td>
                    <td className="px-5 py-3"><div className="flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-primary" style={{ width: `${r.weight * 100}%` }} /></div><span className="num w-11 text-right text-[12.5px] text-muted">{fmtPct(r.weight, false)}</span></div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {p.closed.length > 0 && (
          <div className="border-t border-line">
            <button className="flex w-full items-center gap-2 px-5 py-3 text-[13.5px] text-muted hover:text-text" onClick={() => setShowClosed((x) => !x)}><ChevronDown size={15} className={cx('transition', showClosed && 'rotate-180')} />{p.closed.length} closed position{p.closed.length === 1 ? '' : 's'}</button>
            {showClosed && (
              <ul className="divide-y divide-line border-t border-line">
                {p.closed.map((r) => (
                  <li key={r.symbol}><Link to={symbolPath(r.symbol)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-subtle/60"><AssetMark symbol={r.symbol} kind={r.kind} size={28} /><span className="flex-1 text-[14px] font-[540]">{displaySymbol(r.symbol)}<span className="ml-2 font-[400] text-faint">sold {formatDate(r.lastDate)}</span></span><span className={cx('num text-[14px]', r.totalReturn >= 0 ? 'text-pos' : 'text-neg')}>{m(r.totalReturn, { sign: true })} realised</span></Link></li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Card>
        <CardHead title="Activity" hint="Your most recent trades and dividends." />
        <ul className="mt-2 divide-y divide-line">
          {recent.map((tr) => (
            <li key={tr.id} className="group flex items-center gap-3 px-5 py-2.5">
              <span className="num w-24 shrink-0 text-[13px] text-faint">{formatDate(tr.date)}</span>
              <Badge tone={TYPE_TONE[tr.type]} className="w-[68px] justify-center capitalize">{tr.type}</Badge>
              <Link to={symbolPath(tr.symbol)} className="w-20 shrink-0 font-[560] hover:text-primary">{displaySymbol(tr.symbol)}</Link>
              <span className="num min-w-0 flex-1 truncate text-[13.5px] text-muted">{tr.type === 'dividend' ? 'Cash dividend' : `${fmtQty(tr.quantity)} at ${fmtPrice(tr.price, tr.currency)}`}{tr.fees ? ` · fee ${fmtPrice(tr.fees, tr.currency)}` : ''}</span>
              <span className="num text-[14px] font-[520]">{fmtPrice(tr.type === 'dividend' ? tr.price : tr.quantity * tr.price, tr.currency)}</span>
              <span className="flex opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                <IconButton label="Edit trade" onClick={() => setTrade({ ...tr })}><Pencil size={14} /></IconButton>
                <IconButton label="Delete trade" onClick={() => { void deleteTrades([tr.id]); toast('Trade deleted', { action: { label: 'Undo', run: () => void saveTrade(tr) } }) }}><Trash2 size={14} /></IconButton>
              </span>
            </li>
          ))}
        </ul>
        {p.trades.length > recent.length && <p className="px-5 pb-4 pt-1 text-[13px] text-faint">Showing the latest {recent.length} of {p.trades.length}. Open an asset to see all of its trades.</p>}
      </Card>

      <TradeDialog open={!!trade} onClose={() => setTrade(null)} draft={trade ?? undefined} />
      <ImportTradesDialog open={importing} onClose={() => setImporting(false)} />
    </>
  )
}

export const fmtQty = (q: number): string => (Number.isInteger(q) ? q.toLocaleString('en-US') : q.toLocaleString('en-US', { maximumFractionDigits: q < 1 ? 6 : 4 }))
const fakeQuote = (price: number, currency: string) => ({ symbol: '', name: '', kind: 'stock' as const, currency, exchange: '', price, prevClose: price, change: 0, changePct: 0, time: 0, spark: [] })
