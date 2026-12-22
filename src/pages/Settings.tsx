import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { CatDot } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Badge, Button, Card, CardHead, Dialog, Field, Input, Segmented, Select, Toggle, cx, toast } from '../components/ui'
import { PORTFOLIO } from '../store/useStore'
import { useData, useFmt } from '../hooks/useData'
import { BackupError, exportBackup, importBackup, isEncryptedBackup } from '../lib/backup'
import { PALETTE } from '../lib/categories'
import { formatDate } from '../lib/dates'
import { accountBalance } from '../lib/networth'
import { centsToInput, parseCentsInput } from '../lib/money'
import type { Account, AccountType, RuleOp } from '../lib/types'
import { useStore } from '../store/useStore'

import { CURRENCIES, EXCHANGE, EXCHANGES, LOCALES, guessHomeMarket, sampleNumber } from '../lib/market/exchanges'
const TYPES: AccountType[] = ['checking', 'savings', 'credit', 'cash', 'investment', 'loan']

function download(name: string, text: string, type = 'application/json'): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function Settings() {
  const d = useData()
  const { m } = useFmt()
  const st = useStore()
  const restoreInput = useRef<HTMLInputElement>(null)
  const [acct, setAcct] = useState<{ a: Account; opening: string } | null>(null)
  const [pass, setPass] = useState('')
  const [pendingRestore, setPendingRestore] = useState<{ text: string; encrypted: boolean } | null>(null)
  const [restorePass, setRestorePass] = useState('')
  const [erase, setErase] = useState(false)
  const [cat, setCat] = useState<{ id?: string; name: string; color: string; kind: 'expense' | 'income' } | null>(null)
  const [rule, setRule] = useState({ field: 'merchant' as 'merchant' | 'description', op: 'contains' as RuleOp, value: '', categoryId: 'groceries' })

  const doExport = async (encrypt: boolean): Promise<void> => {
    if (encrypt && pass.length < 8) return toast('Use a passphrase of at least 8 characters', { tone: 'error' })
    const text = await exportBackup(st.snapshot(), encrypt ? pass : undefined)
    download(`finio-backup-${new Date().toISOString().slice(0, 10)}${encrypt ? '.encrypted' : ''}.json`, text)
    toast(encrypt ? 'Encrypted backup downloaded' : 'Backup downloaded')
  }
  const pickRestore = async (f?: File): Promise<void> => {
    if (!f) return
    const text = await f.text()
    setRestorePass('')
    setPendingRestore({ text, encrypted: isEncryptedBackup(text) })
  }
  const doRestore = async (): Promise<void> => {
    if (!pendingRestore) return
    try {
      const ds = await importBackup(pendingRestore.text, restorePass)
      await st.restore(ds)
      setPendingRestore(null)
      toast(`Restored ${ds.transactions.length.toLocaleString()} transactions`)
    } catch (e) { toast(e instanceof BackupError ? e.message : 'Could not restore that file', { tone: 'error' }) }
  }

  return (
    <>
      <PageHead title="Settings" sub="Everything here stays on this device." />
      <div className="grid gap-4">
        <RegionCard />

        <Card>
          <CardHead title="Appearance and budgeting" />
          <div className="grid gap-4 p-5 md:grid-cols-2">
            <Field label="Theme"><Segmented value={st.settings.theme} onChange={(v) => void st.setSettings({ theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} /></Field>
            <Field label="Dates in files" hint="Used when a file’s dates are ambiguous, like 03/04/2026."><Segmented value={st.settings.dateOrder} onChange={(v) => void st.setSettings({ dateOrder: v })} options={[{ value: 'MDY', label: 'Month first' }, { value: 'DMY', label: 'Day first' }]} /></Field>
            <Field label="Cash buffer" hint="Finio keeps this much aside when it works out what is safe to spend."><Input inputMode="decimal" defaultValue={centsToInput(st.settings.buffer)} key={st.settings.buffer} onBlur={(e) => { const c = parseCentsInput(e.target.value); if (c !== null && c >= 0) void st.setSettings({ buffer: c }) }} /></Field>
          </div>
        </Card>

        <Card>
          <CardHead title="Markets and news" hint="Prices and headlines come through Finio’s relay, which only ever sees ticker symbols. Your holdings and transactions never leave this device." />
          <div className="grid gap-4 p-5">
            <div className="flex items-start justify-between gap-6">
              <div><p className="text-[14px] font-[520]">Live market data</p><p className="text-[13px] text-muted">Off keeps Finio completely offline. Holdings then show the last prices it saw, or their cost.</p></div>
              <Toggle label="Live market data" checked={st.settings.liveMarkets} onChange={(v) => void st.setSettings({ liveMarkets: v })} />
            </div>
            <NotifyRow />
          </div>
        </Card>

        <Card>
          <CardHead title="Accounts" />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {d.accounts.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-3">
                <div className="flex-1"><p className="text-[14.5px] font-[520]">{a.name} {a.archived && <Badge>Archived</Badge>}</p><p className="text-[12.5px] capitalize text-faint">{a.type} · {d.transactions.filter((t) => t.accountId === a.id).length} transactions</p></div>
                <span className="num text-[14.5px] font-[520]">{m(accountBalance(a, d.transactions))}</span>
                <Button size="sm" onClick={() => setAcct({ a, opening: centsToInput(a.openingBalance) })}>Edit</Button>
              </li>
            ))}
            {!d.accounts.length && <li className="px-3 py-6 text-center text-[14px] text-faint">No accounts yet. Importing a statement creates one.</li>}
          </ul>
          <div className="border-t border-line px-5 py-3"><Button size="sm" onClick={() => void st.addAccount({ name: 'New account', type: 'checking', currency: st.settings.currency, openingBalance: 0 }).then((a) => setAcct({ a, opening: '0' }))}><Plus size={14} />Add account</Button></div>
        </Card>

        <Card>
          <CardHead title="Categories" hint="Built-in categories can be recoloured. Add your own for anything else." />
          <ul className="grid gap-x-6 px-5 pb-2 pt-3 md:grid-cols-2">
            {d.categories.map((c) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-line py-2"><CatDot icon={c.icon} color={c.color} size={28} /><span className="flex-1 text-[14px]">{c.name}</span><span className="text-[11.5px] capitalize text-faint">{c.kind}</span><button className="text-[12.5px] text-primary hover:underline" onClick={() => setCat({ id: c.id, name: c.name, color: c.color, kind: c.kind === 'income' ? 'income' : 'expense' })}>Edit</button></li>
            ))}
          </ul>
          <div className="px-5 pb-4 pt-3"><Button size="sm" onClick={() => setCat({ name: '', color: PALETTE[0], kind: 'expense' })}><Plus size={14} />New category</Button></div>
        </Card>

        <Card>
          <CardHead title="Rules" hint="Finio checks these before its built-in merchant list. Recategorising a transaction creates one for you." />
          <ul className="divide-y divide-line px-2 pb-1 pt-2">
            {d.rules.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 text-[14px]"><span className="text-muted">{r.field} {r.op}</span><b className="font-[520]">“{r.value}”</b><span className="text-faint">→</span><span>{d.cats.get(r.categoryId)?.name}</span>{r.learned && <Badge tone="primary">Learned</Badge>}<button aria-label="Delete rule" className="ml-auto text-faint hover:text-neg" onClick={() => void st.deleteRule(r.id)}><Trash2 size={14} /></button></li>
            ))}
            {!d.rules.length && <li className="px-3 py-5 text-center text-[14px] text-faint">No rules yet.</li>}
          </ul>
          <form className="grid gap-2 border-t border-line p-5 md:grid-cols-[auto_auto_1fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); if (!rule.value.trim()) return; void st.addRule({ ...rule, value: rule.value.trim() }).then((n) => { setRule({ ...rule, value: '' }); toast(`Rule added. ${n} transactions updated`) }) }}>
            <Select aria-label="Field" value={rule.field} onChange={(e) => setRule({ ...rule, field: e.target.value as 'merchant' | 'description' })}><option value="merchant">Merchant</option><option value="description">Description</option></Select>
            <Select aria-label="Operator" value={rule.op} onChange={(e) => setRule({ ...rule, op: e.target.value as RuleOp })}><option value="contains">contains</option><option value="equals">equals</option><option value="startsWith">starts with</option><option value="regex">matches</option></Select>
            <Input aria-label="Text" placeholder="e.g. Uber" value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value })} />
            <Select aria-label="Category" value={rule.categoryId} onChange={(e) => setRule({ ...rule, categoryId: e.target.value })}>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <Button variant="primary" type="submit">Add rule</Button>
          </form>
        </Card>

        <Card>
          <CardHead title="Import history" />
          <ul className="divide-y divide-line px-2 pb-2 pt-2">
            {[...st.batches].sort((a, b) => b.createdAt - a.createdAt).map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-3 py-2.5"><div className="flex-1"><p className="text-[14px] font-[500]">{b.filename}</p><p className="text-[12.5px] text-faint">{b.added} {b.accountId === PORTFOLIO ? 'trades' : 'added'} of {b.total} · {formatDate(new Date(b.createdAt).toISOString().slice(0, 10))} · {b.accountId === PORTFOLIO ? 'Portfolio' : d.accounts.find((a) => a.id === b.accountId)?.name}</p></div><Button size="sm" variant="ghost" onClick={() => void st.undoImport(b.id).then(() => toast('Import undone'))}>Undo</Button></li>
            ))}
            {!st.batches.length && <li className="px-3 py-5 text-center text-[14px] text-faint">Nothing imported yet.</li>}
          </ul>
        </Card>

        <Card>
          <CardHead title="Your data" hint="Finio has no server. Backups are how you move between devices." />
          <div className="grid gap-5 p-5 md:grid-cols-2">
            <div className="grid content-start gap-3">
              <p className="text-[14px] font-[520]">Back up</p>
              <Button onClick={() => void doExport(false)}><Download size={15} />Download backup (JSON)</Button>
              <div className="flex gap-2"><Input type="password" placeholder="Passphrase (8+ characters)" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Passphrase" /><Button onClick={() => void doExport(true)}>Encrypt</Button></div>
              <p className="text-[12.5px] text-faint">Encrypted backups use AES-256 with a key derived from your passphrase. Lose the passphrase and the file cannot be opened.</p>
            </div>
            <div className="grid content-start gap-3">
              <p className="text-[14px] font-[520]">Restore or reset</p>
              <Button onClick={() => restoreInput.current?.click()}><Upload size={15} />Restore from backup</Button>
              <input ref={restoreInput} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={(e) => { void pickRestore(e.target.files?.[0]); e.target.value = '' }} />
              <Button onClick={() => void st.loadDemo().then(() => toast('Sample data loaded'))}>Load sample data</Button>
              <Button variant="danger" onClick={() => setErase(true)}><Trash2 size={15} />Erase everything</Button>
            </div>
          </div>
        </Card>
        <p className="px-1 text-[12.5px] text-faint">Finio v1.0 · MIT licensed · Made by Rishabh Pandya</p>
      </div>

      <Dialog open={!!acct} onClose={() => setAcct(null)} title="Edit account" width={420}
        footer={<><Button variant="danger" className="mr-auto" onClick={() => { if (acct) void st.deleteAccount(acct.a.id).then(() => { setAcct(null); toast('Account deleted') }) }}><Trash2 size={14} />Delete</Button><Button variant="ghost" onClick={() => setAcct(null)}>Cancel</Button><Button variant="primary" onClick={() => { if (!acct) return; const o = parseCentsInput(acct.opening); void st.updateAccount(acct.a.id, { name: acct.a.name.trim() || 'Account', type: acct.a.type, openingBalance: o ?? acct.a.openingBalance, archived: acct.a.archived }).then(() => { setAcct(null); toast('Saved') }) }}>Save</Button></>}>
        {acct && (
          <div className="grid gap-4">
            <Field label="Name"><Input value={acct.a.name} onChange={(e) => setAcct({ ...acct, a: { ...acct.a, name: e.target.value } })} /></Field>
            <Field label="Type"><Select value={acct.a.type} onChange={(e) => setAcct({ ...acct, a: { ...acct.a, type: e.target.value as AccountType } })}>{TYPES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}</Select></Field>
            <Field label="Starting balance" hint="The balance before your first imported transaction. Negative for card debt."><Input inputMode="decimal" value={acct.opening} onChange={(e) => setAcct({ ...acct, opening: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={!!acct.a.archived} onChange={(e) => setAcct({ ...acct, a: { ...acct.a, archived: e.target.checked } })} />Archive (hide from totals)</label>
          </div>
        )}
      </Dialog>

      <Dialog open={!!cat} onClose={() => setCat(null)} title={cat?.id ? 'Edit category' : 'New category'} width={400}
        footer={<>{cat?.id && !d.cats.get(cat.id)?.builtin && <Button variant="danger" className="mr-auto" onClick={() => { void st.deleteCategory(cat.id!).then(() => { setCat(null); toast('Category deleted. Its transactions moved to Other') }) }}>Delete</Button>}<Button variant="ghost" onClick={() => setCat(null)}>Cancel</Button><Button variant="primary" onClick={() => { if (!cat?.name.trim()) return; void (cat.id ? st.updateCategory(cat.id, { name: cat.name.trim(), color: cat.color }) : st.addCategory({ name: cat.name.trim(), color: cat.color, icon: 'Sparkles', kind: cat.kind })).then(() => { setCat(null); toast('Saved') }) }}>Save</Button></>}>
        {cat && (
          <div className="grid gap-4">
            <Field label="Name"><Input value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} /></Field>
            {!cat.id && <Field label="Type"><Select value={cat.kind} onChange={(e) => setCat({ ...cat, kind: e.target.value as 'expense' | 'income' })}><option value="expense">Spending</option><option value="income">Income</option></Select></Field>}
            <Field label="Colour"><div className="flex flex-wrap gap-2">{PALETTE.map((c) => <button key={c} aria-label={c} onClick={() => setCat({ ...cat, color: c })} className={cx('size-7 rounded-full ring-offset-2 ring-offset-card', cat.color === c && 'ring-2 ring-text')} style={{ background: c }} />)}</div></Field>
          </div>
        )}
      </Dialog>

      <Dialog open={!!pendingRestore} onClose={() => setPendingRestore(null)} title="Restore backup" width={420}
        footer={<><Button variant="ghost" onClick={() => setPendingRestore(null)}>Cancel</Button><Button variant="primary" onClick={() => void doRestore()}>Replace my data</Button></>}>
        <p className="text-[14px] text-muted">This replaces everything currently in Finio with the contents of the backup.</p>
        {pendingRestore?.encrypted && <div className="mt-4"><Field label="Passphrase"><Input type="password" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} /></Field></div>}
      </Dialog>

      <Dialog open={erase} onClose={() => setErase(false)} title="Erase everything?" width={420}
        footer={<><Button variant="ghost" onClick={() => setErase(false)}>Keep my data</Button><Button variant="danger" onClick={() => void st.resetAll().then(() => { setErase(false); toast('All data erased') })}>Erase</Button></>}>
        <p className="text-[14px] text-muted">Every account, transaction, budget and goal on this device is deleted. This cannot be undone. Download a backup first if you might want it back.</p>
      </Dialog>
    </>
  )
}

