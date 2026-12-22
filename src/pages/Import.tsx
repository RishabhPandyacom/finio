import { AlertTriangle, ArrowRight, Check, FileUp, RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, CardHead, Field, Input, Segmented, Select, Toggle, cx, toast } from '../components/ui'
import { useData, useFmt } from '../hooks/useData'
import { dedupe, inspect, rowsFor, suggestInvert, toTransactions, type ColumnMapping, type DateOrder, type Inspection } from '../lib/import'
import { formatDate } from '../lib/dates'
import type { AccountType } from '../lib/types'
import { useStore, type ImportResult } from '../store/useStore'

const MAX_BYTES = 25 * 1024 * 1024
const ACCEPT = '.csv,.tsv,.txt,.ofx,.qfx,.qif'

export default function Import() {
  const d = useData()
  const { m } = useFmt()
  const nav = useNavigate()
  const settings = useStore((s) => s.settings)
  const addAccount = useStore((s) => s.addAccount)
  const importRows = useStore((s) => s.importRows)
  const undoImport = useStore((s) => s.undoImport)
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [insp, setInsp] = useState<Inspection | null>(null)
  const [err, setErr] = useState('')
  const [acct, setAcct] = useState<string>('')
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<AccountType>('checking')
  const [mapping, setMapping] = useState<ColumnMapping | undefined>()
  const [order, setOrder] = useState<DateOrder>('MDY')
  const [invert, setInvertRaw] = useState(false)
  const [touched, setTouched] = useState(false)
  const setInvert = (v: boolean): void => { setTouched(true); setInvertRaw(v) }
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<ImportResult | null>(null)

  const load = async (file: File): Promise<void> => {
    setErr(''); setDone(null)
    if (file.size > MAX_BYTES) return setErr('That file is over 25 MB. Export a shorter date range and try again.')
    const text = await file.text()
    if (!text.trim()) return setErr('That file is empty.')
    const i = inspect(text, file.name, settings.dateOrder)
    setInsp(i); setMapping(i.csv?.mapping ?? undefined); setOrder(i.dateOrder)
    const type: AccountType = i.ofx?.accountType === 'credit' || /card|credit|visa|amex|mastercard/i.test(file.name) ? 'credit' : i.ofx?.accountType === 'savings' ? 'savings' : 'checking'
    setNewType(type)
    setNewName(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'My account')
    setAcct(d.accounts[0]?.id ?? 'new')
    setTouched(false)
  }

  const onFiles = (files: FileList | null): void => { const f = files?.[0]; if (f) void load(f).catch(() => setErr('Could not read that file.')) }

  // Charges exported as positives are common on card statements: suggest flipping until the user decides.
  const positive = insp?.csv?.positiveShare ?? (insp && insp.rows.length ? insp.rows.filter((r) => r.amount > 0).length / insp.rows.length : 0)
  const typeNow: string = acct === 'new' ? newType : d.accounts.find((a) => a.id === acct)?.type ?? 'checking'
  useEffect(() => { if (insp && !touched) setInvertRaw(suggestInvert(positive, typeNow, insp.rows.length)) }, [insp, touched, positive, typeNow])

  const extracted = useMemo(() => (insp ? rowsFor(insp, { mapping, dateOrder: order, invert }) : { rows: [], skipped: 0 }), [insp, mapping, order, invert])
  const isNew = acct === 'new'

  const preview = useMemo(() => {
    const id = acct === 'new' || !acct ? '__new__' : acct
    const built = toTransactions(extracted.rows, { accountId: id, source: insp?.format ?? 'csv', rules: [] })
    const existing = d.transactions.filter((t) => t.accountId === id)
    const { fresh, duplicates } = dedupe(existing, built)
    return { built, fresh, duplicates }
  }, [extracted.rows, acct, d.transactions, insp?.format])

  const closing = useMemo(() => {
    if (insp?.ofx?.closing) return insp.ofx.closing.amount
    const withBal = extracted.rows.filter((r) => r.balance !== undefined)
    if (!withBal.length) return undefined
    const latest = withBal.reduce((a, r) => (r.date >= a.date ? r : a))
    return latest.balance
  }, [insp, extracted.rows])

  const dates = extracted.rows.map((r) => r.date).sort()
  const canImport = !!insp && extracted.rows.length > 0 && (acct !== 'new' || newName.trim().length > 0) && !!acct
  const col = (n: number | undefined): string => (n === undefined ? '' : String(n))
  const colSet = (patch: Partial<ColumnMapping>): void => mapping && setMapping({ ...mapping, ...patch })

  const run = async (): Promise<void> => {
    if (!insp || !canImport) return
    setBusy(true)
    try {
      let id = acct
      let setOpening = false
      if (acct === 'new') {
        const a = await addAccount({ name: newName.trim(), type: newType, currency: settings.currency, openingBalance: 0 })
        id = a.id; setOpening = closing !== undefined
      }
      const res = await importRows({ accountId: id, filename: insp.filename, format: insp.format, rows: extracted.rows, skipped: extracted.skipped, closing, setOpeningFromClosing: setOpening })
      setDone(res); setInsp(null)
      toast(`Imported ${res.added} transactions`, { action: { label: 'Undo', run: () => void undoImport(res.batchId).then(() => toast('Import undone')) } })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Import failed.')
    } finally { setBusy(false) }
  }

  if (done) {
    return (
      <>
        <PageHead title="Import" />
        <Card className="mx-auto max-w-xl p-8 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-pos/12 text-pos"><Check size={26} /></div>
          <h2 className="mt-5 text-[24px] font-[500] tracking-[-0.01em]">{done.added} transactions imported</h2>
          <p className="mt-2 text-[14.5px] text-muted">{done.duplicates > 0 ? `${done.duplicates} were already here and were skipped. ` : ''}{done.skipped > 0 ? `${done.skipped} rows could not be read.` : 'Every row was read.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => nav('/app')}>See your overview<ArrowRight size={15} /></Button>
            <Button onClick={() => nav('/app/transactions')}>Review transactions</Button>
            <Button variant="ghost" onClick={() => void undoImport(done.batchId).then(() => { setDone(null); toast('Import undone') })}><Undo2 size={14} />Undo</Button>
            <Button variant="ghost" onClick={() => setDone(null)}><RotateCcw size={14} />Import another</Button>
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHead title="Import" sub="Bring in a statement from any bank. The file is read in this browser and never uploaded." />

      {!insp && (
        <>
          <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files) }}
            className={cx('relative overflow-hidden rounded-xl border-2 border-dashed px-6 py-16 text-center transition', over ? 'border-primary bg-primary/8' : 'border-line-strong bg-card')}>
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" aria-hidden />
            <div className="relative">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary"><FileUp size={24} /></div>
              <h2 className="mt-5 text-[22px] font-[500] tracking-[-0.01em]">Drop a statement here</h2>
              <p className="mx-auto mt-2 max-w-md text-[14.5px] text-muted">CSV, OFX, QFX or QIF. Finio finds the columns, the date format and the sign convention for you.</p>
              <Button variant="primary" size="lg" className="mt-6" onClick={() => input.current?.click()}>Choose a file</Button>
              <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} aria-label="Statement file" />
            </div>
          </div>
          {err && <p className="mt-4 flex items-center gap-2 text-[14px] text-neg" role="alert"><AlertTriangle size={16} />{err}</p>}
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[['Where do I get one?', 'Log in to your bank, open an account, and look for “Download”, “Export” or “Statements”. Choose CSV or OFX.'], ['Overlapping files are fine', 'Import January to March, then February to April. Finio matches transactions and only adds what is new.'], ['Private by design', 'Parsing happens on your device. Your data sits in this browser’s storage, and you can export or erase it any time.']].map(([t, b]) => (
              <Card key={t} className="p-5"><h3 className="text-[15px] font-[540]">{t}</h3><p className="mt-1.5 text-[13.5px] text-muted">{b}</p></Card>
            ))}
          </div>
        </>
      )}

      {insp && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
          <div className="grid content-start gap-4">
            <Card>
              <CardHead title={insp.filename} hint={`${insp.format.toUpperCase()} · ${extracted.rows.length} transactions found${extracted.skipped ? ` · ${extracted.skipped} unreadable` : ''}`} right={<Button variant="ghost" size="sm" onClick={() => setInsp(null)}>Change file</Button>} />
              <div className="grid gap-4 p-5">
                {extracted.rows.length > 0 && <p className="text-[13.5px] text-muted">{formatDate(dates[0]!, settings.locale, 'long')} to {formatDate(dates[dates.length - 1]!, settings.locale, 'long')}</p>}
                {insp.warnings.map((w) => <p key={w} className="flex gap-2 text-[13px] text-warn"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</p>)}
                <Field label="Import into">
                  <Select value={acct} onChange={(e) => setAcct(e.target.value)}>{d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}<option value="new">New account…</option></Select>
                </Field>
                {isNew && (
                  <div className="grid grid-cols-[1fr_auto] gap-3">
                    <Field label="Account name"><Input value={newName} onChange={(e) => setNewName(e.target.value)} /></Field>
                    <Field label="Type"><Select value={newType} onChange={(e) => setNewType(e.target.value as AccountType)}><option value="checking">Checking</option><option value="savings">Savings</option><option value="credit">Credit card</option><option value="cash">Cash</option><option value="investment">Investment</option></Select></Field>
                  </div>
                )}
                {isNew && closing !== undefined && <p className="rounded-md bg-primary/8 px-3 py-2 text-[13px] text-muted">The file shows a closing balance of <b className="text-text">{m(closing)}</b>. Finio will set the starting balance so this account matches it.</p>}
              </div>
            </Card>

            <Card>
              <CardHead title="How to read it" hint="Finio guessed these. Fix anything that looks wrong." />
              <div className="grid gap-4 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div><p className="text-[14px] font-[500]">Dates are</p>{insp.dateOrderAmbiguous && <p className="text-[12.5px] text-warn">Ambiguous in this file. Check the preview.</p>}</div>
                  <Segmented<DateOrder> value={order} onChange={setOrder} options={[{ value: 'MDY', label: 'Month first' }, { value: 'DMY', label: 'Day first' }]} />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div><p className="text-[14px] font-[500]">Flip the signs</p><p className="text-[12.5px] text-muted">Turn on if purchases appear as income.</p></div>
                  <Toggle checked={invert} onChange={setInvert} label="Flip signs" />
                </div>
                {insp.format === 'csv' && insp.csv && mapping && (
                  <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
                    <Field label="Date column"><Select value={col(mapping.date)} onChange={(e) => colSet({ date: Number(e.target.value) })}>{insp.csv.header.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                    <Field label="Description"><Select value={col(mapping.description[0])} onChange={(e) => colSet({ description: [Number(e.target.value)] })}>{insp.csv.header.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                    {mapping.amount !== undefined ? (
                      <Field label="Amount"><Select value={col(mapping.amount)} onChange={(e) => colSet({ amount: Number(e.target.value) })}>{insp.csv.header.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                    ) : (<>
                      <Field label="Money out"><Select value={col(mapping.debit)} onChange={(e) => colSet({ debit: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">None</option>{insp.csv.header.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                      <Field label="Money in"><Select value={col(mapping.credit)} onChange={(e) => colSet({ credit: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">None</option>{insp.csv.header.map((h, i) => <option key={i} value={i}>{h}</option>)}</Select></Field>
                    </>)}
                  </div>
                )}
                {insp.format === 'csv' && !mapping && <p className="text-[13px] text-neg">Finio could not work out the columns. This does not look like a bank statement export.</p>}
              </div>
            </Card>
          </div>

          <Card className="self-start">
            <CardHead title="Preview" hint="First rows, as they will be saved" right={preview.duplicates.length > 0 ? <Badge tone="warn">{preview.duplicates.length} already imported</Badge> : <Badge tone="pos">{preview.fresh.length} new</Badge>} />
            <div className="scroll-thin overflow-x-auto px-2 pb-2 pt-3">
              <table className="w-full min-w-[480px] text-left text-[13.5px]">
                <thead className="text-[11.5px] uppercase tracking-[0.06em] text-faint"><tr><th className="px-3 py-1.5 font-[520]">Date</th><th className="px-3 py-1.5 font-[520]">Merchant</th><th className="px-3 py-1.5 font-[520]">Category</th><th className="px-3 py-1.5 text-right font-[520]">Amount</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {preview.built.slice(0, 10).map((t) => (
                    <tr key={t.key}><td className="num whitespace-nowrap px-3 py-2 text-muted">{formatDate(t.date, settings.locale)}</td><td className="max-w-[200px] truncate px-3 py-2">{t.merchant}</td><td className="px-3 py-2 text-muted">{d.cats.get(t.categoryId)?.name}</td><td className={cx('num px-3 py-2 text-right font-[520]', t.amount > 0 && 'text-pos')}>{m(t.amount, { sign: true })}</td></tr>
                  ))}
                </tbody>
              </table>
              {preview.built.length === 0 && <p className="px-3 py-10 text-center text-[14px] text-faint">No rows to show. Adjust the columns on the left.</p>}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
              <p className="text-[13px] text-muted">{preview.fresh.length} to add{preview.duplicates.length ? `, ${preview.duplicates.length} skipped as duplicates` : ''}</p>
              <Button variant="primary" disabled={!canImport || busy || preview.fresh.length === 0} onClick={() => void run()}>{busy ? 'Importing…' : `Import ${preview.fresh.length}`}</Button>
            </div>
          </Card>
        </div>
      )}
      {err && insp && <p className="mt-4 text-[14px] text-neg" role="alert">{err}</p>}
      <p className="mt-6 text-[12.5px] text-faint">Your transactions are matched against what you already have, so importing the same file twice is safe. <Link to="/app/settings" className="text-primary hover:underline">Manage accounts</Link></p>
    </>
  )
}
