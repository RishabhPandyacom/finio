import { useEffect, useMemo, useRef } from 'react'
import { useQuotes } from '../hooks/useMarket'
import { describeAlert, due } from '../lib/market/alerts'
import { buildHoldings } from '../lib/portfolio'
import { useMarket } from '../store/market'
import { useStore } from '../store/useStore'
import { fmtPrice, setPriceLocale } from './market'
import { toast } from './ui'

/**
 * App-wide market duties: honour the live-data setting, keep held and alerted symbols priced,
 * remember instrument names for offline use, and fire price alerts.
 */
export function MarketEffects() {
  const live = useStore((s) => s.settings.liveMarkets)
  const setEnabled = useMarket((s) => s.setEnabled)
  useEffect(() => setEnabled(live), [live, setEnabled])
  const locale = useStore((s) => s.settings.locale)
  useEffect(() => setPriceLocale(locale), [locale])

  const trades = useStore((s) => s.trades)
  const alerts = useStore((s) => s.alerts)
  const instruments = useStore((s) => s.instruments)
  const saveInstruments = useStore((s) => s.saveInstruments)
  const setTriggered = useStore((s) => s.setAlertTriggered)
  const symbols = useMemo(() => [...new Set([...buildHoldings(trades).filter((h) => h.quantity > 0).map((h) => h.symbol), ...alerts.filter((a) => !a.triggeredAt).map((a) => a.symbol)])], [trades, alerts])
  const quotes = useQuotes(symbols)

  // Learn names, kinds and currencies the first time a held symbol is priced.
  useEffect(() => {
    const known = new Set(instruments.filter((i) => i.name && i.name !== i.id).map((i) => i.id))
    const learn = symbols.map((s) => quotes[s]).filter((q) => q && !known.has(q.symbol)).map((q) => ({ id: q!.symbol, name: q!.name, kind: q!.kind, currency: q!.currency, exchange: q!.exchange }))
    if (learn.length) void saveInstruments(learn)
  }, [quotes, symbols, instruments, saveInstruments])

  const fired = useRef(new Set<string>())
  useEffect(() => {
    const prices = Object.fromEntries(symbols.map((s) => [s, quotes[s]?.price]))
    const hits = due(alerts, prices).filter((a) => !fired.current.has(a.id))
    if (!hits.length) return
    hits.forEach((a) => fired.current.add(a.id))
    void setTriggered(hits.map((a) => a.id), Date.now())
    for (const a of hits) {
      const text = describeAlert(a, (n) => fmtPrice(n, quotes[a.symbol]?.currency ?? 'USD'))
      toast(`Price alert: ${text}`, { ms: 9000 })
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try { new Notification('Finio price alert', { body: `${text}. Now ${fmtPrice(prices[a.symbol]!, quotes[a.symbol]?.currency ?? 'USD')}.`, icon: '/favicon.svg', tag: a.id }) } catch { /* not allowed here */ }
      }
    }
  }, [quotes, alerts, symbols, setTriggered])

  return null
}
