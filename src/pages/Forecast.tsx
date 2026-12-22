import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AreaChart } from '../components/charts/charts'
import { PageHead } from '../components/PageHead'
import { Card, CardHead, EmptyState, Segmented, Toggle, cx } from '../components/ui'
import { useData, useFmt, useForecast } from '../hooks/useData'
import { formatDate, relativeDays } from '../lib/dates'
import { useStore } from '../store/useStore'

type H = '30' | '60' | '90'

export default function Forecast() {
  const d = useData()
  const { w, k, m } = useFmt()
  const buffer = useStore((st) => st.settings.buffer)
  const [h, setH] = useState<H>('60')
  const [scale, setScale] = useState(1)
  const [off, setOff] = useState<Set<string>>(new Set())
  const base = useForecast({ horizon: Number(h) })
  const r = useForecast({ horizon: Number(h), everydayScale: scale, exclude: off })
  const bills = useMemo(() => d.recurring.filter((x) => x.status === 'active' && x.direction === 'out'), [d.recurring])

  if (!r || !base) return (<><PageHead title="Forecast" /><Card><EmptyState title="Not enough to forecast" body="Forecasting needs a checking account and a few months of history so Finio can learn your bills and habits." action={<Link to="/app/import" className="text-primary hover:underline">Import a statement</Link>} /></Card></>)

  const f = r.forecast
  const delta = f.endBalance - base.forecast.endBalance
  const changed = scale !== 1 || off.size > 0
  const pts = f.days.map((x) => ({ x: x.date, y: x.balance, low: x.low, high: x.high }))
  const dim = (x: string): string => formatDate(x, 'en-US', 'short')

  return (
    <>
      <PageHead title="Forecast" sub="Where your spendable cash is heading, from your real bills, paychecks and habits."
        right={<Segmented<H> value={h} onChange={setH} options={[{ value: '30', label: '30 days' }, { value: '60', label: '60 days' }, { value: '90', label: '90 days' }]} />} />

      {f.shortfallDate ? (
        <Card className="mb-4 border-neg/40 bg-neg/6 p-4"><div className="flex items-start gap-3"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-neg" /><div><p className="text-[14.5px] font-[540]">You are projected to run out of cash around {formatDate(f.shortfallDate, 'en-US', 'long')}</p><p className="mt-0.5 text-[13.5px] text-muted">Try the levers below: trim everyday spending or pause a bill, and watch the line recover.</p></div></div></Card>
      ) : (
        <Card className="mb-4 border-pos/30 bg-pos/6 p-4"><div className="flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-pos" /><p className="text-[14.5px] font-[500]">No shortfall in the next {h} days. Your lowest point is {w(f.lowest.balance)} on {formatDate(f.lowest.date, 'en-US', 'long')}.</p></div></Card>
      )}

      <div className="mb-4 grid gap-4 md:grid-cols-4">
        <Card className="p-5"><p className="text-[13px] text-muted">Today</p><p className="num mt-2 text-[26px] font-[480] tracking-[-0.02em]">{w(r.balance)}</p><p className="mt-1 text-[12.5px] text-faint">Checking + cash, less card balances</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Safe to spend</p><p className="num mt-2 text-[26px] font-[480] tracking-[-0.02em]">{w(f.safePerDay)}<span className="text-[14px] font-[400] text-faint"> /day</span></p><p className="mt-1 text-[12.5px] text-faint">Over 30 days, keeping {w(buffer)}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Lowest point</p><p className={cx('num mt-2 text-[26px] font-[480] tracking-[-0.02em]', f.lowest.balance < 0 && 'text-neg')}>{w(f.lowest.balance)}</p><p className="mt-1 text-[12.5px] text-faint">{dim(f.lowest.date)}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">In {h} days</p><p className="num mt-2 text-[26px] font-[480] tracking-[-0.02em]">{w(f.endBalance)}</p>{changed && <p className={cx('mt-1 text-[12.5px] font-[520]', delta >= 0 ? 'text-pos' : 'text-neg')}>{m(delta, { sign: true, cents: false })} vs baseline</p>}</Card>
      </div>

      <Card className="mb-4">
        <CardHead title="Projected balance" hint="The shaded band is one standard deviation of everyday spending" />
        <div className="px-3 pb-3 pt-3"><AreaChart data={pts} fmt={k} label={dim} height={300} markers={f.shortfallDate ? [{ x: f.shortfallDate, text: 'Runs out' }] : []} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="What if…" hint="Drag and toggle. Nothing is saved." />
          <div className="space-y-5 px-5 pb-5 pt-4">
            <div>
              <div className="flex justify-between text-[14px]"><span className="font-[500]">Everyday spending</span><span className="num text-muted">{scale === 1 ? 'As usual' : `${Math.abs(Math.round((scale - 1) * 100))}% ${scale < 1 ? 'less' : 'more'}`} · {w(f.dailyEveryday)}/day</span></div>
              <input type="range" min={0.5} max={1.5} step={0.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-primary)]" aria-label="Everyday spending" />
            </div>
            <div>
              <p className="mb-2 text-[14px] font-[500]">Pause a bill</p>
              <ul className="divide-y divide-line">
                {bills.slice(0, 8).map((b) => (
                  <li key={b.id} className="flex items-center gap-3 py-2"><span className="flex-1 text-[14px]">{b.merchant}</span><span className="num text-[13px] text-faint">{m(Math.abs(b.amount), { cents: false })}/{b.cadence === 'yearly' ? 'yr' : 'mo'}</span><Toggle checked={!off.has(b.id)} onChange={(on) => setOff((s) => { const n = new Set(s); if (on) n.delete(b.id); else n.add(b.id); return n })} label={`Include ${b.merchant}`} /></li>
                ))}
              </ul>
            </div>
            {changed && <button className="text-[13px] text-primary hover:underline" onClick={() => { setScale(1); setOff(new Set()) }}>Reset</button>}
          </div>
        </Card>
        <Card>
          <CardHead title="Next on the calendar" />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {f.upcoming.map((u, i) => (
              <li key={`${u.date}${u.merchant}${i}`} className="flex items-center gap-3 px-3 py-2.5"><span className="w-20 text-[12.5px] text-faint">{dim(u.date)}</span><span className="flex-1 truncate text-[14.5px]">{u.merchant}</span><span className="text-[12px] text-faint">{relativeDays(u.date, d.anchor)}</span><span className={cx('num w-20 text-right text-[14.5px] font-[520]', u.amount > 0 && 'text-pos')}>{m(u.amount, { sign: true, cents: false })}</span></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
