import { AlertTriangle, ArrowDownRight, ArrowUpRight, Repeat } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CatDot } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Badge, Card, CardHead, EmptyState, Segmented, cx } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { formatDate, relativeDays } from '../lib/dates'
import { CADENCE_LABEL, type Recurring as Rec } from '../lib/recurring'
import { percent } from '../lib/money'

type Tab = 'out' | 'in' | 'lapsed'

export default function Recurring() {
  const d = useData()
  const { w, m } = useFmt()
  const [tab, setTab] = useState<Tab>('out')
  const active = d.recurring.filter((r) => r.status === 'active')
  const out = active.filter((r) => r.direction === 'out')
  const inc = active.filter((r) => r.direction === 'in')
  const lapsed = d.recurring.filter((r) => r.status === 'lapsed' && r.direction === 'out')
  const monthlyOut = out.reduce((a, r) => a + r.monthly, 0)
  const monthlyIn = inc.reduce((a, r) => a + r.monthly, 0)
  const subs = out.filter((r) => r.categoryId === 'subscriptions')
  const list = tab === 'out' ? out : tab === 'in' ? inc : lapsed
  const hikes = out.filter((r) => r.priceChange && r.priceChange.pct > 0)
  const byDate = useMemo(() => [...list].sort((a, b) => a.nextDate.localeCompare(b.nextDate)), [list])

  return (
    <>
      <PageHead title="Recurring" sub="Subscriptions, bills, rent and paychecks that Finio spotted by their rhythm. No setup." />
      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Card className="p-5"><p className="text-[13px] text-muted">Fixed costs per month</p><p className="num mt-2 text-[30px] font-[480] tracking-[-0.02em]">{w(monthlyOut)}</p><p className="mt-1 text-[13px] text-faint">{w(monthlyOut * 12)} a year across {out.length} items</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Subscriptions</p><p className="num mt-2 text-[30px] font-[480] tracking-[-0.02em]">{w(subs.reduce((a, r) => a + r.monthly, 0))}<span className="text-[15px] font-[400] text-faint"> /mo</span></p><p className="mt-1 text-[13px] text-faint">{subs.length} active</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Regular income per month</p><p className="num mt-2 text-[30px] font-[480] tracking-[-0.02em] text-pos">{w(monthlyIn)}</p><p className="mt-1 text-[13px] text-faint">{monthlyIn > 0 ? `Covers fixed costs ${(monthlyIn / Math.max(1, monthlyOut)).toFixed(1)}×` : 'No steady income found'}</p></Card>
      </div>

      {hikes.length > 0 && (
        <Card className="mb-4 border-warn/40 bg-warn/6 p-4">
          <div className="flex items-start gap-3"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn" />
            <div><p className="text-[14.5px] font-[540]">{hikes.length === 1 ? 'A price went up' : `${hikes.length} prices went up`}</p>
              <p className="mt-0.5 text-[13.5px] text-muted">{hikes.map((h) => `${h.merchant} ${m(h.priceChange!.from)} → ${m(h.priceChange!.to)} (+${percent(h.priceChange!.pct)})`).join(' · ')}</p></div></div>
        </Card>
      )}

      <Card>
        <CardHead title="Detected" right={<Segmented<Tab> value={tab} onChange={setTab} options={[{ value: 'out', label: `Bills ${out.length}` }, { value: 'in', label: `Income ${inc.length}` }, { value: 'lapsed', label: `Stopped ${lapsed.length}` }]} />} />
        {byDate.length === 0 ? <EmptyState icon={<Repeat size={20} />} title="Nothing here" body="Finio needs at least two or three occurrences to recognise a pattern. Import more history to see them." /> : (
          <ul className="divide-y divide-line px-2 pb-2 pt-3">
            {byDate.map((r) => <Row key={r.id} r={r} cat={d.cats.get(r.categoryId)} anchor={d.anchor} />)}
          </ul>
        )}
      </Card>
      <p className="mt-4 text-[12.5px] text-faint">Wrong guess? Recategorise a transaction in <Link to="/app/transactions" className="text-primary hover:underline">Transactions</Link> and Finio relearns.</p>
    </>
  )
}

function Row({ r, cat, anchor }: { r: Rec; cat?: { icon: string; color: string; name: string }; anchor: string }) {
  const { m, w } = useFmt()
  return (
    <li className="flex items-center gap-3 px-3 py-3">
      <CatDot icon={cat?.icon ?? 'Repeat'} color={cat?.color ?? '#6c7a89'} size={38} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-[15px] font-[520]">{r.merchant}{r.variable && <Badge>Varies</Badge>}{r.priceChange && r.priceChange.pct > 0 && <Badge tone="warn"><ArrowUpRight size={11} />{percent(r.priceChange.pct)}</Badge>}{r.priceChange && r.priceChange.pct < 0 && <Badge tone="pos"><ArrowDownRight size={11} />{percent(-r.priceChange.pct)}</Badge>}</p>
        <p className="truncate text-[12.5px] text-faint">{CADENCE_LABEL[r.cadence]} · {r.status === 'lapsed' ? `last charged ${formatDate(r.lastDate)}` : `next ${formatDate(r.nextDate)} (${relativeDays(r.nextDate, anchor)})`} · seen {r.occurrences}×</p>
      </div>
      <div className="text-right">
        <p className={cx('num text-[15px] font-[540]', r.direction === 'in' && 'text-pos')}>{m(r.amount, { sign: r.direction === 'in' })}{r.variable ? '~' : ''}</p>
        <p className="num text-[12px] text-faint">{w(r.annual)}/yr</p>
      </div>
    </li>
  )
}
