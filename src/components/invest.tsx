import { FileUp, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { analyseTrades, readTrades, type ParsedTrade } from '../lib/import/trades'
import { fetchChart, type Quote } from '../lib/market/api'
import { buildHoldings, closeAt } from '../lib/portfolio'
import { formatDate, today } from '../lib/dates'
import type { Instrument, Trade, TradeType } from '../lib/types'
import { useStore } from '../store/useStore'
import { useQuotes } from '../hooks/useMarket'
import { AssetMark, fmtPrice, nameOf, SymbolSearch } from './market'
import { Badge, Button, Dialog, Field, Input, Segmented, cx, toast } from './ui'

const decimal = (s: string): number | null => {
  const t = s.replace(/[,$\s]/g, '')
  if (!t) return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

export interface TradeDraft { id?: string; symbol?: string; type?: TradeType; date?: string; quantity?: number; price?: number; fees?: number }

/** Add or edit a buy, sell or dividend. Prices pre-fill from the live quote, or the close on the chosen date. */
export function TradeDialog({ open, onClose, draft, quote: given }: { open: boolean; onClose: () => void; draft?: TradeDraft; quote?: Quote }) {
  const saveTrade = useStore((s) => s.saveTrade)
  const trades = useStore((s) => s.trades)
  const instruments = useStore((s) => s.instruments)
  const [inst, setInst] = useState<Instrument | null>(null)
  const [type, setType] = useState<TradeType>('buy')
  const [date, setDate] = useState(today())
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState('')
  const [fees, setFees] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const touched = useRef(false)
  const live = useQuotes(open && inst ? [inst.id] : [])
  const quote = given ?? (inst ? live[inst.id] : undefined)
  // The search result does not say what currency a listing trades in; the first quote does.
  useEffect(() => {
    if (inst && quote && quote.symbol === inst.id && (inst.currency !== quote.currency || inst.kind !== quote.kind)) setInst({ ...inst, currency: quote.currency, kind: quote.kind, name: inst.name || quote.name })
  }, [inst, quote])

  useEffect(() => {
    if (!open) return
    const sym = draft?.symbol
    const known = sym ? instruments.find((i) => i.id === sym) : undefined
    setInst(sym ? known ?? { id: sym, name: given?.name ?? sym, kind: given?.kind ?? 'stock', currency: given?.currency ?? 'USD', exchange: given?.exchange } : null)
    setType(draft?.type ?? 'buy')
    setDate(draft?.date ?? today())
    setQty(draft?.quantity !== undefined && draft.type !== 'dividend' ? String(draft.quantity) : '')
    setPrice(draft?.price !== undefined ? String(draft.price) : given ? String(Number(given.price.toFixed(given.price < 1 ? 6 : 2))) : '')
    setFees(draft?.fees ? String(draft.fees) : '')
    setHint(null)
    touched.current = draft?.price !== undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft])

  // Suggest the closing price on the trade date (a real, historical number) unless the user typed one.
  useEffect(() => {
    if (!open || !inst || type === 'dividend' || touched.current) return
    if (date === today() && quote) { setPrice(String(Number(quote.price.toFixed(quote.price < 1 ? 6 : 2)))); setHint('Current price'); return }
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetchChart(inst.id, date < '2000-01-01' ? 'max' : '5y', ctl.signal).then((s) => {
        const c = closeAt(s, Date.parse(`${date}T23:59:59Z`))
        if (c !== undefined && !touched.current) { setPrice(String(Number(c.toFixed(c < 1 ? 6 : 2)))); setHint(`Close on ${formatDate(date)}`) }
      }).catch(() => {})
    }, 250)
    return () => { clearTimeout(t); ctl.abort() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, inst?.id, date, type, !!quote])

  const held = useMemo(() => (inst ? buildHoldings(trades.filter((t) => t.id !== draft?.id), date).find((h) => h.symbol === inst.id)?.quantity ?? 0 : 0), [inst, trades, draft?.id, date])
  const q = decimal(qty), p = decimal(price), f = decimal(fees) ?? 0
  const total = type === 'dividend' ? p ?? 0 : (q ?? 0) * (p ?? 0) + (type === 'buy' ? f : -f)
  const problem = !inst ? 'Pick what you bought' : type !== 'dividend' && (!q || q <= 0) ? 'Enter a quantity' : !p || p <= 0 ? (type === 'dividend' ? 'Enter the amount received' : 'Enter a price') : type === 'sell' && q! > held + 1e-9 ? `You held ${held} on that date` : date > today() ? 'The date is in the future' : null

  const save = async (): Promise<void> => {
    if (problem || !inst) return
    await saveTrade({ id: draft?.id, symbol: inst.id, type, date, quantity: type === 'dividend' ? 0 : q!, price: p!, fees: f, currency: inst.currency }, inst)
    toast(draft?.id ? 'Trade updated' : `${type === 'buy' ? 'Bought' : type === 'sell' ? 'Sold' : 'Dividend from'} ${inst.id}`)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} title={draft?.id ? 'Edit trade' : 'Add a trade'} width={520}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!!problem} onClick={() => void save()}>{draft?.id ? 'Save' : 'Add trade'}</Button></>}>
      <div className="grid gap-4">
        {inst ? (
          <div className="flex items-center gap-3 rounded-lg border border-line bg-subtle/50 px-3 py-2.5">
            <AssetMark symbol={inst.id} kind={inst.kind} size={34} />
            <span className="min-w-0 flex-1"><b className="block text-[14.5px] font-[560]">{inst.id}</b><span className="block truncate text-[12.5px] text-muted">{nameOf(inst.id, undefined, inst.name)}</span></span>
            {!draft?.symbol && <Button size="sm" variant="ghost" onClick={() => setInst(null)}>Change</Button>}
          </div>
        ) : (
          <Field label="Asset"><SymbolSearch autoFocus onPick={(h) => { touched.current = false; setInst({ id: h.symbol, name: h.name, kind: h.kind, currency: 'USD', exchange: h.exchange }) }} /></Field>
        )}
        <Segmented<TradeType> value={type} onChange={(v) => setType(v)} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }, { value: 'dividend', label: 'Dividend' }]} className="self-start" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date"><Input type="date" value={date} max={today()} onChange={(e) => { setDate(e.target.value); if (!draft?.price) touched.current = false }} /></Field>
          {type !== 'dividend' && <Field label="Quantity" hint={type === 'sell' && inst ? `Held then: ${held}` : 'Fractions are fine'}><Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" /></Field>}
          <Field label={type === 'dividend' ? 'Amount received' : 'Price per unit'} hint={hint ?? undefined}><Input inputMode="decimal" value={price} onChange={(e) => { touched.current = true; setHint(null); setPrice(e.target.value) }} placeholder="0.00" /></Field>
          <Field label="Fees"><Input inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} placeholder="0.00" /></Field>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-subtle/60 px-4 py-3 text-[14px]">
          <span className="text-muted">{type === 'buy' ? 'Total cost' : type === 'sell' ? 'Proceeds' : 'Cash received'}</span>
          <b className="num text-[16px] font-[560]">{fmtPrice(total, inst?.currency ?? 'USD')}</b>
        </div>
        {problem && (q || p) ? <p className="-mt-1 text-[13px] text-warn">{problem}</p> : null}
      </div>
    </Dialog>
  )
}

