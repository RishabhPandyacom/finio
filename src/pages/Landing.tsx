import { ArrowRight, BarChart3, Bell, CalendarClock, CandlestickChart, Check, FileUp, Globe, Landmark, LineChart, Lock, Newspaper, PiggyBank, Repeat, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CashStack, Coin, Note } from '../art/Art'
import { LogoMark } from '../components/art/Logo'
import { AreaChart } from '../components/charts/charts'
import { Button, Eyebrow, cx } from '../components/ui'
import { Change, LivePrice, nameOf, NewsList, QuoteRow } from '../components/market'
import { useQuotes } from '../hooks/useMarket'
import { useReveal } from '../hooks/useReveal'
import { EXCHANGE, sessionOf } from '../lib/market/exchanges'
import { fetchNews, type NewsItem } from '../lib/market/api'
import { catMapOf, monthlySeries, totals } from '../lib/analytics'
import { addMonthKey, formatDate, monthKey, today } from '../lib/dates'
import { generateDemo } from '../lib/demo'
import { forecast } from '../lib/forecast'
import { money } from '../lib/money'
import { accountBalance } from '../lib/networth'
import { detectRecurring } from '../lib/recurring'
import { useStore } from '../store/useStore'

const FAQ = [
  ['Where is my data stored?', 'In your browser, in IndexedDB on this device. Finio has no server, no account system and no analytics. You can export an encrypted backup or erase everything from Settings.'],
  ['Does it connect to my bank or broker?', 'No, and that is deliberate. You export a statement or an activity file and drop it in. There are no credentials to share and nothing to revoke.'],
  ['Where do prices and news come from?', 'Public market data, fetched through a small relay that only ever sees ticker symbols, never your holdings or balances. Stock prices can be delayed up to 15 minutes; crypto streams live. You can turn live data off entirely in Settings.'],
  ['Is this investment advice?', 'No. Finio shows you your own numbers and the market’s. It never tells you what to buy or sell.'],
  ['What happens if I clear my browser data?', 'Your Finio data goes with it, the same as any local app. Download a backup occasionally. Restoring takes one click.'],
  ['Which banks and formats work?', 'Anything that exports CSV, OFX, QFX or QIF. Column names, date order, separate debit and credit columns, and card statements with flipped signs are all detected.'],
  ['Is it really free?', 'Yes. Finio is open source under the MIT licence. Read the code, run it yourself or fork it.'],
  ['Which countries, currencies and markets work?', 'All of them that matter to your money. Pick from 41 home currencies and 29 number formats, follow 24 stock exchanges from New York to Sydney, and hold shares in any currency; Finio converts everything to yours at live rates.'],
]



const TAPE = ['^GSPC', '^FTSE', '^GDAXI', '^N225', '^HSI', '^NSEI', '^AXJO', '^GSPTSE', '^BVSP', '^STOXX50E', 'BTC-USD', 'ETH-USD', 'EURUSD=X', 'GC=F']
const BOARD = ['NVDA', '7203.T', 'SHEL.L', 'RELIANCE.NS', 'BTC-USD']
const CLOCK = ['US', 'BR', 'GB', 'DE', 'CH', 'ZA', 'SA', 'IN', 'HK', 'JP', 'KR', 'AU']
const MONEY: [string, string][] = [['USD', 'en-US'], ['EUR', 'de-DE'], ['GBP', 'en-GB'], ['JPY', 'ja-JP'], ['INR', 'en-IN'], ['BRL', 'pt-BR'], ['CHF', 'de-CH'], ['SEK', 'sv-SE'], ['AUD', 'en-AU'], ['KRW', 'ko-KR'], ['ZAR', 'en-ZA'], ['CAD', 'fr-CA'], ['CNY', 'zh-CN'], ['MXN', 'es-MX'], ['SGD', 'en-SG'], ['AED', 'en-AE']]
const WATCH = [...new Set([...TAPE, ...BOARD, 'NVDA', ...CLOCK.map((id) => EXCHANGE[id]!.indices[0]!)])]