/** Browser notifications for price alerts while Finio is in a background tab. */
function NotifyRow() {
  const supported = typeof window !== 'undefined' && 'Notification' in window
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied')
  return (
    <div className="flex items-start justify-between gap-6">
      <div><p className="text-[14px] font-[520]">Alert notifications</p><p className="text-[13px] text-muted">{!supported ? 'This browser does not support notifications.' : perm === 'granted' ? 'On. Price alerts also notify you while Finio is in a background tab.' : perm === 'denied' ? 'Blocked in your browser settings. Alerts still show inside Finio.' : 'Let price alerts reach you while Finio is in a background tab.'}</p></div>
      {supported && perm === 'default' && <Button size="sm" onClick={() => void Notification.requestPermission().then(setPerm)}>Allow</Button>}
    </div>
  )
}

/** Where you are: home market, home currency and number format. */
function RegionCard() {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const detected = EXCHANGE[guessHomeMarket()]!
  const home = EXCHANGE[settings.market || detected.id]!
  const suggest = home.currency !== settings.currency || home.locale !== settings.locale
  return (
    <Card>
      <CardHead title="Region" hint="Finio works in any currency and follows every major market. Investments keep their own currency and are converted to yours at live rates." />
      <div className="grid gap-4 p-5 md:grid-cols-3">
        <Field label="Home market" hint="Its indices, hours and headlines lead the Markets screen.">
          <Select value={settings.market} onChange={(e) => void setSettings({ market: e.target.value })}>
            <option value="">Automatic ({detected.flag} {detected.name})</option>
            {EXCHANGES.map((x) => <option key={x.id} value={x.id}>{x.flag} {x.name} · {x.venue}</option>)}
          </Select>
        </Field>
        <Field label="Home currency" hint="Every total, chart and net worth figure is shown in this.">
          <Select value={settings.currency} onChange={(e) => void setSettings({ currency: e.target.value })}>{CURRENCIES.map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}</Select>
        </Field>
        <Field label="Number format" hint={`Looks like ${sampleNumber(settings.locale)}`}>
          <Select value={settings.locale} onChange={(e) => void setSettings({ locale: e.target.value })}>{LOCALES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </Field>
      </div>
      {suggest && (
        <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/6 px-4 py-3 text-[13.5px]">
          <span className="text-muted">{home.flag} {home.country} usually means <b className="font-[560] text-text">{home.currency}</b> and numbers like <b className="num font-[560] text-text">{sampleNumber(home.locale)}</b>.</span>
          <Button size="sm" onClick={() => void setSettings({ currency: home.currency, locale: home.locale })}>Use these</Button>
        </div>
      )}
    </Card>
  )
}
