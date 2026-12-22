import { ArrowDownRight, ArrowRight, ArrowUpRight, FileUp, LineChart, Sparkles, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BarChart, Donut, Sparkline } from '../components/charts/charts'
import { CatDot, Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { TxRow } from '../components/TxRow'
import { Button, Card, CardHead, EmptyState, ProgressBar, cx, toast } from '../components/ui'
import { useData, useFmt, useForecast } from '../hooks/useData'
import { inRange, monthlySeries, monthTotals, spendByCategory, totals } from '../lib/analytics'
import { budgetRows } from '../lib/budgets'
import { addMonthKey, formatDate, formatMonth, monthEnd, monthStart, relativeDays } from '../lib/dates'
import { goalProgress } from '../lib/goals'
import { buildInsights } from '../lib/insights'
import { netWorthSeries, position } from '../lib/networth'
import { useStore } from '../store/useStore'
import { AssetMark, Change, displaySymbol, fmtPct, LivePrice, MarketStatus, QuoteRow, symbolPath } from '../components/market'
import { useHomeMarket, useInvestmentHistory, usePortfolio, useQuotes } from '../hooks/useMarket'
import { headlineIndices } from './Markets'

const TONE = { pos: 'text-pos bg-pos/12', warn: 'text-warn bg-warn/14', neg: 'text-neg bg-neg/12', info: 'text-primary bg-primary/12' } as const

function Delta({ v, good = 'up', label }: { v: number; good?: 'up' | 'down'; label?: string }) {
  if (!Number.isFinite(v) || Math.abs(v) < 0.005) return <span className="text-[12.5px] text-faint">{label ?? 'No change'}</span>
  const up = v > 0
  const ok = good === 'up' ? up : !up
  return <span className={cx('inline-flex items-center gap-0.5 text-[12.5px] font-[520]', ok ? 'text-pos' : 'text-neg')}>{up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(Math.round(v * 100))}%<span className="ml-1 font-[400] text-faint">{label}</span></span>
}

export default function Overview() {
  const d = useData()
  const { m, w, k } = useFmt()
  const nav = useNavigate()
  const loadDemo = useStore((s) => s.loadDemo)
  const settings = useStore((s) => s.settings)
  const fc = useForecast({ horizon: 45 })
  const [hoverCat, setHoverCat] = useState<string | null>(null)

  const prevKey = addMonthKey(d.month, -1)
  const series = useMemo(() => monthlySeries(d.transactions, d.cats, addMonthKey(d.month, -11), d.month), [d.transactions, d.cats, d.month])
  const cur = useMemo(() => monthTotals(d.transactions, d.cats, d.month), [d.transactions, d.cats, d.month])
  const curTx = useMemo(() => inRange(d.transactions, monthStart(d.month), monthEnd(d.month)), [d.transactions, d.month])
  const pf = usePortfolio()
  const investAt = useInvestmentHistory()
  const watchlist = useStore((s) => s.watchlist)
  const live = settings.liveMarkets
  const home = useHomeMarket()
  const marketSyms = useMemo(() => [...headlineIndices(home).slice(0, 3), ...watchlist.slice(0, 4).map((w) => w.id)], [watchlist, home])
  const mq = useQuotes(live ? marketSyms : [])
  const nw = useMemo(() => {
    const out = netWorthSeries(d.accounts, d.transactions, d.items, addMonthKey(d.month, -11), d.month, investAt)
    return out
  }, [d.accounts, d.transactions, d.items, d.month, investAt])
  const pos = useMemo(() => position(d.accounts, d.transactions, d.items, undefined, pf.totals.value), [d.accounts, d.transactions, d.items, pf.totals.value])
  const cat = useMemo(() => spendByCategory(curTx, d.cats), [curTx, d.cats])
  const budgets = useMemo(() => budgetRows(d.budgets, d.transactions, d.cats, d.month, d.anchor, d.firstMonth).slice(0, 4), [d.budgets, d.transactions, d.cats, d.month, d.anchor, d.firstMonth])
  const insights = useMemo(() => buildInsights({ txs: d.transactions, cats: d.cats, recurring: d.recurring, budgets: d.budgets, goals: d.goals, forecast: fc?.forecast ?? null, anchor: d.anchor, month: d.month, firstMonth: d.firstMonth, fmt: { currency: settings.currency, locale: settings.locale } }), [d, fc, settings.currency, settings.locale])
  const acctName = useMemo(() => new Map(d.accounts.map((a) => [a.id, a.name])), [d.accounts])

  if (!d.accounts.length && !pf.trades.length) {
    return (
      <>
        <PageHead title="Welcome to Finio" sub="Your money, on your device. Nothing leaves this browser." />
        <Card>
          <EmptyState icon={<Wallet size={22} />} title="Start with a statement, or look around first"
            body="Import a CSV, OFX or QIF export from any bank. Or load a year of sample data to see everything working."
            action={<div className="flex flex-wrap justify-center gap-2"><Button variant="primary" onClick={() => nav('/app/import')}><FileUp size={16} />Import a statement</Button><Button onClick={() => void loadDemo().then(() => toast('Sample data loaded'))}><Sparkles size={16} />Load sample data</Button></div>} />
        </Card>
      </>
    )
  }

  const hour = new Date().getHours()
  const greet = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const prevSameDay = `${prevKey}-${d.anchor.slice(8, 10)}`
  const prev = totals(inRange(d.transactions, monthStart(prevKey), prevSameDay), d.cats)
  const nwStart = nw[0]?.net ?? 0
  const nwDelta = nwStart !== 0 ? (pos.net - nwStart) / Math.abs(nwStart) : 0
  const topSlices = cat.slice(0, 6)
  const rest = cat.slice(6).reduce((a, s) => a + s.amount, 0)
  const slices = [...topSlices.map((s) => ({ id: s.categoryId, label: d.cats.get(s.categoryId)?.name ?? 'Other', value: s.amount, color: d.cats.get(s.categoryId)?.color ?? '#6c7a89' })), ...(rest > 0 ? [{ id: '__rest', label: 'Everything else', value: rest, color: 'var(--c-line-strong)' }] : [])]
  const recent = [...d.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.key.localeCompare(a.key)).slice(0, 7)
  const goals = d.goals.slice(0, 3)

  return (
    <>
      <PageHead title={`${greet}.`} sub={`${formatMonth(d.month, settings.locale)} · as of ${formatDate(d.anchor, settings.locale, 'long')}`}
        right={<><Button onClick={() => nav('/app/import')}><FileUp size={15} />Import</Button></>} />

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-[13px] font-[500] text-muted">Net worth</p>
          <p className="num mt-2 text-[34px] font-[480] leading-none tracking-[-0.02em]">{w(pos.net)}</p>
          <div className="mt-3 flex items-end justify-between"><Delta v={nwDelta} label="12 months" /><Sparkline values={nw.map((p) => p.net)} /></div>
        </Card>
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-60" aria-hidden />
          <div className="relative">
            <p className="text-[13px] font-[500] text-muted">Safe to spend</p>
            {fc ? (<>
              <p className="num mt-2 text-[34px] font-[480] leading-none tracking-[-0.02em]">{w(fc.forecast.safePerDay)}<span className="ml-1 text-[15px] font-[400] text-faint">/ day</span></p>
              <p className="mt-3 text-[12.5px] text-muted">Next 30 days, after bills, keeping a {w(settings.buffer)} buffer.</p>
            </>) : <p className="mt-2 text-[14px] text-faint">Needs a checking account with history.</p>}
          </div>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] font-[500] text-muted">{formatMonth(d.month, settings.locale)}</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div><p className="text-[12px] text-faint">In</p><p className="num text-[18px] font-[520] text-pos">{w(cur.income)}</p></div>
            <div><p className="text-[12px] text-faint">Out</p><p className="num text-[18px] font-[520]">{w(cur.spend)}</p></div>
            <div><p className="text-[12px] text-faint">Saved</p><p className={cx('num text-[18px] font-[520]', cur.net < 0 && 'text-neg')}>{w(cur.net)}</p></div>
          </div>
          <div className="mt-3"><Delta v={prev.spend > 0 ? (cur.spend - prev.spend) / prev.spend : 0} good="down" label={`spending vs same point in ${formatMonth(prevKey, settings.locale, 'short')}`} /></div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        {pf.trades.length ? (
          <Card className="overflow-hidden">
            <CardHead title="Investments" hint={<MarketStatus className="text-[12.5px]" />} right={<Link to="/app/portfolio" className="inline-flex items-center gap-1 text-[13px] text-primary">Portfolio<ArrowRight size={13} /></Link>} />
            <div className="grid gap-5 px-5 pb-5 pt-4 sm:grid-cols-[200px_1fr]">
              <div>
                <p className="num text-[30px] font-[480] leading-none tracking-[-0.02em]">{w(pf.totals.value)}</p>
                <p className={cx('num mt-2 text-[13px] font-[540]', pf.totals.dayChange >= 0 ? 'text-pos' : 'text-neg')}>{m(pf.totals.dayChange, { sign: true })} ({fmtPct(pf.totals.dayChangePct)})</p>
                <p className="mt-3 text-[12.5px] text-faint">Total return <span className={cx('num font-[540]', pf.totals.totalReturn >= 0 ? 'text-pos' : 'text-neg')}>{m(pf.totals.totalReturn, { sign: true, cents: false })}</span></p>
              </div>
              <ul className="divide-y divide-line">
                {pf.rows.slice(0, 6).map((r) => (
                  <li key={r.symbol}><Link to={symbolPath(r.symbol)} className="flex items-center gap-3 py-2 hover:text-primary">
                    <AssetMark symbol={r.symbol} kind={r.kind} size={28} /><b className="w-20 text-[14px] font-[560]">{displaySymbol(r.symbol)}</b>
                    <LivePrice symbol={r.symbol} quote={pf.quotes[r.symbol]} className="text-[13.5px] text-muted" />
                    <span className="ml-auto">{pf.quotes[r.symbol] ? <Change pct={pf.quotes[r.symbol]!.changePct} className="text-[12.5px]" /> : null}</span>
                    <span className="num w-24 text-right text-[14px] font-[520]">{w(r.value)}</span>
                  </Link></li>
                ))}
              </ul>
            </div>
          </Card>
        ) : (
          <Card className="relative overflow-hidden">
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-60" aria-hidden />
            <div className="relative flex h-full flex-col items-start justify-center gap-3 p-6">
              <span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><LineChart size={20} /></span>
              <h3 className="text-[17px] font-[540]">Add your investments</h3>
              <p className="max-w-md text-[14px] text-muted">Track stocks, ETFs and crypto at live prices, and see them in your net worth. Import a broker export or add a trade.</p>
              <Button onClick={() => nav('/app/portfolio')}>Set up portfolio<ArrowRight size={15} /></Button>
            </div>
          </Card>
        )}
        <Card className="overflow-hidden pb-2">
          <CardHead title="Markets" right={<Link to="/app/markets" className="inline-flex items-center gap-1 text-[13px] text-primary">All markets<ArrowRight size={13} /></Link>} />
          {live ? <div className="mt-2 divide-y divide-line">{marketSyms.map((s) => <QuoteRow key={s} symbol={s} quote={mq[s]} to={symbolPath(s)} />)}</div>
            : <p className="px-5 py-8 text-[14px] text-faint">Live market data is off. Turn it on in Settings.</p>}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHead title="Cash flow" hint="Income and spending, last 12 months" />
          <div className="px-3 pb-3 pt-2"><BarChart data={series.map((s) => ({ x: s.month, a: s.income, b: s.spend }))} fmt={k} label={(x) => formatMonth(x, settings.locale, 'short').slice(0, 3)} active={d.month} onPick={(x) => nav(`/app/transactions?month=${x}`)} /></div>
        </Card>
        <Card>
          <CardHead title="Where it went" hint={formatMonth(d.month, settings.locale)} right={<Link to="/app/insights" className="text-[13px] text-primary hover:underline">Details</Link>} />
          {slices.length ? (
            <div className="flex flex-col items-center gap-4 px-5 pb-5 pt-3 sm:flex-row lg:flex-col xl:flex-row">
              <Donut slices={slices} size={168} thickness={20} fmt={m} active={hoverCat} onHover={setHoverCat}
                center={<div><p className="num text-[20px] font-[520]">{w(cur.spend)}</p><p className="text-[11.5px] text-faint">spent</p></div>} />
              <ul className="w-full min-w-0 flex-1 space-y-1.5">
                {slices.map((s) => (
                  <li key={s.id} className={cx('flex items-center gap-2 text-[13.5px] transition', hoverCat && hoverCat !== s.id && 'opacity-40')} onMouseEnter={() => setHoverCat(s.id)} onMouseLeave={() => setHoverCat(null)}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate">{s.label}</span><span className="num ml-auto text-muted">{w(s.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="px-5 py-10 text-center text-[14px] text-faint">No spending recorded this month yet.</p>}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Worth your attention" hint="Finio reads your data and flags what matters" />
          <ul className="divide-y divide-line px-2 pb-2 pt-1">
            {insights.slice(0, 5).map((n) => (
              <li key={n.id}><Link to={n.to ?? '/app'} className="flex gap-3 rounded-md px-3 py-3 transition hover:bg-primary/5">
                <span className={cx('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', TONE[n.tone])}><Sparkles size={13} /></span>
                <span><span className="block text-[14.5px] font-[520]">{n.title}</span><span className="block text-[13px] text-muted">{n.body}</span></span>
              </Link></li>
            ))}
            {!insights.length && <li className="px-3 py-8 text-center text-[14px] text-faint">Nothing to flag. That is good news.</li>}
          </ul>
        </Card>
        <Card>
          <CardHead title="Coming up" hint="Bills and paychecks Finio expects" right={<Link to="/app/forecast" className="text-[13px] text-primary hover:underline">Forecast</Link>} />
          <ul className="divide-y divide-line px-2 pb-2 pt-1">
            {fc?.forecast.upcoming.slice(0, 6).map((u, i) => (
              <li key={`${u.date}-${u.merchant}-${i}`} className="flex items-center gap-3 px-3 py-2.5">
                <span className="w-16 text-[12.5px] text-faint">{relativeDays(u.date, d.anchor)}</span>
                <span className="flex-1 truncate text-[14.5px]">{u.merchant}</span>
                <span className={cx('num text-[14.5px] font-[520]', u.amount > 0 && 'text-pos')}>{m(u.amount, { sign: true, cents: false })}</span>
              </li>
            ))}
            {!fc?.forecast.upcoming.length && <li className="px-3 py-8 text-center text-[14px] text-faint">Import a few months of history so Finio can spot your bills.</li>}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Budgets" hint="This month" right={<Link to="/app/budgets" className="text-[13px] text-primary hover:underline">Manage</Link>} />
          <div className="space-y-4 px-5 pb-5 pt-4">
            {budgets.map((r) => {
              const c = d.cats.get(r.budget.categoryId)
              return (
                <div key={r.budget.id}>
                  <div className="mb-1.5 flex items-center justify-between text-[13.5px]"><span className="flex items-center gap-2"><Icon name={c?.icon ?? ''} size={14} className="text-faint" />{c?.name}</span><span className="num text-muted">{w(r.spent)} <span className="text-faint">of {w(r.limit)}</span></span></div>
                  <ProgressBar value={r.pct} color={r.state === 'over' ? 'var(--c-neg)' : r.state === 'watch' ? 'var(--c-warn)' : 'var(--color-primary)'} />
                </div>
              )
            })}
            {!budgets.length && <p className="py-4 text-center text-[14px] text-faint">No budgets yet. <Link to="/app/budgets" className="text-primary hover:underline">Set some</Link></p>}
          </div>
        </Card>
        <Card>
          <CardHead title="Goals" right={<Link to="/app/goals" className="text-[13px] text-primary hover:underline">All goals</Link>} />
          <div className="space-y-4 px-5 pb-5 pt-4">
            {goals.map((g) => {
              const p = goalProgress(g, d.anchor)
              return (
                <div key={g.id} className="flex items-center gap-3">
                  <CatDot icon={g.icon} color={g.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[13.5px]"><span className="truncate font-[500]">{g.name}</span><span className="num text-muted">{w(p.saved)} <span className="text-faint">/ {w(g.target)}</span></span></div>
                    <ProgressBar className="mt-1.5" value={p.pct} color={g.color} />
                  </div>
                </div>
              )
            })}
            {!goals.length && <p className="py-4 text-center text-[14px] text-faint">Save for something. <Link to="/app/goals" className="text-primary hover:underline">Add a goal</Link></p>}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHead title="Recent activity" right={<Link to="/app/transactions" className="text-[13px] text-primary hover:underline">See all</Link>} />
        <div className="divide-y divide-line pb-2 pt-2">
          {recent.map((t) => <TxRow key={t.id} tx={t} cat={d.cats.get(t.categoryId)} account={acctName.get(t.accountId)} />)}
        </div>
      </Card>
    </>
  )
}