const FEATURES = [
  { icon: FileUp, title: 'Reads any statement', body: 'Drop a CSV, OFX, QFX or QIF from any bank. Finio finds the columns, the date format and which way the signs run, then skips what you already imported.' },
  { icon: Sparkles, title: 'Categorises on its own', body: 'Hundreds of merchants recognised out of the box. Fix one and Finio writes the rule, then applies it to every past and future match.' },
  { icon: Repeat, title: 'Finds what repeats', body: 'Subscriptions, rent, bills and paychecks surface by their rhythm. Price hikes and cancelled plans are flagged without any setup.' },
  { icon: CalendarClock, title: 'Forecasts your cash', body: 'See your balance 30, 60 or 90 days out, with a safe-to-spend figure. Pause a bill or trim spending and watch the line move.' },
  { icon: PiggyBank, title: 'Budgets that keep pace', body: 'Monthly limits with rollover and a pace marker, so you see an overshoot coming a week before it lands.' },
  { icon: Target, title: 'Goals with a date', body: 'Set a target and a deadline. Finio compares your real pace with what is needed and tells you when you will get there.' },
  { icon: Landmark, title: 'True net worth', body: 'Accounts, a car, a pension, a student loan. Everything you own minus everything you owe, month by month.' },
  { icon: LineChart, title: 'Your portfolio, live', body: 'Stocks, ETFs, funds and crypto from 24 exchanges, each in its own currency and converted to yours, with gains and dividends worked out.' },
  { icon: CandlestickChart, title: 'Every major market', body: 'New York to Tokyo, London to Mumbai: indices, hours and open or closed status for 24 exchanges, plus crypto, currencies and commodities.' },
  { icon: Newspaper, title: 'News that is yours', body: 'Headlines about exactly what you hold and watch, plus business news from your country and the world.' },
  { icon: Bell, title: 'Price alerts', body: 'Pick a level for any stock or coin. Finio tells you when it crosses, even from a background tab.' },
  { icon: BarChart3, title: 'Insights, not charts', body: 'Spending pace against last month, category movers, double charges and unusual purchases, in plain sentences.' },
]

