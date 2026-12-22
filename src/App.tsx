import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './components/layout/Shell'
import { useTheme } from './hooks/useTheme'
import { useStore } from './store/useStore'

const Landing = lazy(() => import('./pages/Landing'))
const Overview = lazy(() => import('./pages/Overview'))
const Transactions = lazy(() => import('./pages/Transactions'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Goals = lazy(() => import('./pages/Goals'))
const Recurring = lazy(() => import('./pages/Recurring'))
const Forecast = lazy(() => import('./pages/Forecast'))
const NetWorth = lazy(() => import('./pages/NetWorth'))
const Insights = lazy(() => import('./pages/Insights'))
const Import = lazy(() => import('./pages/Import'))
const Settings = lazy(() => import('./pages/Settings'))
const Portfolio = lazy(() => import('./pages/Portfolio'))
const Markets = lazy(() => import('./pages/Markets'))
const SymbolPage = lazy(() => import('./pages/Symbol'))
const News = lazy(() => import('./pages/News'))

const Fallback = () => <div className="grid h-[50vh] place-items-center text-faint">Loading…</div>

export default function App() {
  const init = useStore((s) => s.init)
  const ready = useStore((s) => s.ready)
  useEffect(() => {
    void init().then(async () => {
      // `?demo` opens the app with sample data; `?theme=dark|light` forces a theme. Handy for links and screenshots.
      const q = new URLSearchParams(location.search)
      const st = useStore.getState()
      if (q.has('demo') && !st.accounts.length) await st.loadDemo()
      const t = q.get('theme')
      if (t === 'dark' || t === 'light') await st.setSettings({ theme: t })
    })
  }, [init])
  useTheme()
  if (!ready) return null
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="goals" element={<Goals />} />
          <Route path="recurring" element={<Recurring />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="networth" element={<NetWorth />} />
          <Route path="insights" element={<Insights />} />
          <Route path="import" element={<Import />} />
          <Route path="settings" element={<Settings />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="markets" element={<Markets />} />
          <Route path="markets/:symbol" element={<SymbolPage />} />
          <Route path="news" element={<News />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
