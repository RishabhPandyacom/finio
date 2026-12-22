import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AreaChart } from '../components/charts/charts'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, CardHead, Dialog, EmptyState, Field, Input, Segmented, Select, cx, toast } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { addMonthKey, formatMonth, today } from '../lib/dates'
import { centsToInput, parseCentsInput } from '../lib/money'
import { accountBalance, isDebtAccount, itemValue, netWorthSeries, position } from '../lib/networth'
import { useStore } from '../store/useStore'
import { useInvestmentHistory, usePortfolio } from '../hooks/useMarket'

type Range = '6' | '12' | 'all'
interface Draft { id?: string; name: string; kind: 'asset' | 'liability'; value: string; date: string }

export default function NetWorth() {
  const d = useData()
  const { w, k, m } = useFmt()
  const saveItem = useStore((s) => s.saveItem)
  const deleteItem = useStore((s) => s.deleteItem)
  const [range, setRange] = useState<Range>('12')
  const [draft, setDraft] = useState<Draft | null>(null)

  const from = range === 'all' ? d.firstMonth : addMonthKey(d.month, -(Number(range) - 1))
  const pf = usePortfolio()
  const investAt = useInvestmentHistory()
  const series = useMemo(() => netWorthSeries(d.accounts, d.transactions, d.items, from < d.firstMonth ? d.firstMonth : from, d.month, investAt), [d.accounts, d.transactions, d.items, from, d.month, d.firstMonth, investAt])
  const pos = useMemo(() => position(d.accounts, d.transactions, d.items, undefined, pf.totals.value), [d.accounts, d.transactions, d.items, pf.totals.value])
  const change = series.length > 1 ? pos.net - series[0]!.net : 0

  const save = async (): Promise<void> => {
    if (!draft) return
    const v = parseCentsInput(draft.value)
    if (!draft.name.trim() || v === null || v < 0) return toast('Add a name and a value', { tone: 'error' })
    await saveItem({ id: draft.id, name: draft.name.trim(), kind: draft.kind, value: v, date: draft.date })
    setDraft(null)
    toast('Saved')
  }

  if (!d.accounts.length && !d.items.length && !pf.trades.length) {
    return (<><PageHead title="Net worth" /><Card><EmptyState title="Nothing to total yet" body="Import a statement or add an asset such as a car, a pension or a loan." action={<Button variant="primary" onClick={() => setDraft({ name: '', kind: 'asset', value: '', date: today() })}><Plus size={16} />Add an asset</Button>} /></Card></>)
  }

  return (
    <>
      <PageHead title="Net worth" sub="Everything you own, minus everything you owe, month by month."
        right={<Button variant="primary" onClick={() => setDraft({ name: '', kind: 'asset', value: '', date: today() })}><Plus size={16} />Add asset or debt</Button>} />

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Card className="p-5 md:col-span-1"><p className="text-[13px] text-muted">Net worth</p><p className="num mt-2 text-[34px] font-[480] leading-none tracking-[-0.02em]">{w(pos.net)}</p>
          <p className={cx('mt-3 text-[13px] font-[520]', change >= 0 ? 'text-pos' : 'text-neg')}>{m(change, { sign: true, cents: false })} <span className="font-[400] text-faint">over this period</span></p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Assets</p><p className="num mt-2 text-[28px] font-[480] tracking-[-0.02em] text-pos">{w(pos.assets)}</p><p className="mt-1 text-[13px] text-faint">Liquid: {w(pos.liquid)}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Liabilities</p><p className="num mt-2 text-[28px] font-[480] tracking-[-0.02em]">{w(pos.liabilities)}</p></Card>
      </div>

      <Card className="mb-4">
        <CardHead title="Over time" right={<Segmented<Range> value={range} onChange={setRange} options={[{ value: '6', label: '6M' }, { value: '12', label: '1Y' }, { value: 'all', label: 'All' }]} />} />
        <div className="px-3 pb-3 pt-3"><AreaChart data={series.map((s) => ({ x: s.month, y: s.net }))} fmt={k} label={(x) => formatMonth(x, 'en-US', 'short')} height={260} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Accounts" right={<Link to="/app/settings" className="text-[13px] text-primary hover:underline">Manage</Link>} />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {d.accounts.filter((a) => !a.archived).map((a) => { const b = accountBalance(a, d.transactions); return (
              <li key={a.id} className="flex items-center gap-3 px-3 py-3"><div className="flex-1"><p className="text-[14.5px] font-[500]">{a.name}</p><p className="text-[12.5px] capitalize text-faint">{a.type}</p></div><span className={cx('num text-[15px] font-[520]', b < 0 && 'text-neg')}>{m(b)}</span>{isDebtAccount(a) && b < 0 && <Badge tone="neutral">Owed</Badge>}</li>
            ) })}
            {pf.trades.length > 0 && (
              <li><Link to="/app/portfolio" className="flex items-center gap-3 rounded-md px-3 py-3 transition hover:bg-primary/5"><div className="flex-1"><p className="text-[14.5px] font-[500]">Investment portfolio</p><p className="text-[12.5px] text-faint">{pf.rows.length} holdings at live prices</p></div><span className="num text-[15px] font-[520]">{m(pf.totals.value)}</span></Link></li>
            )}
          </ul>
        </Card>
        <Card>
          <CardHead title="Other assets and debts" hint="Things your statements do not show" />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {d.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-3 py-3">
                <div className="flex-1"><p className="text-[14.5px] font-[500]">{i.name}</p><p className="text-[12.5px] text-faint">{i.kind === 'asset' ? 'Asset' : 'Debt'} · updated {i.values[i.values.length - 1]?.date}</p></div>
                <span className={cx('num text-[15px] font-[520]', i.kind === 'liability' && 'text-neg')}>{i.kind === 'liability' ? '−' : ''}{m(itemValue(i), { cents: false })}</span>
                <button aria-label={`Edit ${i.name}`} className="text-faint hover:text-text" onClick={() => setDraft({ id: i.id, name: i.name, kind: i.kind, value: centsToInput(itemValue(i)), date: today() })}><Pencil size={14} /></button>
              </li>
            ))}
            {!d.items.length && <li className="px-3 py-8 text-center text-[14px] text-faint">Add a car, a pension, a mortgage or a student loan.</li>}
          </ul>
        </Card>
      </div>

      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Update value' : 'Add asset or debt'} width={420}
        footer={<>{draft?.id && <Button variant="danger" className="mr-auto" onClick={() => { void deleteItem(draft.id!).then(() => { setDraft(null); toast('Removed') }) }}><Trash2 size={14} />Delete</Button>}<Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Save</Button></>}>
        {draft && (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
            <Field label="Name"><Input value={draft.name} placeholder="401(k), Car, Student loan" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Type"><Select value={draft.kind} disabled={!!draft.id} onChange={(e) => setDraft({ ...draft, kind: e.target.value as 'asset' | 'liability' })}><option value="asset">Asset (you own it)</option><option value="liability">Debt (you owe it)</option></Select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Value today"><Input inputMode="decimal" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} /></Field>
              <Field label="As of"><Input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
            </div>
            <p className="text-[12.5px] text-faint">Each update is kept, so your net worth history stays accurate.</p>
            <button type="submit" className="hidden" />
          </form>
        )}
      </Dialog>
    </>
  )
}
