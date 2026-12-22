import { Download, Plus, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CatDot } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, Segmented, Select, Textarea, cx, toast } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { formatDate, formatMonth, monthKey } from '../lib/dates'
import { suggestRuleValue } from '../lib/merchants'
import type { Transaction } from '../lib/types'
import { useStore } from '../store/useStore'
import { useUI } from '../store/ui'

const PAGE = 120

function csvCell(s: string): string { return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }

export default function Transactions() {
  const d = useData()
  const { m } = useFmt()
  const [sp, setSp] = useSearchParams()
  const setAddTx = useUI((s) => s.setAddTx)
  const setCategory = useStore((s) => s.setCategory)
  const del = useStore((s) => s.deleteTransactions)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(PAGE)
  const more = useRef<HTMLDivElement>(null)

  const q = sp.get('q') ?? '', cat = sp.get('cat') ?? '', month = sp.get('month') ?? '', acct = sp.get('acct') ?? '', dir = (sp.get('dir') ?? 'all') as 'all' | 'in' | 'out'
  const set = (k: string, v: string): void => { const n = new URLSearchParams(sp); if (v && v !== 'all') n.set(k, v); else n.delete(k); setSp(n, { replace: true }) }

  const acctName = useMemo(() => new Map(d.accounts.map((a) => [a.id, a.name])), [d.accounts])
  const months = useMemo(() => [...new Set(d.transactions.map((t) => monthKey(t.date)))].sort().reverse(), [d.transactions])
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return d.transactions
      .filter((t) => (!s || t.merchant.toLowerCase().includes(s) || t.description.toLowerCase().includes(s) || (t.notes ?? '').toLowerCase().includes(s))
        && (!cat || t.categoryId === cat) && (!month || monthKey(t.date) === month) && (!acct || t.accountId === acct)
        && (dir === 'all' || (dir === 'in' ? t.amount > 0 : t.amount < 0)))
      .sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key))
  }, [d.transactions, q, cat, month, acct, dir])
  const totalIn = rows.reduce((a, t) => a + (t.amount > 0 && d.cats.get(t.categoryId)?.kind !== 'transfer' ? t.amount : 0), 0)
  const totalOut = rows.reduce((a, t) => a + (t.amount < 0 && d.cats.get(t.categoryId)?.kind !== 'transfer' ? -t.amount : 0), 0)

  useEffect(() => { setShown(PAGE); setSel(new Set()) }, [q, cat, month, acct, dir])
  useEffect(() => {
    const el = more.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setShown((n) => n + PAGE) }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [rows.length, shown])

  const exportCsv = (): void => {
    const head = 'Date,Account,Merchant,Description,Category,Amount,Notes'
    const body = rows.map((t) => [t.date, acctName.get(t.accountId) ?? '', t.merchant, t.description, d.cats.get(t.categoryId)?.name ?? '', (t.amount / 100).toFixed(2), t.notes ?? ''].map(csvCell).join(','))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }))
    a.download = 'finio-transactions.csv'
    a.click()
    toast(`Exported ${rows.length} transactions`)
  }

  const toggle = (id: string): void => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const filtersOn = !!(q || cat || month || acct || dir !== 'all')

  let lastDate = ''
  return (
    <>
      <PageHead title="Transactions" sub={`${rows.length.toLocaleString()} ${rows.length === 1 ? 'transaction' : 'transactions'}${filtersOn ? ' match' : ''} · ${m(totalIn, { cents: false })} in · ${m(totalOut, { cents: false })} out`}
        right={<><Button onClick={exportCsv} disabled={!rows.length}><Download size={15} />Export</Button><Button variant="primary" onClick={() => setAddTx(true)}><Plus size={16} />Add</Button></>} />

      <Card className="mb-4 p-3">
        <div className="grid gap-2 md:grid-cols-[1.4fr_repeat(3,1fr)_auto]">
          <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-faint" /><Input className="pl-9" placeholder="Search merchants, notes…" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Search" /></div>
          <Select aria-label="Month" value={month} onChange={(e) => set('month', e.target.value)}><option value="">All time</option>{months.map((x) => <option key={x} value={x}>{formatMonth(x)}</option>)}</Select>
          <Select aria-label="Category" value={cat} onChange={(e) => set('cat', e.target.value)}><option value="">All categories</option>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Account" value={acct} onChange={(e) => set('acct', e.target.value)}><option value="">All accounts</option>{d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          <Segmented value={dir} onChange={(v) => set('dir', v)} options={[{ value: 'all', label: 'All' }, { value: 'out', label: 'Out' }, { value: 'in', label: 'In' }]} className="justify-self-start md:justify-self-end" />
        </div>
        {filtersOn && <button className="mt-2 flex items-center gap-1 px-1 text-[13px] text-primary hover:underline" onClick={() => setSp({}, { replace: true })}><X size={13} />Clear filters</button>}
      </Card>

      {sel.size > 0 && (
        <div className="sticky top-3 z-20 mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-card px-4 py-2.5 shadow-float lg:top-4">
          <b className="text-[14px]">{sel.size} selected</b>
          <Select aria-label="Set category" className="h-9 w-52" value="" onChange={(e) => { if (e.target.value) void setCategory([...sel], e.target.value).then(() => { toast(`Moved ${sel.size} to ${d.cats.get(e.target.value)?.name}`); setSel(new Set()) }) }}>
            <option value="">Set category…</option>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Button variant="danger" size="sm" onClick={() => { const ids = [...sel]; void del(ids).then(() => { toast(`Deleted ${ids.length}`); setSel(new Set()) }) }}><Trash2 size={14} />Delete</Button>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Search size={20} />} title={d.transactions.length ? 'No matches' : 'No transactions yet'} body={d.transactions.length ? 'Try a different search or clear the filters.' : 'Import a statement or add one by hand.'} />
        ) : (
          <ul>
            {rows.slice(0, shown).map((t) => {
              const c = d.cats.get(t.categoryId)
              const head = t.date !== lastDate
              lastDate = t.date
              return (
                <li key={t.id}>
                  {head && <div className="border-y border-line bg-card-tint px-5 py-1.5 text-[12px] font-[520] uppercase tracking-[0.06em] text-faint first:border-t-0">{formatDate(t.date, 'en-US', 'long')}</div>}
                  <div className={cx('group flex items-center gap-3 px-5 py-2.5 transition hover:bg-primary/5', sel.has(t.id) && 'bg-primary/8')}>
                    <input type="checkbox" aria-label={`Select ${t.merchant}`} checked={sel.has(t.id)} onChange={() => toggle(t.id)} className="size-4 shrink-0 accent-[var(--color-primary)]" />
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(t)}>
                      <CatDot icon={c?.icon ?? 'CircleDashed'} color={c?.color ?? '#6c7a89'} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-[480]">{t.merchant}</span>
                        <span className="block truncate text-[12.5px] text-faint">{t.description}</span>
                      </span>
                      <span className="hidden w-40 shrink-0 sm:block"><Badge tone={t.categoryId === 'other' ? 'warn' : 'neutral'}>{c?.name ?? 'Other'}</Badge></span>
                      <span className="hidden w-36 shrink-0 truncate text-[13px] text-faint md:block">{acctName.get(t.accountId)}</span>
                      <span className={cx('num w-24 shrink-0 text-right text-[14.5px] font-[520]', t.amount > 0 && 'text-pos')}>{m(t.amount, { sign: true })}</span>
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {rows.length > shown && <div ref={more} className="py-5 text-center text-[13px] text-faint">Loading more…</div>}
      </Card>

      <EditDialog tx={editing} onClose={() => setEditing(null)} />
    </>
  )
}

function EditDialog({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  const d = useData()
  const { m } = useFmt()
  const update = useStore((s) => s.updateTransaction)
  const setCategory = useStore((s) => s.setCategory)
  const del = useStore((s) => s.deleteTransactions)
  const [cat, setCat] = useState('')
  const [merchant, setMerchant] = useState('')
  const [notes, setNotes] = useState('')
  const [learn, setLearn] = useState(true)
  useEffect(() => { if (tx) { setCat(tx.categoryId); setMerchant(tx.merchant); setNotes(tx.notes ?? ''); setLearn(true) } }, [tx])
  if (!tx) return null
  const same = d.transactions.filter((t) => t.merchant === tx.merchant && t.id !== tx.id).length
  const save = async (): Promise<void> => {
    let learned = 0
    if (cat !== tx.categoryId) learned = await setCategory([tx.id], cat, { learn: learn && same > 0 })
    await update(tx.id, { merchant: merchant.trim() || tx.merchant, notes: notes.trim() || undefined })
    toast(learned > 0 ? `Saved. ${learned} similar ${learned === 1 ? 'transaction' : 'transactions'} updated too` : 'Saved')
    onClose()
  }
  return (
    <Dialog open onClose={onClose} title={tx.merchant}
      footer={<><Button variant="danger" className="mr-auto" onClick={() => void del([tx.id]).then(() => { toast('Deleted', { tone: 'ok' }); onClose() })}><Trash2 size={14} />Delete</Button><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-4">
        <div className="rounded-md bg-subtle px-4 py-3">
          <p className={cx('num text-[26px] font-[500] tracking-[-0.01em]', tx.amount > 0 && 'text-pos')}>{m(tx.amount, { sign: true })}</p>
          <p className="mt-0.5 text-[13px] text-muted">{formatDate(tx.date, 'en-US', 'long')} · {d.accounts.find((a) => a.id === tx.accountId)?.name}</p>
          <p className="mt-1.5 break-words font-mono text-[12px] text-faint">{tx.description}</p>
        </div>
        <Field label="Category">
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        </Field>
        {cat !== tx.categoryId && same > 0 && (
          <label className="flex items-start gap-2.5 rounded-md border border-line px-3 py-2.5 text-[13.5px]">
            <input type="checkbox" checked={learn} onChange={(e) => setLearn(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-primary)]" />
            <span>Do this for all {same + 1} “{suggestRuleValue(tx.merchant)}” transactions, and future ones.</span>
          </label>
        )}
        <Field label="Merchant name"><Input value={merchant} onChange={(e) => setMerchant(e.target.value)} /></Field>
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add a note" /></Field>
      </div>
    </Dialog>
  )
}
