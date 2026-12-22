import { ArrowRight, Download, FileUp, LineChart, Moon, Plus, Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exportBackup } from '../../lib/backup'
import { searchSymbols, type SymbolHit } from '../../lib/market/api'
import { AssetMark, displaySymbol, symbolPath } from '../market'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/ui'
import { cx, Kbd, toast } from '../ui'

interface Cmd { id: string; label: string; hint?: string; icon: React.ReactNode; run: () => void; keywords?: string }

export function CommandPalette() {
  const open = useUI((s) => s.palette)
  const setOpen = useUI((s) => s.setPalette)
  const setAddTx = useUI((s) => s.setAddTx)
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const theme = useStore((s) => s.settings.theme)
  const setSettings = useStore((s) => s.setSettings)
  const loadDemo = useStore((s) => s.loadDemo)
  const merchants = useStore((s) => s.transactions)

  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 20) } }, [open])

  const cmds = useMemo<Cmd[]>(() => {
    const go = (to: string) => () => nav(to)
    const pages: [string, string, string][] = [
      ['Overview', '/app', 'home dashboard'], ['Transactions', '/app/transactions', 'search spending'], ['Budgets', '/app/budgets', 'limits'], ['Goals', '/app/goals', 'savings'],
      ['Recurring', '/app/recurring', 'subscriptions bills'], ['Forecast', '/app/forecast', 'cash projection safe to spend'], ['Net worth', '/app/networth', 'assets liabilities'],
      ['Insights', '/app/insights', 'analytics trends'], ['Portfolio', '/app/portfolio', 'investments stocks holdings shares crypto'], ['Markets', '/app/markets', 'stocks prices watchlist indices'],
      ['News', '/app/news', 'headlines'], ['Import statement', '/app/import', 'csv ofx qif upload'], ['Settings', '/app/settings', 'accounts categories rules backup'],
    ]
    return [
      { id: 'add', label: 'Add transaction', icon: <Plus size={16} />, run: () => setAddTx(true), keywords: 'new manual' },
      { id: 'theme', label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', icon: <Moon size={16} />, run: () => void setSettings({ theme: theme === 'dark' ? 'light' : 'dark' }), keywords: 'appearance' },
      { id: 'demo', label: 'Load sample data', hint: 'Replaces what is here', icon: <Sparkles size={16} />, run: () => { void loadDemo().then(() => toast('Sample data loaded')) }, keywords: 'demo example' },
      { id: 'export', label: 'Export backup', icon: <Download size={16} />, keywords: 'download save json', run: () => { void exportBackup(useStore.getState().snapshot()).then((t) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = `finio-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast('Backup downloaded') }) } },
      ...pages.map(([label, to, keywords]): Cmd => ({ id: to, label, icon: label.startsWith('Import') ? <FileUp size={16} /> : <ArrowRight size={16} />, run: go(to), keywords })),
    ]
  }, [nav, setAddTx, theme, setSettings, loadDemo])

  const results = useMemo<Cmd[]>(() => {
    const s = q.trim().toLowerCase()
    if (!s) return cmds
    const hit = cmds.filter((c) => `${c.label} ${c.keywords ?? ''}`.toLowerCase().includes(s))
    const seen = new Set<string>()
    const tx: Cmd[] = []
    for (const t of merchants) {
      if (tx.length >= 6) break
      if (!seen.has(t.merchant) && t.merchant.toLowerCase().includes(s)) { seen.add(t.merchant); tx.push({ id: `m-${t.merchant}`, label: t.merchant, hint: 'Find transactions', icon: <Search size={16} />, run: () => nav(`/app/transactions?q=${encodeURIComponent(t.merchant)}`) }) }
    }
    const syms: Cmd[] = [...new Set([...useStore.getState().watchlist.map((w) => w.id), ...useStore.getState().trades.map((t) => t.symbol)])]
      .filter((x) => x.toLowerCase().includes(s)).slice(0, 4)
      .map((x) => ({ id: `sym-${x}`, label: displaySymbol(x), hint: 'Yours', icon: <LineChart size={16} />, run: () => nav(symbolPath(x)) }))
    return [...hit, ...syms, ...tx]
  }, [q, cmds, merchants, nav])

  // Live symbol lookup, merged below the local results.
  const [hits, setHits] = useState<SymbolHit[]>([])
  useEffect(() => {
    const s = q.trim()
    if (s.length < 1 || !useStore.getState().settings.liveMarkets) { setHits([]); return }
    const ctl = new AbortController()
    const t = setTimeout(() => { searchSymbols(s, ctl.signal).then((h) => setHits(h.slice(0, 5))).catch(() => {}) }, 200)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q])
  const all = useMemo<Cmd[]>(() => [...results, ...hits.filter((h) => !results.some((r) => r.id === `sym-${h.symbol}`)).map((h): Cmd => ({ id: `sym-${h.symbol}`, label: `${displaySymbol(h.symbol)} · ${h.name}`, hint: h.exchange || 'Markets', icon: <AssetMark symbol={h.symbol} kind={h.kind} size={18} />, run: () => nav(symbolPath(h.symbol)) }))], [results, hits, nav])

  useEffect(() => setI(0), [q])
  if (!open) return null
  const run = (c?: Cmd): void => { if (c) { setOpen(false); c.run() } }

  return (
    <div className="fixed inset-0 z-50 grid place-items-start justify-items-center px-4 pt-[14vh]" onKeyDown={(e) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(all.length - 1, x + 1)) }
      if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
      if (e.key === 'Enter') run(all[i])
    }}>
      <div className="absolute inset-0 bg-night/45 backdrop-blur-[3px]" onClick={() => setOpen(false)} />
      <div role="dialog" aria-label="Command palette" className="relative w-full max-w-[560px] overflow-hidden rounded-xl border border-line bg-card shadow-float" style={{ animation: 'rise .2s ease-out both' }}>
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search size={18} className="text-faint" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages, merchants, stocks, actions…" className="h-14 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint" aria-label="Search" />
          <Kbd>esc</Kbd>
        </div>
        <ul className="scroll-thin max-h-[52vh] overflow-y-auto p-2" role="listbox">
          {all.length === 0 && <li className="px-4 py-8 text-center text-[14px] text-faint">Nothing matches “{q}”.</li>}
          {all.map((c, idx) => (
            <li key={c.id} role="option" aria-selected={idx === i} onMouseMove={() => setI(idx)} onClick={() => run(c)}
              className={cx('flex h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-[14.5px]', idx === i ? 'bg-primary/10 text-text' : 'text-muted')}>
              <span className="text-faint">{c.icon}</span><span className="text-text">{c.label}</span>
              {c.hint && <span className="ml-auto text-[12.5px] text-faint">{c.hint}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