/** Notify when a price crosses a level. */
export function AlertDialog({ open, onClose, symbol, quote }: { open: boolean; onClose: () => void; symbol: string; quote?: Quote }) {
  const addAlert = useStore((s) => s.addAlert)
  const [op, setOp] = useState<'above' | 'below'>('above')
  const [price, setPrice] = useState('')
  useEffect(() => { if (open && quote) setPrice(String(Number((quote.price * 1.05).toPrecision(4)))) }, [open, quote])
  useEffect(() => { if (open && quote) setPrice(String(Number((quote.price * (op === 'above' ? 1.05 : 0.95)).toPrecision(4)))) }, [op, open, quote])
  const p = decimal(price)
  const save = async (): Promise<void> => {
    if (!p || p <= 0) return
    await addAlert({ symbol, op, price: p })
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    toast(`Alert set for ${symbol}`)
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} title={`Price alert for ${symbol}`} width={440}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!p || p <= 0} onClick={() => void save()}>Set alert</Button></>}>
      <div className="grid gap-4">
        <p className="text-[14px] text-muted">Finio checks prices while it is open in a tab and tells you when this happens.{quote && <> Now: <b className="num font-[540] text-text">{fmtPrice(quote.price, quote.currency)}</b></>}</p>
        <Segmented value={op} onChange={setOp} options={[{ value: 'above', label: 'Rises above' }, { value: 'below', label: 'Falls below' }]} className="self-start" />
        <Field label="Price"><Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
      </div>
    </Dialog>
  )
}

