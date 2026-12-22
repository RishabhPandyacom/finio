import { RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { displaySymbol, NewsList } from '../components/market'
import { PageHead } from '../components/PageHead'
import { Button, Card, cx } from '../components/ui'
import { useQuotes } from '../hooks/useMarket'
import { fetchNews, type NewsItem } from '../lib/market/api'
import { buildHoldings } from '../lib/portfolio'
import { useStore } from '../store/useStore'
import { useHomeMarket } from '../hooks/useMarket'

type Feed = 'you' | 'markets' | string

export default function News() {
  const trades = useStore((s) => s.trades)
  const watchlist = useStore((s) => s.watchlist)
  const enabled = useStore((s) => s.settings.liveMarkets)
  const held = useMemo(() => buildHoldings(trades).filter((h) => h.quantity > 0).sort((a, b) => b.cost - a.cost).map((h) => h.symbol), [trades])
  const mine = useMemo(() => [...new Set([...held, ...watchlist.map((w) => w.id)])], [held, watchlist])
  const home = useHomeMarket()
  const [feed, setFeed] = useState<Feed>(mine.length ? 'you' : 'markets')
  const [items, setItems] = useState<NewsItem[]>([])
  const [busy, setBusy] = useState(true)
  const [err, setErr] = useState<string>()
  const [nonce, setNonce] = useState(0)
  const quotes = useQuotes(mine)

  useEffect(() => {
    setBusy(true); setErr(undefined)
    if (!enabled) { setItems([]); setBusy(false); setErr('Live data is off. Turn it on in Settings to read the news here.'); return }
    const ctl = new AbortController()
    const symbols = feed === 'you' ? mine.slice(0, 12) : feed === 'markets' || feed === 'world' ? [] : [feed]
    fetchNews(symbols, ctl.signal, feed === 'world' ? 'WORLD' : home.id).then(setItems).catch((e: Error) => { if (e.name !== 'AbortError') setErr(e.message) }).finally(() => setBusy(false))
    return () => ctl.abort()
  }, [feed, mine, enabled, nonce, home.id])

  const chips: { id: Feed; label: string }[] = [...(mine.length ? [{ id: 'you', label: 'For you' }] : []), { id: 'markets', label: `${home.flag} ${home.country}` }, { id: 'world', label: '🌐 World' }, ...mine.slice(0, 14).map((s) => ({ id: s, label: displaySymbol(s) }))]

  return (
    <>
      <PageHead title="News" sub={mine.length ? 'Headlines about what you own and watch, newest first.' : `Business headlines from ${home.country} and around the world. Add holdings or a watchlist for a personal feed.`}
        right={<Button onClick={() => setNonce((n) => n + 1)} disabled={busy}><RefreshCw size={15} className={cx(busy && 'animate-spin')} />Refresh</Button>} />
      <div className="scroll-thin -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
        {chips.map((c) => (
          <button key={c.id} role="tab" aria-selected={feed === c.id} onClick={() => setFeed(c.id)}
            className={cx('h-8 shrink-0 rounded-pill px-3.5 text-[13.5px] font-[500] transition', feed === c.id ? 'bg-primary text-on-primary' : 'bg-card text-muted ring-1 ring-line hover:text-text')}>{c.label}</button>
        ))}
      </div>
      <Card className="overflow-hidden"><NewsList items={items} loading={busy} error={err} quotes={quotes} /></Card>
      <p className="mt-5 text-center text-[12px] text-faint">Headlines link to their publishers. Finio only asks for news by ticker symbol and keeps no reading history.</p>
    </>
  )
}
