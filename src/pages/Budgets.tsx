import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CatDot } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, CardHead, Dialog, EmptyState, Field, IconButton, Input, ProgressBar, Select, Toggle, cx, toast } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { inRange, spendByCategory } from '../lib/analytics'
import { budgetRows, suggestBudgets, type BudgetRow } from '../lib/budgets'
import { addMonthKey, formatMonth, monthEnd, monthStart } from '../lib/dates'
import { centsToInput, parseCentsInput } from '../lib/money'
import { useStore } from '../store/useStore'

const STATE = { ok: 'var(--color-primary)', watch: 'var(--c-warn)', over: 'var(--c-neg)' } as const

export default function Budgets() {
  const d = useData()
  const { w, m } = useFmt()
  const setBudget = useStore((s) => s.setBudget)
  const deleteBudget = useStore((s) => s.deleteBudget)
  const [month, setMonth] = useState(d.month)
  const [edit, setEdit] = useState<{ categoryId: string; amount: string; rollover: boolean; existing: boolean } | null>(null)
  const [suggest, setSuggest] = useState(false)

  const rows = useMemo(() => budgetRows(d.budgets, d.transactions, d.cats, month, d.anchor, d.firstMonth), [d.budgets, d.transactions, d.cats, month, d.anchor, d.firstMonth])
  const budgeted = new Set(d.budgets.map((b) => b.categoryId))
  const unbudgeted = useMemo(() => spendByCategory(inRange(d.transactions, monthStart(month), monthEnd(month)), d.cats).filter((s) => !budgeted.has(s.categoryId) && d.cats.get(s.categoryId)?.kind === 'expense'), [d.transactions, d.cats, month, d.budgets]) // eslint-disable-line react-hooks/exhaustive-deps
  const totalLimit = rows.reduce((a, r) => a + r.limit, 0)
  const totalSpent = rows.reduce((a, r) => a + r.spent, 0)
  const inProgress = month === d.month
  const dayPace = inProgress ? Number(d.anchor.slice(8, 10)) / Number(monthEnd(month).slice(8, 10)) : 1
  const suggestions = useMemo(() => suggestBudgets(d.transactions, d.cats, addMonthKey(d.month, -1)).filter((s) => !budgeted.has(s.categoryId)), [d.transactions, d.cats, d.month, d.budgets]) // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const openEdit = (categoryId: string): void => {
    const b = d.budgets.find((x) => x.categoryId === categoryId)
    setEdit({ categoryId, amount: b ? centsToInput(b.amount) : '', rollover: b?.rollover ?? false, existing: !!b })
  }
  const save = async (): Promise<void> => {
    if (!edit) return
    const c = parseCentsInput(edit.amount)
    if (!c || c <= 0) return toast('Enter a monthly amount', { tone: 'error' })
    await setBudget(edit.categoryId, c, edit.rollover)
    setEdit(null)
    toast('Budget saved')
  }

  return (
    <>
      <PageHead title="Budgets" sub="Monthly limits per category, with rollover and a pace marker so you see trouble early."
        right={<><Button onClick={() => { setPicked(new Set(suggestions.map((s) => s.categoryId))); setSuggest(true) }} disabled={!suggestions.length}><Sparkles size={15} />Suggest</Button><Button variant="primary" onClick={() => setEdit({ categoryId: d.categories.find((c) => c.kind === 'expense' && !budgeted.has(c.id))?.id ?? 'groceries', amount: '', rollover: false, existing: false })}><Plus size={16} />New budget</Button></>} />

      <div className="mb-5 flex items-center gap-1">
        <IconButton label="Previous month" onClick={() => setMonth((x) => addMonthKey(x, -1))} disabled={month <= d.firstMonth}><ChevronLeft size={18} /></IconButton>
        <span className="min-w-36 text-center text-[16px] font-[520]">{formatMonth(month)}</span>
        <IconButton label="Next month" onClick={() => setMonth((x) => addMonthKey(x, 1))} disabled={month >= d.month}><ChevronRight size={18} /></IconButton>
      </div>

      {rows.length === 0 ? (
        <Card><EmptyState title="No budgets yet" body="Set a limit for a category and Finio tracks it against your real spending. Or let it suggest limits from your last three months."
          action={<Button variant="primary" onClick={() => { setPicked(new Set(suggestions.map((s) => s.categoryId))); setSuggest(true) }} disabled={!suggestions.length}><Sparkles size={15} />Suggest budgets</Button>} /></Card>
      ) : (
        <>
          <Card className="mb-4 p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-[13px] text-muted">Spent of budgeted</p><p className="num text-[30px] font-[480] tracking-[-0.02em]">{w(totalSpent)} <span className="text-[16px] font-[400] text-faint">of {w(totalLimit)}</span></p></div>
              <p className={cx('text-[14px] font-[500]', totalLimit - totalSpent < 0 ? 'text-neg' : 'text-pos')}>{totalLimit - totalSpent >= 0 ? `${w(totalLimit - totalSpent)} left` : `${w(totalSpent - totalLimit)} over`}</p>
            </div>
            <ProgressBar className="mt-4 h-2.5" value={totalLimit ? totalSpent / totalLimit : 0} marker={inProgress ? dayPace : undefined} color={totalSpent > totalLimit ? 'var(--c-neg)' : 'var(--color-primary)'} />
            {inProgress && <p className="mt-2 text-[12px] text-faint">The dark tick marks where you would be if spending were perfectly even through the month.</p>}
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {rows.map((r) => <BudgetCard key={r.budget.id} r={r} onEdit={() => openEdit(r.budget.categoryId)} inProgress={inProgress} dayPace={dayPace} />)}
          </div>
        </>
      )}

      {unbudgeted.length > 0 && (
        <Card className="mt-5">
          <CardHead title="Not budgeted yet" hint={`Spending in ${formatMonth(month)} with no limit`} />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {unbudgeted.slice(0, 6).map((s) => {
              const c = d.cats.get(s.categoryId)
              return (
                <li key={s.categoryId} className="flex items-center gap-3 px-3 py-2.5">
                  <CatDot icon={c?.icon ?? ''} color={c?.color ?? '#999'} /><span className="flex-1 text-[14.5px]">{c?.name}</span><span className="num text-[14.5px] text-muted">{m(s.amount, { cents: false })}</span>
                  <Button size="sm" onClick={() => setEdit({ categoryId: s.categoryId, amount: centsToInput(Math.ceil(s.amount / 1000) * 1000), rollover: false, existing: false })}>Set limit</Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.existing ? 'Edit budget' : 'New budget'} width={420}
        footer={<>{edit?.existing && <Button variant="danger" className="mr-auto" onClick={() => { const b = d.budgets.find((x) => x.categoryId === edit.categoryId); if (b) void deleteBudget(b.id).then(() => { setEdit(null); toast('Budget removed') }) }}>Remove</Button>}<Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Save</Button></>}>
        {edit && (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
            <Field label="Category"><Select value={edit.categoryId} disabled={edit.existing} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>{d.categories.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Monthly limit"><Input inputMode="decimal" placeholder="400" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></Field>
            <div className="flex items-center justify-between gap-4 rounded-md bg-subtle px-4 py-3">
              <div><p className="text-[14px] font-[500]">Roll over unspent money</p><p className="text-[12.5px] text-muted">Leftover from earlier months adds to this month’s limit.</p></div>
              <Toggle checked={edit.rollover} onChange={(v) => setEdit({ ...edit, rollover: v })} label="Rollover" />
            </div>
            <button type="submit" className="hidden" />
          </form>
        )}
      </Dialog>

      <Dialog open={suggest} onClose={() => setSuggest(false)} title="Suggested budgets" width={460}
        footer={<><Button variant="ghost" onClick={() => setSuggest(false)}>Cancel</Button><Button variant="primary" disabled={!picked.size} onClick={() => { void Promise.all(suggestions.filter((s) => picked.has(s.categoryId)).map((s) => setBudget(s.categoryId, s.amount))).then(() => { setSuggest(false); toast(`Added ${picked.size} budgets`) }) }}>Add {picked.size}</Button></>}>
        <p className="mb-3 text-[13.5px] text-muted">Based on your average over the last three full months, rounded up to the next $10.</p>
        <ul className="divide-y divide-line">
          {suggestions.map((s) => {
            const c = d.cats.get(s.categoryId)
            return (
              <li key={s.categoryId}><label className="flex cursor-pointer items-center gap-3 py-2.5">
                <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={picked.has(s.categoryId)} onChange={() => setPicked((p) => { const n = new Set(p); if (n.has(s.categoryId)) n.delete(s.categoryId); else n.add(s.categoryId); return n })} />
                <CatDot icon={c?.icon ?? ''} color={c?.color ?? '#999'} size={28} /><span className="flex-1 text-[14.5px]">{c?.name}</span><span className="num text-[14.5px] font-[520]">{m(s.amount, { cents: false })}</span>
              </label></li>
            )
          })}
        </ul>
      </Dialog>
    </>
  )
}

function BudgetCard({ r, onEdit, inProgress, dayPace }: { r: BudgetRow; onEdit: () => void; inProgress: boolean; dayPace: number }) {
  const d = useData()
  const { w } = useFmt()
  const c = d.cats.get(r.budget.categoryId)
  return (
    <button onClick={onEdit} className="rounded-lg border border-line bg-card p-5 text-left shadow-card transition hover:border-primary/40">
      <div className="flex items-center gap-3">
        <CatDot icon={c?.icon ?? ''} color={c?.color ?? '#999'} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-[520]">{c?.name}</p>
          <p className="text-[12.5px] text-faint">{r.state === 'over' ? `${w(r.spent - r.limit)} over` : `${w(r.remaining)} left`}{r.budget.rollover && r.rolloverIn > 0 ? ` · ${w(r.rolloverIn)} rolled in` : ''}</p>
        </div>
        {r.state === 'over' ? <Badge tone="neg">Over</Badge> : r.state === 'watch' ? <Badge tone="warn">Watch</Badge> : <Badge tone="pos">On track</Badge>}
      </div>
      <div className="mt-4 flex items-baseline justify-between"><span className="num text-[20px] font-[500]">{w(r.spent)}</span><span className="num text-[13px] text-faint">of {w(r.limit)}</span></div>
      <ProgressBar className="mt-2" value={r.pct} color={STATE[r.state]} marker={inProgress ? dayPace : undefined} />
      {inProgress && r.projected !== null && <p className="mt-2 text-[12px] text-faint">Heading for {w(r.projected)} by month end{r.projected > r.limit ? ` (${w(r.projected - r.limit)} over)` : ''}</p>}
    </button>
  )
}
