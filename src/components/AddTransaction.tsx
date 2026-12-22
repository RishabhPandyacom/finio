import { useEffect, useState } from 'react'
import { today } from '../lib/dates'
import { parseCentsInput } from '../lib/money'
import { useStore } from '../store/useStore'
import { useUI } from '../store/ui'
import { Button, Dialog, Field, Input, Segmented, Select, toast } from './ui'

export function AddTransactionDialog() {
  const open = useUI((s) => s.addTx)
  const close = () => useUI.getState().setAddTx(false)
  const accounts = useStore((s) => s.accounts)
  const categories = useStore((s) => s.categories)
  const add = useStore((s) => s.addTransaction)
  const [kind, setKind] = useState<'out' | 'in'>('out')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [date, setDate] = useState(today())
  const [acct, setAcct] = useState('')
  const [cat, setCat] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => { if (open) { setAmount(''); setDesc(''); setDate(today()); setCat(''); setErr(''); setAcct((a) => a || accounts[0]?.id || '') } }, [open, accounts])

  const save = async (): Promise<void> => {
    const c = parseCentsInput(amount)
    if (!accounts.length) return setErr('Add an account first (Import or Settings).')
    if (c === null || c === 0) return setErr('Enter an amount.')
    if (!desc.trim()) return setErr('Describe the transaction.')
    await add({ accountId: acct || accounts[0]!.id, date, amount: kind === 'out' ? -Math.abs(c) : Math.abs(c), description: desc.trim(), categoryId: cat || undefined })
    toast('Transaction added')
    close()
  }

  return (
    <Dialog open={open} onClose={close} title="Add transaction"
      footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Add</Button></>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Segmented value={kind} onChange={setKind} options={[{ value: 'out', label: 'Money out' }, { value: 'in', label: 'Money in' }]} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><Input inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Description"><Input placeholder="Coffee with Sam" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Account"><Select value={acct} onChange={(e) => setAcct(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Category" hint="Leave blank to auto-detect"><Select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Auto</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        </div>
        {err && <p className="text-[13px] text-neg" role="alert">{err}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  )
}
