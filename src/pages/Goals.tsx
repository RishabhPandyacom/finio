import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Ring } from '../components/charts/charts'
import { GOAL_ICONS, Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, cx, toast } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { PALETTE } from '../lib/categories'
import { formatDate, today } from '../lib/dates'
import { goalProgress } from '../lib/goals'
import { centsToInput, parseCentsInput } from '../lib/money'
import type { Goal } from '../lib/types'
import { useStore } from '../store/useStore'

interface Draft { id?: string; name: string; target: string; deadline: string; color: string; icon: string }
const blank = (): Draft => ({ name: '', target: '', deadline: '', color: PALETTE[5], icon: 'PiggyBank' })

export default function Goals() {
  const d = useData()
  const { w, m } = useFmt()
  const saveGoal = useStore((s) => s.saveGoal)
  const deleteGoal = useStore((s) => s.deleteGoal)
  const contribute = useStore((s) => s.contribute)
  const removeContribution = useStore((s) => s.removeContribution)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [adding, setAdding] = useState<{ goal: Goal; amount: string; date: string; note: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = d.goals.find((g) => g.id === openId)

  const save = async (): Promise<void> => {
    if (!draft) return
    const t = parseCentsInput(draft.target)
    if (!draft.name.trim()) return toast('Name your goal', { tone: 'error' })
    if (!t || t <= 0) return toast('Enter a target amount', { tone: 'error' })
    await saveGoal({ id: draft.id, name: draft.name.trim(), target: t, deadline: draft.deadline || undefined, color: draft.color, icon: draft.icon })
    setDraft(null)
    toast('Goal saved')
  }
  const add = async (): Promise<void> => {
    if (!adding) return
    const c = parseCentsInput(adding.amount)
    if (!c || c === 0) return toast('Enter an amount', { tone: 'error' })
    await contribute(adding.goal.id, c, adding.date, adding.note.trim() || undefined)
    setAdding(null)
    toast(c > 0 ? 'Added to goal' : 'Withdrawn from goal')
  }

  return (
    <>
      <PageHead title="Goals" sub="Save toward something specific. Finio tracks your pace and tells you when you will get there."
        right={<Button variant="primary" onClick={() => setDraft(blank())}><Plus size={16} />New goal</Button>} />

      {d.goals.length === 0 ? (
        <Card><EmptyState title="No goals yet" body="An emergency fund, a trip, a deposit. Set a target and a date and watch it fill." action={<Button variant="primary" onClick={() => setDraft(blank())}><Plus size={16} />Create your first goal</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {d.goals.map((g) => {
            const p = goalProgress(g, d.anchor)
            return (
              <Card key={g.id} className="p-5">
                <div className="flex items-start gap-4">
                  <Ring value={p.pct} size={72} thickness={8} color={g.color}>{p.state === 'done' ? <Check size={22} style={{ color: g.color }} /> : <span className="num text-[15px] font-[560]">{Math.round(p.pct * 100)}%</span>}</Ring>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><Icon name={g.icon} size={16} className="shrink-0" /><h3 className="truncate text-[17px] font-[540]">{g.name}</h3></div>
                    <p className="num mt-1 text-[22px] font-[480] tracking-[-0.01em]">{w(p.saved)} <span className="text-[14px] font-[400] text-faint">of {w(g.target)}</span></p>
                  </div>
                  {p.state === 'done' ? <Badge tone="pos">Reached</Badge> : p.state === 'behind' ? <Badge tone="warn">Behind</Badge> : p.state === 'on-track' ? <Badge tone="pos">On track</Badge> : null}
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-[13px]">
                  <div><dt className="text-faint">Pace</dt><dd className="num mt-0.5 font-[520]">{w(p.pace)}/mo</dd></div>
                  <div><dt className="text-faint">{g.deadline ? 'Needed' : 'Left'}</dt><dd className="num mt-0.5 font-[520]">{g.deadline && p.neededPerMonth !== null ? `${w(p.neededPerMonth)}/mo` : w(p.remaining)}</dd></div>
                  <div><dt className="text-faint">{p.state === 'done' ? 'Done' : 'Projected'}</dt><dd className="mt-0.5 font-[520]">{p.state === 'done' ? '🎉' : p.eta ? formatDate(p.eta, 'en-US', 'monthYear') : 'Needs savings'}</dd></div>
                </dl>
                {g.deadline && <p className="mt-3 text-[12.5px] text-faint">Deadline {formatDate(g.deadline, 'en-US', 'long')}</p>}
                <div className="mt-4 flex gap-2">
                  <Button variant="primary" size="sm" onClick={() => setAdding({ goal: g, amount: '', date: today(), note: '' })}><Plus size={14} />Add money</Button>
                  <Button size="sm" onClick={() => setOpenId(g.id)}>History</Button>
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setDraft({ id: g.id, name: g.name, target: centsToInput(g.target), deadline: g.deadline ?? '', color: g.color, icon: g.icon })}>Edit</Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit goal' : 'New goal'}
        footer={<>{draft?.id && <Button variant="danger" className="mr-auto" onClick={() => { void deleteGoal(draft.id!).then(() => { setDraft(null); toast('Goal deleted') }) }}><Trash2 size={14} />Delete</Button>}<Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Save</Button></>}>
        {draft && (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
            <Field label="Name"><Input value={draft.name} placeholder="Emergency fund" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Target"><Input inputMode="decimal" placeholder="5000" value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} /></Field>
              <Field label="Deadline" hint="Optional"><Input type="date" value={draft.deadline} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} /></Field>
            </div>
            <Field label="Icon">
              <div className="flex flex-wrap gap-2">{GOAL_ICONS.map((i) => <button type="button" key={i} aria-label={i} aria-pressed={draft.icon === i} onClick={() => setDraft({ ...draft, icon: i })} className={cx('grid size-10 place-items-center rounded-md border transition', draft.icon === i ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted hover:border-line-strong')}><Icon name={i} size={18} /></button>)}</div>
            </Field>
            <Field label="Colour">
              <div className="flex flex-wrap gap-2">{PALETTE.map((c) => <button type="button" key={c} aria-label={c} aria-pressed={draft.color === c} onClick={() => setDraft({ ...draft, color: c })} className={cx('size-7 rounded-full ring-offset-2 ring-offset-card transition', draft.color === c && 'ring-2 ring-text')} style={{ background: c }} />)}</div>
            </Field>
            <button type="submit" className="hidden" />
          </form>
        )}
      </Dialog>

      <Dialog open={!!adding} onClose={() => setAdding(null)} title={adding ? `Add to ${adding.goal.name}` : ''} width={400}
        footer={<><Button variant="ghost" onClick={() => setAdding(null)}>Cancel</Button><Button variant="primary" onClick={() => void add()}>Add</Button></>}>
        {adding && (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void add() }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" hint="Use a minus to withdraw"><Input inputMode="decimal" placeholder="250" value={adding.amount} onChange={(e) => setAdding({ ...adding, amount: e.target.value })} /></Field>
              <Field label="Date"><Input type="date" value={adding.date} onChange={(e) => setAdding({ ...adding, date: e.target.value })} /></Field>
            </div>
            <Field label="Note"><Input placeholder="Optional" value={adding.note} onChange={(e) => setAdding({ ...adding, note: e.target.value })} /></Field>
            <button type="submit" className="hidden" />
          </form>
        )}
      </Dialog>

      <Dialog open={!!open} onClose={() => setOpenId(null)} title={open ? `${open.name} history` : ''} width={440}>
        {open && (open.contributions.length === 0 ? <p className="py-6 text-center text-[14px] text-faint">Nothing added yet.</p> : (
          <ul className="divide-y divide-line">
            {[...open.contributions].sort((a, b) => b.date.localeCompare(a.date)).map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <div className="flex-1"><p className="text-[14.5px]">{c.note ?? (c.amount > 0 ? 'Contribution' : 'Withdrawal')}</p><p className="text-[12.5px] text-faint">{formatDate(c.date)}</p></div>
                <span className={cx('num text-[14.5px] font-[520]', c.amount > 0 ? 'text-pos' : 'text-neg')}>{m(c.amount, { sign: true })}</span>
                <button aria-label="Remove" className="text-faint hover:text-neg" onClick={() => void removeContribution(open.id, c.id)}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        ))}
      </Dialog>
    </>
  )
}
