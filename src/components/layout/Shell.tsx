import { ArrowLeftRight, BarChart3, CalendarClock, CandlestickChart, Landmark, LayoutDashboard, LineChart, Menu, Moon, Newspaper, PiggyBank, Plus, Repeat, Search, Settings as Cog, Sun, Target, Upload, X } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/ui'
import { Logo } from '../art/Logo'
import { AddTransactionDialog } from '../AddTransaction'
import { Badge, Button, IconButton, Kbd, Toaster, cx } from '../ui'
import { CommandPalette } from './CommandPalette'
import { MarketEffects } from '../MarketEffects'

const NAV = [
  { section: null, items: [{ to: '/app', label: 'Overview', icon: LayoutDashboard, end: true }] },
  { section: 'Money', items: [
    { to: '/app/transactions', label: 'Transactions', icon: ArrowLeftRight },
    { to: '/app/budgets', label: 'Budgets', icon: PiggyBank },
    { to: '/app/recurring', label: 'Recurring', icon: Repeat },
    { to: '/app/forecast', label: 'Forecast', icon: CalendarClock },
    { to: '/app/insights', label: 'Insights', icon: BarChart3 },
  ] },
  { section: 'Wealth', items: [
    { to: '/app/portfolio', label: 'Portfolio', icon: LineChart },
    { to: '/app/networth', label: 'Net worth', icon: Landmark },
    { to: '/app/goals', label: 'Goals', icon: Target },
  ] },
  { section: 'Markets', items: [
    { to: '/app/markets', label: 'Markets', icon: CandlestickChart },
    { to: '/app/news', label: 'News', icon: Newspaper },
  ] },
] as const

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const demo = useStore((s) => s.settings.demo)
  const theme = useStore((s) => s.settings.theme)
  const setSettings = useStore((s) => s.setSettings)
  const setPalette = useUI((s) => s.setPalette)
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const link = ({ isActive }: { isActive: boolean }): string =>
    cx('flex h-9 items-center gap-3 rounded-md px-3 text-[14.5px] font-[480] transition', isActive ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-[#b9c3ff]' : 'text-muted hover:bg-primary/6 hover:text-text dark:hover:bg-white/6')
  return (
    <div className="flex h-full flex-col px-3 py-4">
      <NavLink to="/" className="mb-5 px-2" aria-label="Finio home"><Logo /></NavLink>
      <button onClick={() => { setPalette(true); onNavigate?.() }} className="mb-3 flex h-10 items-center gap-2 rounded-md border border-line-strong bg-card px-3 text-[14px] text-faint transition hover:border-primary/40">
        <Search size={15} /> Search <span className="ml-auto flex gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
      </button>
      <nav className="scroll-thin -mx-1 flex flex-col gap-0.5 overflow-y-auto px-1" aria-label="Main">
        {NAV.map((g) => (
          <div key={g.section ?? 'home'} className="flex flex-col gap-0.5">
            {g.section && <p className="mb-1 mt-4 px-3 text-[11px] font-[560] uppercase tracking-[0.08em] text-faint">{g.section}</p>}
            {g.items.map(({ to, label, icon: I, ...r }) => (
              <NavLink key={to} to={to} end={'end' in r} className={link} onClick={onNavigate}><I size={18} strokeWidth={1.8} />{label}</NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 pt-4">
        {demo && <Badge tone="warn" className="mx-3 mb-2 self-start">Sample data</Badge>}
        <NavLink to="/app/import" className={link} onClick={onNavigate}><Upload size={18} strokeWidth={1.8} />Import</NavLink>
        <NavLink to="/app/settings" className={link} onClick={onNavigate}><Cog size={18} strokeWidth={1.8} />Settings</NavLink>
        <button className="flex h-10 items-center gap-3 rounded-md px-3 text-[14.5px] text-muted transition hover:bg-primary/6 hover:text-text dark:hover:bg-white/6" onClick={() => void setSettings({ theme: dark ? 'light' : 'dark' })}>
          {dark ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}{dark ? 'Light mode' : 'Dark mode'}
        </button>
      </div>
    </div>
  )
}

export function Shell() {
  const nav = useUI((s) => s.nav)
  const setNav = useUI((s) => s.setNav)
  const setPalette = useUI((s) => s.setPalette)
  const setAddTx = useUI((s) => s.setAddTx)
  const loc = useLocation()

  useEffect(() => { setNav(false); window.scrollTo(0, 0) }, [loc.pathname, setNav])
  useEffect(() => {
    const on = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [setPalette])

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line bg-card-tint lg:block"><SideNav /></aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur lg:hidden">
        <IconButton label="Open menu" onClick={() => setNav(true)}><Menu size={20} /></IconButton>
        <Logo size={24} className="ml-1" />
        <div className="ml-auto flex items-center gap-1">
          <IconButton label="Search" onClick={() => setPalette(true)}><Search size={18} /></IconButton>
          <IconButton label="Add transaction" onClick={() => setAddTx(true)}><Plus size={20} /></IconButton>
        </div>
      </header>

      {nav && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-night/50 backdrop-blur-[2px]" onClick={() => setNav(false)} />
          <div className="absolute inset-y-0 left-0 w-[272px] bg-card shadow-float" style={{ animation: 'rise .2s ease-out both' }}>
            <div className="absolute right-2 top-2"><IconButton label="Close menu" onClick={() => setNav(false)}><X size={18} /></IconButton></div>
            <SideNav onNavigate={() => setNav(false)} />
          </div>
        </div>
      )}

      <main className="lg:pl-[248px]">
        <div className="mx-auto max-w-[1180px] px-4 pb-24 pt-6 sm:px-8 lg:pt-9">
          <Outlet />
        </div>
      </main>

      <div className={cx('fixed bottom-5 right-5 z-20 hidden', !/^\/app\/(portfolio|markets|news)/.test(loc.pathname) && 'lg:block')}>
        <Button variant="primary" size="lg" className="shadow-float" onClick={() => setAddTx(true)}><Plus size={18} />Add transaction</Button>
      </div>
      <CommandPalette />
      <MarketEffects />
      <AddTransactionDialog />
      <Toaster />
    </div>
  )
}