/** Import a broker's activity export. */
export function ImportTradesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const importTrades = useStore((s) => s.importTrades)
  const undo = useStore((s) => s.undoImport)
  const existing = useStore((s) => s.trades)
  const [file, setFile] = useState<{ name: string; trades: ParsedTrade[]; skipped: number; warnings: string[] } | null>(null)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) setFile(null) }, [open])

  const read = async (f: File): Promise<void> => {
    const a = analyseTrades(await f.text())
    const r = readTrades(a)
    setFile({ name: f.name, trades: r.trades, skipped: r.skipped, warnings: a.warnings })
  }
  const keys = useMemo(() => new Set(existing.map((t) => t.key)), [existing])
  const fresh = file?.trades.filter((t) => !keys.has(t.key)) ?? []

  const go = async (): Promise<void> => {
    if (!file) return
    const r = await importTrades(file.trades, file.name)
    toast(`Imported ${r.added} trade${r.added === 1 ? '' : 's'}`, { action: { label: 'Undo', run: () => void undo(r.batchId) } })
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} title="Import trades" width={640}
      footer={file ? <><Button variant="ghost" onClick={() => setFile(null)}>Choose another file</Button><Button variant="primary" disabled={!fresh.length} onClick={() => void go()}>Import {fresh.length} trade{fresh.length === 1 ? '' : 's'}</Button></> : undefined}>
      {!file ? (
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void read(f) }}
          className={cx('grid place-items-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition', drag ? 'border-primary bg-primary/6' : 'border-line-strong')}>
          <span className="mb-3 grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><Upload size={22} /></span>
          <p className="text-[15.5px] font-[540]">Drop your broker’s activity export</p>
          <p className="mt-1 max-w-sm text-[13.5px] text-muted">CSV from Robinhood, Fidelity, Schwab, Vanguard, Interactive Brokers, Coinbase and most others. Buys, sells and dividends are read; deposits are skipped.</p>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" aria-label="Trades file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = '' }} />
          <Button className="mt-5" onClick={() => input.current?.click()}><FileUp size={16} />Choose file</Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="text-[14px] text-muted"><b className="font-[560] text-text">{file.name}</b>: {file.trades.length} trades found{file.skipped ? `, ${file.skipped} other rows skipped` : ''}{file.trades.length - fresh.length ? `, ${file.trades.length - fresh.length} already imported` : ''}.</p>
          {file.warnings.map((w) => <p key={w} className="text-[13.5px] text-warn">{w}</p>)}
          {file.trades.length > 0 && (
            <div className="scroll-thin max-h-72 overflow-auto rounded-lg border border-line">
              <table className="w-full text-[13.5px]">
                <thead className="sticky top-0 bg-card text-left text-[12px] text-faint"><tr><th className="px-3 py-2 font-[500]">Date</th><th className="px-3 py-2 font-[500]">Type</th><th className="px-3 py-2 font-[500]">Symbol</th><th className="px-3 py-2 text-right font-[500]">Quantity</th><th className="px-3 py-2 text-right font-[500]">Price</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {file.trades.slice(0, 50).map((t) => (
                    <tr key={t.key} className={keys.has(t.key) ? 'opacity-45' : ''}>
                      <td className="num px-3 py-2">{formatDate(t.date)}</td>
                      <td className="px-3 py-2"><Badge tone={t.type === 'buy' ? 'primary' : t.type === 'sell' ? 'warn' : 'pos'}>{t.type}</Badge></td>
                      <td className="px-3 py-2 font-[540]">{t.symbol}</td>
                      <td className="num px-3 py-2 text-right">{t.type === 'dividend' ? '–' : t.quantity}</td>
                      <td className="num px-3 py-2 text-right">{fmtPrice(t.price, t.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}

export const TYPE_TONE: Record<Trade['type'], 'primary' | 'warn' | 'pos'> = { buy: 'primary', sell: 'warn', dividend: 'pos' }
