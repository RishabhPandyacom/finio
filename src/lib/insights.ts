import { addMonthKey, diffDays, formatDate, formatMonth, monthEnd, monthStart } from './dates'
import { findAnomalies, findDuplicates, inRange, movers, totals, type CatMap } from './analytics'
import { budgetRows } from './budgets'
import type { Forecast } from './forecast'
import { goalProgress } from './goals'
import { money, percent, type Fmt } from './money'
import type { Recurring } from './recurring'
import { UNCATEGORISED } from './categories'
import type { Budget, Goal, Transaction } from './types'

export interface Insight {
  id: string
  tone: 'pos' | 'warn' | 'neg' | 'info'
  title: string
  body: string
  /** Route to open for more detail. */
  to?: string
}

export interface InsightInput {
  txs: readonly Transaction[]
  cats: CatMap
  recurring: readonly Recurring[]
  budgets: readonly Budget[]
  goals: readonly Goal[]
  forecast: Forecast | null
  anchor: string
  month: string
  firstMonth: string
  fmt: Fmt
}

const catName = (cats: CatMap, id: string): string => cats.get(id)?.name ?? 'Other'

export function buildInsights(i: InsightInput): Insight[] {
  const { txs, cats, anchor, month, fmt } = i
  const m = (c: number): string => money(c, fmt, { cents: false })
  const out: Insight[] = []
  const prevKey = addMonthKey(month, -1)
  const day = Number(anchor.slice(8, 10))
  const cur = inRange(txs, monthStart(month), anchor)
  const prevSame = inRange(txs, monthStart(prevKey), `${prevKey}-${String(Math.min(day, Number(monthEnd(prevKey).slice(8, 10)))).padStart(2, '0')}`)
  const prevFull = inRange(txs, monthStart(prevKey), monthEnd(prevKey))
  const tc = totals(cur, cats), tp = totals(prevSame, cats)

  // 1. Pace against last month, like for like.
  if (prevSame.length > 5 && tp.spend > 0 && day >= 5) {
    const d = (tc.spend - tp.spend) / tp.spend
    if (Math.abs(d) >= 0.08) {
      out.push({
        id: 'pace', tone: d > 0 ? 'warn' : 'pos', to: '/app/insights',
        title: d > 0 ? `Spending is ${percent(d)} ahead of last month` : `Spending is ${percent(-d)} behind last month`,
        body: `${m(tc.spend)} so far this month, against ${m(tp.spend)} by the same day in ${formatMonth(prevKey, fmt.locale, 'long')}.`,
      })
    }
  }

  // 2. Biggest category mover over a full previous month.
  if (prevFull.length > 5 && day >= 10) {
    const mv = movers(cur, prevSame, cats).find((x) => x.previous > 0 && Math.abs(x.delta) >= 4000 && Math.abs(x.pct) >= 0.3)
    if (mv) {
      out.push({
        id: `mover-${mv.categoryId}`, tone: mv.delta > 0 ? 'warn' : 'pos', to: '/app/insights',
        title: `${catName(cats, mv.categoryId)} is ${mv.delta > 0 ? 'up' : 'down'} ${percent(Math.abs(mv.pct))}`,
        body: `${m(mv.current)} this month versus ${m(mv.previous)} at this point last month.`,
      })
    }
  }

  // 3. Forecast shortfall.
  if (i.forecast?.shortfallDate) {
    out.push({ id: 'shortfall', tone: 'neg', to: '/app/forecast', title: 'Your cash may run short', body: `At the current pace your checking balance dips below zero around ${formatDate(i.forecast.shortfallDate, fmt.locale)}. Open the forecast to see which bills land first.` })
  }

  // 4. Budgets.
  const rows = budgetRows(i.budgets, txs, cats, month, anchor, i.firstMonth)
  const over = rows.filter((r) => r.state === 'over')
  const watch = rows.filter((r) => r.state === 'watch' && r.projected !== null && r.projected > r.limit)
  if (over.length) out.push({ id: 'over', tone: 'neg', to: '/app/budgets', title: `${over.length === 1 ? catName(cats, over[0]!.budget.categoryId) : `${over.length} budgets`} over the limit`, body: over.map((r) => `${catName(cats, r.budget.categoryId)} is ${m(r.spent - r.limit)} over`).join('; ') + '.' })
  else if (watch.length) out.push({ id: 'watch', tone: 'warn', to: '/app/budgets', title: `${catName(cats, watch[0]!.budget.categoryId)} is on track to overshoot`, body: `Projected ${m(watch[0]!.projected!)} against a ${m(watch[0]!.limit)} limit.` })

  // 5. Subscriptions.
  const subs = i.recurring.filter((r) => r.direction === 'out' && r.categoryId === 'subscriptions' && r.status === 'active')
  const hikes = i.recurring.filter((r) => r.priceChange && r.priceChange.pct > 0 && r.status === 'active' && r.direction === 'out')
  if (hikes.length) {
    const h = hikes[0]!
    out.push({ id: `hike-${h.id}`, tone: 'warn', to: '/app/recurring', title: `${h.merchant} raised its price ${percent(h.priceChange!.pct)}`, body: `Now ${money(h.priceChange!.to, fmt)} per ${h.cadence === 'yearly' ? 'year' : 'month'}, up from ${money(h.priceChange!.from, fmt)}.` })
  }
  const lapsed = i.recurring.filter((r) => r.direction === 'out' && r.status === 'lapsed' && diffDays(anchor, r.lastDate) < 220)
  if (lapsed.length) out.push({ id: 'lapsed', tone: 'pos', to: '/app/recurring', title: `${lapsed[0]!.merchant} looks cancelled`, body: `No charge since ${formatDate(lapsed[0]!.lastDate, fmt.locale)}. That is about ${m(lapsed[0]!.annual)} a year you are no longer spending.` })
  if (subs.length >= 3) {
    const tot = subs.reduce((a, r) => a + r.monthly, 0)
    out.push({ id: 'subs', tone: 'info', to: '/app/recurring', title: `${subs.length} subscriptions cost ${m(tot)} a month`, body: `That is ${m(tot * 12)} a year. The largest is ${subs[0]!.merchant} at ${money(Math.abs(subs[0]!.amount), fmt)}.` })
  }

  // 6. Unusual charges and double charges.
  const recent = inRange(txs, monthStart(prevKey), anchor)
  const hist = txs.filter((t) => t.date < monthStart(prevKey))
  const an = findAnomalies(recent, hist, cats)[0]
  if (an) out.push({ id: `anom-${an.tx.id}`, tone: 'info', to: '/app/transactions', title: `Unusual charge at ${an.tx.merchant}`, body: `${money(-an.tx.amount, fmt)} on ${formatDate(an.tx.date, fmt.locale)}, about ${Math.round(an.ratio)}× what ${catName(cats, an.tx.categoryId).toLowerCase()} usually costs.` })
  const dup = findDuplicates(recent)[0]
  if (dup) out.push({ id: `dup-${dup[1].id}`, tone: 'warn', to: '/app/transactions', title: `Possible double charge at ${dup[1].merchant}`, body: `${money(-dup[1].amount, fmt)} appears twice, on ${formatDate(dup[0].date, fmt.locale)} and ${formatDate(dup[1].date, fmt.locale)}.` })

  // 7. Goals.
  const behind = i.goals.map((g) => ({ g, p: goalProgress(g, anchor) })).find((x) => x.p.state === 'behind')
  if (behind) out.push({ id: `goal-${behind.g.id}`, tone: 'warn', to: '/app/goals', title: `${behind.g.name} is behind schedule`, body: `Saving ${m(behind.p.neededPerMonth ?? 0)} a month would still hit the deadline. You are saving ${m(behind.p.pace)}.` })

  // 8. Savings rate, using the last full month.
  const last = totals(prevFull, cats)
  if (last.income > 0 && prevFull.length > 5) {
    out.push({ id: 'rate', tone: last.savingsRate >= 0.2 ? 'pos' : last.savingsRate >= 0 ? 'info' : 'warn', to: '/app/insights', title: `You saved ${percent(Math.max(0, last.savingsRate))} of income in ${formatMonth(prevKey, fmt.locale, 'long')}`, body: last.net >= 0 ? `${m(last.net)} left after ${m(last.spend)} of spending.` : `Spending exceeded income by ${m(-last.net)}.` })
  }

  // 9. Clean-up nudge.
  const unc = txs.filter((t) => t.categoryId === UNCATEGORISED && !t.locked).length
  if (unc >= 10) out.push({ id: 'uncat', tone: 'info', to: '/app/transactions?cat=other', title: `${unc} transactions need a category`, body: 'Sort a few by hand and Finio learns the rule for the rest.' })

  return out
}
