import { Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CatDot } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Card, CardHead, EmptyState, Select, cx } from '../components/ui'
import { useData, useFmt, useForecast } from '../hooks/useData'
import { dailySpend, inRange, movers, spendByCategory, topMerchants, totals, weekdayAverages } from '../lib/analytics'
import { addDays, addMonthKey, daysInMonth, diffDays, formatMonth, monthEnd, monthStart, weekday } from '../lib/dates'
import { buildInsights } from '../lib/insights'
import { percent } from '../lib/money'
import { useStore } from '../store/useStore'

type Period = 'month' | 'last' | '3' | '12'
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const TONE = { pos: 'text-pos bg-pos/12', warn: 'text-warn bg-warn/14', neg: 'text-neg bg-neg/12', info: 'text-primary bg-primary/12' } as const

export default function Insights() {
  const d = useData()
  const { w, m } = useFmt()
  const settings = useStore((s) => s.settings)
  const fc = useForecast({ horizon: 45 })
  const [period, setPeriod] = useState<Period>('month')

  const { from, to, label } = useMemo(() => {
    if (period === 'month') return { from: monthStart(d.month), to: d.anchor, label: formatMonth(d.month) }
    if (period === 'last') { const k = addMonthKey(d.month, -1); return { from: monthStart(k), to: monthEnd(k), label: formatMonth(k) } }
    const n = period === '3' ? 3 : 12
    return { from: monthStart(addMonthKey(d.month, -(n - 1))), to: d.anchor, label: `Last ${n} months` }
  }, [period, d.month, d.anchor])
  const span = diffDays(to, from) + 1
  const cur = useMemo(() => inRange(d.transactions, from, to), [d.transactions, from, to])
  const prev = useMemo(() => inRange(d.transactions, addDays(from, -span), addDays(from, -1)), [d.transactions, from, span])
  const t = useMemo(() => totals(cur, d.cats), [cur, d.cats])
  const cats = useMemo(() => spendByCategory(cur, d.cats), [cur, d.cats])
  const mv = useMemo(() => movers(cur, prev, d.cats).filter((x) => x.previous > 0).slice(0, 5), [cur, prev, d.cats])
  const merchants = useMemo(() => topMerchants(cur, d.cats, 8), [cur, d.cats])
  const wk = useMemo(() => weekdayAverages(d.transactions, d.cats, from, to), [d.transactions, d.cats, from, to])
  const heat = useMemo(() => dailySpend(d.transactions, d.cats, d.month), [d.transactions, d.cats, d.month])
  const insights = useMemo(() => buildInsights({ txs: d.transactions, cats: d.cats, recurring: d.recurring, budgets: d.budgets, goals: d.goals, forecast: fc?.forecast ?? null, anchor: d.anchor, month: d.month, firstMonth: d.firstMonth, fmt: { currency: settings.currency, locale: settings.locale } }), [d, fc, settings.currency, settings.locale])

  if (!d.transactions.length) return (<><PageHead title="Insights" /><Card><EmptyState title="Nothing to analyse yet" body="Import a statement and Finio will start finding patterns." action={<Link to="/app/import" className="text-primary hover:underline">Import</Link>} /></Card></>)

  const maxWk = Math.max(1, ...wk)
  const maxHeat = Math.max(1, ...heat)
  const first = weekday(monthStart(d.month))
  const dim = daysInMonth(Number(d.month.slice(0, 4)), Number(d.month.slice(5, 7)))
  const today = Number(d.anchor.slice(8, 10))

  return (
    <>
      <PageHead title="Insights" sub={`${label} · ${span} days`} right={<Select aria-label="Period" className="w-44" value={period} onChange={(e) => setPeriod(e.target.value as Period)}><option value="month">This month</option><option value="last">Last month</option><option value="3">Last 3 months</option><option value="12">Last 12 months</option></Select>} />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[['Income', w(t.income), 'text-pos'], ['Spending', w(t.spend), ''], ['Saved', `${w(t.net)}`, t.net < 0 ? 'text-neg' : ''], ['Savings rate', t.income > 0 ? percent(t.savingsRate) : '–', '']].map(([k, v, c]) => (
          <Card key={k} className="p-5"><p className="text-[13px] text-muted">{k}</p><p className={cx('num mt-2 text-[28px] font-[480] tracking-[-0.02em]', c)}>{v}</p></Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHead title="Spending by category" hint="Share of total, and the change from the previous period" />
          <ul className="space-y-3 px-5 pb-5 pt-4">
            {cats.slice(0, 10).map((s) => {
              const c = d.cats.get(s.categoryId)
              const mover = mv.find((x) => x.categoryId === s.categoryId)
              return (
                <li key={s.categoryId}>
                  <div className="mb-1 flex items-center gap-2 text-[14px]"><CatDot icon={c?.icon ?? ''} color={c?.color ?? '#999'} size={22} /><span className="flex-1">{c?.name}</span>
                    {mover && Math.abs(mover.pct) >= 0.1 && <span className={cx('text-[12px]', mover.delta > 0 ? 'text-neg' : 'text-pos')}>{mover.delta > 0 ? '▲' : '▼'} {percent(Math.abs(mover.pct))}</span>}
                    <span className="num w-20 text-right text-muted">{w(s.amount)}</span><span className="num w-10 text-right text-faint">{percent(s.share)}</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${s.share * 100}%`, background: c?.color }} /></div>
                </li>
              )
            })}
          </ul>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHead title="By day of week" hint="Average spend per day" />
            <div className="flex h-36 items-end gap-3 px-5 pb-4 pt-6">
              {wk.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="num text-[11px] text-faint">{v > 0 ? w(v) : ''}</span>
                  <div className="w-full rounded-t-md bg-primary/80 transition-all" style={{ height: `${Math.max(3, (v / maxWk) * 80)}px`, opacity: v === maxWk ? 1 : 0.55 }} />
                  <span className="text-[11.5px] text-faint">{DAYS[i]}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHead title={`${formatMonth(d.month)} by day`} hint="Darker means more spent" />
            <div className="px-5 pb-5 pt-4">
              <div className="grid grid-cols-7 gap-1.5 text-center text-[10.5px] text-faint">{DAYS.map((x) => <span key={x}>{x[0]}</span>)}</div>
              <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
                {heat.map((v, i) => (
                  <div key={i} title={`${i + 1}: ${m(v, { cents: false })}`} className={cx('grid aspect-square place-items-center rounded-md text-[10.5px]', i + 1 > today && d.month === d.anchor.slice(0, 7) ? 'text-faint/50' : v / maxHeat > 0.55 ? 'text-white' : 'text-muted')}
                    style={{ background: i + 1 > today && d.month === d.anchor.slice(0, 7) ? 'transparent' : v === 0 ? 'var(--c-subtle)' : `color-mix(in oklab, var(--color-primary) ${Math.round(18 + (v / maxHeat) * 82)}%, var(--c-subtle))` }}>{i + 1 <= dim ? i + 1 : ''}</div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Top merchants" />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {merchants.map((x, i) => { const c = d.cats.get(x.categoryId); return (
              <li key={x.merchant}><Link to={`/app/transactions?q=${encodeURIComponent(x.merchant)}`} className="flex items-center gap-3 rounded-md px-3 py-2.5 transition hover:bg-primary/5"><span className="w-4 text-[12px] text-faint">{i + 1}</span><CatDot icon={c?.icon ?? ''} color={c?.color ?? '#999'} size={30} /><span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-[480]">{x.merchant}</span><span className="block text-[12px] text-faint">{x.count} {x.count === 1 ? 'purchase' : 'purchases'}</span></span><span className="num text-[14.5px] font-[520]">{m(x.amount, { cents: false })}</span></Link></li>
            ) })}
          </ul>
        </Card>
        <Card>
          <CardHead title="What Finio noticed" />
          <ul className="divide-y divide-line px-2 pb-2 pt-1">
            {insights.map((n) => (
              <li key={n.id}><Link to={n.to ?? '/app'} className="flex gap-3 rounded-md px-3 py-3 transition hover:bg-primary/5"><span className={cx('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', TONE[n.tone])}><Sparkles size={13} /></span><span><span className="block text-[14.5px] font-[520]">{n.title}</span><span className="block text-[13px] text-muted">{n.body}</span></span></Link></li>
            ))}
            {!insights.length && <li className="px-3 py-8 text-center text-[14px] text-faint">Nothing unusual. Quiet is good.</li>}
          </ul>
        </Card>
      </div>
    </>
  )
}