export default function Landing() {
  useReveal()
  const nav = useNavigate()
  const loadDemo = useStore((s) => s.loadDemo)
  const hasData = useStore((s) => s.accounts.length > 0)
  const tryDemo = async (): Promise<void> => { if (!hasData) await loadDemo(); nav('/app') }
  const demo = useMemo(() => {
    const asOf = today()
    const d = generateDemo(asOf)
    const cats = catMapOf(d.categories)
    const rec = detectRecurring(d.transactions, cats, asOf)
    const balance = d.accounts.filter((a) => a.type !== 'savings').reduce((a, acc) => a + accountBalance(acc, d.transactions, asOf), 0)
    const f = forecast({ balance, asOf, horizon: 60, recurring: rec, history: d.transactions, cats, buffer: d.settings.buffer })
    const month = monthKey(asOf)
    const series = monthlySeries(d.transactions, cats, addMonthKey(month, -5), addMonthKey(month, -1))
    return { f, rec, series, last: totals(d.transactions.filter((t) => monthKey(t.date) === addMonthKey(month, -1)), cats) }
  }, [])
  const usd = (c: number): string => money(c, { currency: 'USD', locale: 'en-US' }, { cents: false })
  const live = useStore((st) => st.settings.liveMarkets)
  const tq = useQuotes(live ? WATCH : [])
  const tapeReady = TAPE.filter((t) => tq[t]).length >= 6
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const [news, setNews] = useState<NewsItem[]>([])
  useEffect(() => {
    if (!live) return
    const ctl = new AbortController()
    fetchNews(['NVDA', '7203.T', 'SHEL.L'], ctl.signal).then((n) => setNews(n.slice(0, 3))).catch(() => {})
    return () => ctl.abort()
  }, [live])

  return (
    <div className="overflow-x-clip bg-bg text-text">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-6 px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Finio"><LogoMark size={30} /><span className="display text-[27px]">Finio</span></Link>
          <nav className="ml-6 hidden gap-1 md:flex" aria-label="Sections">
            {[['Features', '#features'], ['How it works', '#how'], ['Privacy', '#privacy'], ['FAQ', '#faq']].map(([l, h]) => <a key={h} href={h} className="rounded-pill px-3.5 py-1.5 text-[14.5px] text-muted transition hover:bg-primary/8 hover:text-text">{l}</a>)}
          </nav>
          <div className="ml-auto"><Button variant="primary" onClick={() => nav('/app')}>{hasData ? 'Open app' : 'Get started'}</Button></div>
        </div>
      </header>

      <div className={cx('group overflow-hidden border-b border-line bg-card/70 transition-[height] duration-500', tapeReady ? 'h-10' : 'h-0')} aria-label="Live market prices">
        <div className="flex w-max items-center group-hover:[animation-play-state:paused]" style={{ animation: 'ticker 60s linear infinite' }}>
          {[0, 1].map((k) => (
            <div key={k} className="flex items-center" aria-hidden={k === 1}>
              {TAPE.map((t) => tq[t] && (
                <Link key={t} to={`/app/markets/${encodeURIComponent(t)}`} tabIndex={k === 1 ? -1 : undefined} className="flex h-10 items-center gap-2 border-r border-line px-5 text-[13px] hover:bg-subtle/70">
                  <b className="font-[560]">{nameOf(t, tq[t]).replace(' Inc.', '').replace(' Corporation', '')}</b>
                  <LivePrice symbol={t} quote={tq[t]} className="text-muted" />
                  <Change pct={tq[t]!.changePct} className="text-[12.5px]" />
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>

      <section className="relative">
        <div className="bg-grid bg-grid-fade pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-[1180px] items-center gap-6 px-5 pb-16 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-pill border border-line-strong bg-card px-3.5 py-1.5 text-[13px] font-[500] text-muted" style={{ animation: 'rise .7s both' }}><Lock size={13} className="text-primary" />Private by design. Runs entirely in your browser.</p>
            <h1 className="mt-6 text-[44px] font-[480] leading-[1.04] tracking-[-0.025em] sm:text-[60px] lg:text-[68px]" style={{ animation: 'rise .8s .08s both' }}>Your money,<br />finally <span className="text-primary">legible</span>.</h1>
            <p className="mt-6 max-w-[520px] text-[18px] leading-[1.5] text-muted" style={{ animation: 'rise .8s .16s both' }}>Spending, investments and the world’s markets in one private place. Drop in a bank statement or a broker export: Finio sorts it, values your portfolio at live prices on any major exchange, forecasts your cash and tells you what is safe to spend. Any currency. No account, no bank login.</p>
            <div className="mt-8 flex flex-wrap gap-3" style={{ animation: 'rise .8s .24s both' }}>
              <Button variant="primary" size="lg" onClick={() => void tryDemo()}>Try it with sample data<ArrowRight size={17} /></Button>
              <Button size="lg" onClick={() => nav('/app/import')}><FileUp size={17} />Import a statement</Button>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-muted" style={{ animation: 'rise .8s .32s both' }}>
              {['No sign-up', 'Nothing uploaded', '41 currencies, 24 exchanges', 'Open source (MIT)'].map((t) => <li key={t} className="flex items-center gap-1.5"><Check size={14} className="text-pos" />{t}</li>)}
            </ul>
          </div>
          <div className="relative mx-auto mt-14 w-full max-w-[520px] lg:mt-0 lg:max-w-none" aria-hidden>
            <CashStack className="mx-auto w-[88%] drop-shadow-[0_30px_40px_rgba(23,53,40,0.18)]" style={{ animation: 'rise 1s .2s both' }} />
            {[
              { l: '4%', t: '8%', s: 64, d: 0.5, b: 5.2 }, { l: '86%', t: '14%', s: 52, d: 0.8, b: 6.1 }, { l: '78%', t: '58%', s: 72, d: 1.1, b: 5.6 },
              { l: '6%', t: '66%', s: 56, d: 1.3, b: 6.6 }, { l: '44%', t: '-2%', s: 40, d: 0.65, b: 7 }, { l: '30%', t: '86%', s: 44, d: 1.5, b: 5.9 },
            ].map((c, i) => (
              <div key={i} className="absolute" style={{ left: c.l, top: c.t, width: c.s, animation: `drop 1.1s ${c.d}s cubic-bezier(.3,.9,.4,1) both` }}>
                <div style={{ animation: `bob ${c.b}s ${c.d + 1}s ease-in-out infinite` }}><div style={{ animation: `spin-y ${9 + i}s linear infinite`, transformStyle: 'preserve-3d' }}><Coin /></div></div>
              </div>
            ))}
            <div className="absolute -bottom-2 left-0 w-[250px] rounded-lg border border-line bg-card p-4 shadow-float sm:left-[-4%]" style={{ animation: 'rise .9s .9s both' }}>
              <p className="text-[12.5px] text-muted">Safe to spend</p>
              <p className="num mt-1 text-[28px] font-[500] leading-none tracking-[-0.02em]">{usd(demo.f.safePerDay)}<span className="text-[14px] font-[400] text-faint"> / day</span></p>
              <p className="mt-2 text-[12px] text-faint">After rent, bills and a $500 buffer</p>
            </div>
            <div className="absolute right-0 top-[38%] hidden w-[210px] rounded-lg border border-line bg-card p-4 shadow-float sm:block" style={{ animation: 'rise .9s 1.1s both' }}>
              <p className="flex items-center gap-1.5 text-[12.5px] text-warn"><Repeat size={13} />Price went up</p>
              <p className="mt-1 text-[14.5px] font-[520]">Netflix, +16%</p>
              <p className="num text-[12px] text-faint">$15.49 → $17.99 a month</p>
            </div>
          </div>
        </div>
      </section>

      <section className="relative border-y border-line bg-card-tint py-20">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
          <div className="reveal mx-auto max-w-2xl text-center">
            <Eyebrow>The real engine</Eyebrow>
            <h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">This chart was computed in your browser, just now.</h2>
            <p className="mt-4 text-[17px] text-muted">Finio generated a year of sample transactions, found the recurring bills and projected the next 60 days. Your own data goes through the same code.</p>
          </div>
          <div className="reveal mt-12 overflow-hidden rounded-xl border border-line bg-card shadow-float">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3"><span className="size-2.5 rounded-full bg-neg/60" /><span className="size-2.5 rounded-full bg-warn/60" /><span className="size-2.5 rounded-full bg-pos/60" /><span className="ml-3 text-[12.5px] text-faint">finio / forecast</span></div>
            <div className="grid gap-px bg-line md:grid-cols-[1fr_300px]">
              <div className="bg-card p-5">
                <p className="text-[13px] text-muted">Projected spendable cash</p>
                <p className="num text-[30px] font-[480] tracking-[-0.02em]">{usd(demo.f.endBalance)} <span className="text-[14px] font-[400] text-faint">in 60 days</span></p>
                <AreaChart data={demo.f.days.map((x) => ({ x: x.date, y: x.balance, low: x.low, high: x.high }))} fmt={(v) => usd(v).replace(/,000$/, 'k')} label={(x) => formatDate(x, 'en-US', 'short')} height={260} />
              </div>
              <div className="bg-card p-5">
                <p className="text-[13px] font-[520] text-muted">Found automatically</p>
                <ul className="mt-3 divide-y divide-line">
                  {demo.rec.filter((r) => r.direction === 'out' && r.status === 'active').slice(0, 6).map((r) => (
                    <li key={r.id} className="flex items-center justify-between py-2.5 text-[14px]"><span className="truncate pr-3">{r.merchant}</span><span className="num text-muted">{usd(Math.abs(r.amount))}<span className="text-faint">/{r.cadence === 'yearly' ? 'yr' : 'mo'}</span></span></li>
                  ))}
                </ul>
                <p className="mt-3 text-[12.5px] text-faint">Saved {usd(demo.last.net)} last month, a {Math.round(demo.last.savingsRate * 100)}% savings rate.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1180px] items-center gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="reveal">
          <Eyebrow>Markets, built in</Eyebrow>
          <h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">Your spending and your investments, side by side.</h2>
          <p className="mt-4 text-[17px] text-muted">Most apps make you pick between a budget and a brokerage view. Finio puts your cash, your portfolio and the market in one place, so net worth finally means everything.</p>
          <ul className="mt-7 grid gap-3 text-[15px]">
            {['Live prices from New York, London, Frankfurt, Tokyo, Hong Kong, Mumbai, Sydney and 17 more exchanges', 'Holdings in any currency, converted to yours, with cost basis, gains and dividends worked out', 'Import trades from your broker’s export: Robinhood, Fidelity, Schwab, Coinbase and most others', 'Headlines filtered to what you own, and alerts when a price crosses your line'].map((t) => (
              <li key={t} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-pos/14 text-pos"><Check size={12} strokeWidth={3} /></span><span className="text-muted">{t}</span></li>
            ))}
          </ul>
          <Button variant="primary" size="lg" className="mt-8" onClick={() => nav('/app/markets')}>Open markets<ArrowRight size={17} /></Button>
        </div>
        <div className="reveal relative grid gap-4 sm:grid-cols-[1fr_1fr]" style={{ transitionDelay: '100ms' }}>
          <div className="relative overflow-hidden rounded-xl border border-line bg-card pb-2 shadow-float">
            <p className="flex items-center justify-between px-5 pb-2 pt-4 text-[13px] font-[540]">Watchlist<span className="inline-flex items-center gap-1.5 text-[12px] font-[500] text-faint"><span className="live-dot size-1.5 rounded-full bg-pos" />Live</span></p>
            <div className="divide-y divide-line">{BOARD.map((sym) => <QuoteRow key={sym} symbol={sym} quote={tq[sym]} />)}</div>
          </div>
          <div className="relative overflow-hidden rounded-xl border border-line bg-card shadow-float sm:mt-14">
            <p className="px-5 pb-1 pt-4 text-[13px] font-[540]">For you</p>
            <NewsList items={news} loading={live && !news.length} compact quotes={tq} empty={<p className="px-5 py-8 text-[13.5px] text-faint">Headlines about what you hold appear here.</p>} />
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden border-y border-line bg-card-tint py-24">
        <div className="bg-grid bg-grid-fade pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-[1180px] px-5 sm:px-8">
          <div className="reveal mx-auto max-w-2xl text-center">
            <Eyebrow className="inline-flex items-center gap-1.5"><Globe size={13} />Made for wherever you are</Eyebrow>
            <h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">Every major market. Any currency.</h2>
            <p className="mt-4 text-[17px] text-muted">Follow 24 exchanges from New York to Sydney, hold shares wherever they list, and see it all in your own currency, written the way your country writes numbers.</p>
          </div>
          <div className="reveal mt-12 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {CLOCK.map((id) => {
              const e = EXCHANGE[id]!
              const sym = e.indices[0]!
              const q = tq[sym]
              const ss = sessionOf(e, new Date(clock), q?.session)
              return (
                <Link key={id} to={`/app/markets/${encodeURIComponent(sym)}`} className="group rounded-lg border border-line bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[14px] font-[560]"><span className="text-[18px] leading-none" aria-hidden>{e.flag}</span>{e.name}</span>
                    <span className={cx('inline-flex items-center gap-1 text-[11.5px] font-[540]', ss.session === 'open' ? 'text-pos' : 'text-faint')}><span className={cx('size-1.5 rounded-full', ss.session === 'open' ? 'live-dot bg-pos' : 'bg-faint')} />{ss.session === 'open' ? 'Open' : 'Closed'}</span>
                  </div>
                  <p className="mt-3 text-[12.5px] text-muted">{nameOf(sym, q)}</p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    {q ? <LivePrice symbol={sym} quote={q} currency={false} className="text-[17px] font-[520]" /> : <span className="skeleton inline-block h-5 w-20" />}
                    {q && <Change pct={q.changePct} className="text-[12.5px]" />}
                  </div>
                  <p className="num mt-2 text-[12px] text-faint">{ss.localTime} local · {e.currency}</p>
                </Link>
              )
            })}
          </div>
          <div className="reveal mt-10 flex flex-wrap justify-center gap-2" aria-label="The same amount in different currencies">
            {MONEY.map(([cur, loc]) => <span key={cur} className="num rounded-pill border border-line bg-card px-3.5 py-1.5 text-[13.5px] shadow-card">{new Intl.NumberFormat(loc, { style: 'currency', currency: cur }).format(1234567.89)}</span>)}
          </div>
          <p className="mt-4 text-center text-[12.5px] text-faint">One amount, sixteen of the 41 currencies Finio speaks.</p>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 py-24 sm:px-8">
        <div className="reveal max-w-2xl"><Eyebrow>Everything in one place</Eyebrow><h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">A money app that does the work.</h2><p className="mt-4 text-[17px] text-muted">Most budgeting tools make you do the bookkeeping. Finio reads, sorts, spots and projects, and leaves you the decisions.</p></div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: I, title, body }, i) => (
            <div key={title} className="reveal rounded-lg border border-line bg-card p-6 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40" style={{ transitionDelay: `${(i % 4) * 60}ms` }}>
              <span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><I size={20} /></span>
              <h3 className="mt-5 text-[17px] font-[540] tracking-[-0.005em]">{title}</h3>
              <p className="mt-2 text-[14.5px] leading-[1.55] text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="relative scroll-mt-20 border-y border-line bg-card-tint py-24">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
          <div className="reveal mx-auto max-w-2xl text-center"><Eyebrow>How it works</Eyebrow><h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">From a file to a plan in a minute.</h2></div>
          <ol className="mt-14 grid gap-6 md:grid-cols-3">
            {[['Drop a statement', 'Export from your bank as CSV, OFX or QIF and drop it on Finio. Overlapping files are fine; only new rows are added.', FileUp], ['Finio reads it', 'Columns, dates and signs are detected. Merchants are cleaned, categorised and checked for repeats, transfers and double charges.', Sparkles], ['You see what is next', 'Safe-to-spend, a cash forecast, budgets and goals, all updated the moment you import. Add more months and it gets sharper.', CalendarClock]].map(([t, b, I], i) => {
              const Icon = I as typeof FileUp
              return (
                <li key={t as string} className="reveal rounded-lg border border-line bg-card p-7 shadow-card" style={{ transitionDelay: `${i * 90}ms` }}>
                  <div className="flex items-center justify-between"><span className="grid size-11 place-items-center rounded-full bg-primary text-on-primary"><Icon size={20} /></span><span className="num text-[44px] font-[300] leading-none text-line-strong">0{i + 1}</span></div>
                  <h3 className="mt-6 text-[19px] font-[540]">{t as string}</h3><p className="mt-2 text-[15px] leading-[1.55] text-muted">{b as string}</p>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      <section id="privacy" className="relative scroll-mt-20 overflow-hidden bg-night py-24 text-on-dark">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="reveal">
            <Eyebrow className="!text-periwinkle">Privacy</Eyebrow>
            <h2 className="mt-3 text-[34px] font-[480] leading-[1.1] tracking-[-0.015em] sm:text-[46px]">Your money never leaves your device.</h2>
            <p className="mt-5 max-w-xl text-[17px] leading-[1.55] text-fog">Financial data is the last thing that should sit on someone else’s server. So Finio does not have one.</p>
            <ul className="mt-8 grid gap-4">
              {[[Lock, 'Local-first storage', 'Everything lives in IndexedDB in your browser. Parsing, categorising and forecasting all run on your machine.'], [ShieldCheck, 'Encrypted backups', 'Export with a passphrase. AES-256-GCM, with a key derived using PBKDF2 and 310,000 iterations.'], [Landmark, 'Open source', 'MIT licensed. Read every line that touches your numbers, or run your own copy.']].map(([I, t, b]) => {
                const Icon = I as typeof Lock
                return <li key={t as string} className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-white/8 text-periwinkle"><Icon size={19} /></span><span><b className="block text-[16px] font-[540]">{t as string}</b><span className="text-[14.5px] leading-[1.55] text-fog">{b as string}</span></span></li>
              })}
            </ul>
          </div>
          <div className="reveal mx-auto w-full max-w-[460px] overflow-hidden rounded-xl border border-white/12 bg-white/[0.04] backdrop-blur" style={{ transitionDelay: '120ms' }}>
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 text-[13px]"><span className="font-[560] text-on-dark">What leaves your device</span><span className="text-slate">with live data on</span></div>
            {[['sent', 'Ticker symbols, to fetch prices', '^GSPC, BTC-USD'], ['sent', 'A country code, for local news', 'AU'], ['never', 'Your balances and transactions', ''], ['never', 'Your holdings and quantities', ''], ['never', 'Name, email or any account', 'there is none']].map(([k, label, ex], i) => (
              <div key={i} className="flex items-center gap-3.5 border-b border-white/8 px-5 py-3.5 last:border-b-0">
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-[600]', k === 'sent' ? 'bg-periwinkle/20 text-periwinkle' : 'bg-neg/20 text-[#ff9aa2]')}>{k === 'sent' ? '↑' : '×'}</span>
                <span className="flex-1 text-[14.5px] text-on-dark">{label}</span>
                <span className="text-[12px] text-slate">{ex || (k === 'never' ? 'never' : '')}</span>
              </div>
            ))}
            <p className="border-t border-white/10 px-5 py-3.5 text-[13px] leading-[1.5] text-fog">Turn live data off in Settings and even the first two rows stop. Finio then makes no network requests at all.</p>
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24 sm:px-8">
        <div className="reveal text-center"><Eyebrow>Questions</Eyebrow><h2 className="mt-3 text-[34px] font-[480] leading-[1.12] tracking-[-0.015em] sm:text-[42px]">Good things to ask.</h2></div>
        <div className="reveal mt-10 divide-y divide-line rounded-lg border border-line bg-card shadow-card">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16.5px] font-[520]">{q}<span className="grid size-6 shrink-0 place-items-center rounded-full bg-subtle text-muted transition group-open:rotate-45">+</span></summary>
              <p className="mt-3 text-[15px] leading-[1.6] text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="relative overflow-hidden border-t border-line bg-card-tint">
        <div className="bg-grid bg-grid-fade pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto flex max-w-[1180px] flex-col items-center gap-10 px-5 py-24 text-center sm:px-8">
          <Note className="reveal w-[min(420px,86vw)] rotate-[-3deg] drop-shadow-[0_24px_30px_rgba(23,53,40,0.2)]" />
          <div className="reveal"><h2 className="text-[34px] font-[480] leading-[1.1] tracking-[-0.015em] sm:text-[46px]">See where it all goes.</h2><p className="mx-auto mt-4 max-w-md text-[17px] text-muted">It takes a minute and costs nothing. Your data stays yours.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3"><Button variant="primary" size="lg" onClick={() => void tryDemo()}>Try it with sample data<ArrowRight size={17} /></Button><Button size="lg" onClick={() => nav('/app/import')}>Import a statement</Button></div></div>
        </div>
      </section>
      <footer className="bg-night text-fog">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13.5px] sm:px-8">
          <span className="flex items-center gap-2.5 text-on-dark"><LogoMark size={24} /><span className="display text-[24px]">Finio</span></span>
          <span>Made by Rishabh Pandya · MIT licence</span>
          <Link to="/app/markets" className="hover:text-on-dark">Open the app</Link>
        </div>
      </footer>
    </div>
  )
}
