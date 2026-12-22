import { describe, expect, it } from 'vitest'
import { catMapOf, dataRange, findAnomalies, findDuplicates, monthlySeries, spendByCategory, topMerchants, totals } from '../src/lib/analytics'
import { budgetRows, suggestBudgets } from '../src/lib/budgets'
import { generateDemo } from '../src/lib/demo'
import { forecast } from '../src/lib/forecast'
import { goalProgress } from '../src/lib/goals'
import { accountBalance, netWorthSeries, position } from '../src/lib/networth'
import { detectRecurring } from '../src/lib/recurring'
import { addMonthKey, monthKey } from '../src/lib/dates'

const ASOF = '2026-03-18'
const d = generateDemo(ASOF)
const cats = catMapOf(d.categories)
const rec = detectRecurring(d.transactions, cats, ASOF)

describe('demo data', () => {
  it('is deterministic', () => {
    const again = generateDemo(ASOF)
    expect(again.transactions.map((t) => [t.date, t.amount, t.description])).toEqual(d.transactions.map((t) => [t.date, t.amount, t.description]))
  })
  it('spans about fifteen months and stays inside the as-of date', () => {
    const r = dataRange(d.transactions)!
    expect(r.to <= ASOF).toBe(true)
    expect(r.from <= '2025-02-05').toBe(true)
    expect(d.transactions.length).toBeGreaterThan(700)
  })
  it('marks account-to-account moves as transfers, not spending', () => {
    const t = d.transactions.filter((x) => x.categoryId === 'transfer')
    expect(t.length).toBeGreaterThan(20)
    expect(totals(t, cats).spend).toBe(0)
  })
})

describe('analytics', () => {
  const month = monthlySeries(d.transactions, cats, '2025-03', '2026-02')
  it('has income and spending every full month with a sane savings rate', () => {
    for (const m of month) {
      expect(m.income).toBeGreaterThan(300000)
      expect(m.spend).toBeGreaterThan(150000)
      expect(m.savingsRate).toBeLessThan(0.7)
    }
  })
  it('ranks housing first and shares sum to 1', () => {
    const s = spendByCategory(d.transactions.filter((t) => monthKey(t.date) === '2026-01'), cats)
    expect(s[0]!.categoryId).toBe('housing')
    expect(s.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 5)
  })
  it('lists top merchants', () => {
    const m = topMerchants(d.transactions, cats, 5)
    expect(m).toHaveLength(5)
    expect(m[0]!.amount).toBeGreaterThanOrEqual(m[4]!.amount)
  })
  it('flags the planted double charge', () => {
    const dups = findDuplicates(d.transactions.filter((t) => t.date >= '2026-03-01'))
    expect(dups.some(([a]) => a.merchant === 'Uber Eats')).toBe(true)
  })
  it('flags the big laptop purchase as unusual', () => {
    const win = d.transactions.filter((t) => t.date >= '2026-02-01')
    const hist = d.transactions.filter((t) => t.date < '2026-02-01')
    expect(findAnomalies(win, hist, cats).some((a) => a.tx.description.startsWith('APPLE STORE'))).toBe(true)
  })
})

describe('recurring detection', () => {
  const by = (m: string) => rec.filter((r) => r.merchant === m)
  it('finds payroll as biweekly income', () => {
    const p = rec.find((r) => r.direction === 'in' && r.categoryId === 'salary')!
    expect(p.cadence).toBe('biweekly')
    expect(p.amount).toBe(285000)
  })
  it('finds rent and subscriptions as monthly', () => {
    expect(rec.find((r) => r.categoryId === 'housing')).toMatchObject({ cadence: 'monthly', amount: -185000 })
    expect(by('Spotify')[0]).toMatchObject({ cadence: 'monthly', amount: -1199, status: 'active' })
  })
  it('notices the Netflix price rise', () => {
    const n = by('Netflix')[0]!
    expect(n.priceChange).toBeDefined()
    expect(n.priceChange!.to).toBe(1799)
  })
  it('marks the cancelled Adobe plan as lapsed', () => {
    expect(by('Adobe')[0]?.status).toBe('lapsed')
  })
  it('treats the utility bill as variable but monthly', () => {
    const u = rec.find((r) => r.categoryId === 'utilities' && r.merchant.toLowerCase().includes('austin energy'))
    expect(u).toMatchObject({ cadence: 'monthly', variable: true })
  })
  it('does not call coffee a subscription', () => {
    expect(by('Starbucks')).toHaveLength(0)
  })
})

describe('forecast', () => {
  const chk = d.accounts.find((a) => a.type === 'checking')!
  const bal = accountBalance(chk, d.transactions)
  const f = forecast({ balance: bal, asOf: ASOF, horizon: 60, recurring: rec, history: d.transactions, cats })
  it('projects the requested horizon with a widening band', () => {
    expect(f.days).toHaveLength(60)
    expect(f.days[59]!.high - f.days[59]!.low).toBeGreaterThan(f.days[0]!.high - f.days[0]!.low)
  })
  it('places upcoming paychecks and rent on the right days', () => {
    expect(f.upcoming.length).toBeGreaterThan(0)
    expect(f.days.some((x) => x.events.some((e) => e.amount === 285000))).toBe(true)
    expect(f.days.find((x) => x.date === '2026-04-01')!.events.some((e) => e.amount === -185000)).toBe(true)
  })
  it('keeps safe-to-spend non-negative and everyday spend plausible', () => {
    expect(f.safePerDay).toBeGreaterThanOrEqual(0)
    expect(f.dailyEveryday).toBeGreaterThan(1500)
    expect(f.dailyEveryday).toBeLessThan(25000)
  })
  it('predicts a shortfall when the balance is tiny', () => {
    const g = forecast({ balance: 1000, asOf: ASOF, horizon: 30, recurring: rec, history: d.transactions, cats })
    expect(g.shortfallDate).not.toBeNull()
  })
})

describe('budgets', () => {
  it('computes spend, pace and state', () => {
    const rows = budgetRows(d.budgets, d.transactions, cats, '2026-03', ASOF, '2025-03')
    expect(rows).toHaveLength(d.budgets.length)
    for (const r of rows) {
      expect(r.limit).toBeGreaterThanOrEqual(r.budget.amount)
      expect(r.projected).not.toBeNull()
    }
  })
  it('final months have no projection and rollover only accumulates unspent', () => {
    const rows = budgetRows(d.budgets, d.transactions, cats, '2026-02', ASOF, '2025-03')
    expect(rows.every((r) => r.projected === null)).toBe(true)
    const health = rows.find((r) => r.budget.categoryId === 'health')!
    expect(health.rolloverIn).toBeGreaterThanOrEqual(0)
  })
  it('suggests round budgets from recent history', () => {
    const s = suggestBudgets(d.transactions, cats, '2026-02')
    expect(s.length).toBeGreaterThan(3)
    expect(s.every((x) => x.amount % 1000 === 0)).toBe(true)
  })
})

describe('goals and net worth', () => {
  it('tracks goal progress against a deadline', () => {
    const emergency = goalProgress(d.goals[0]!, ASOF)
    expect(emergency.saved).toBe(12 * 40000)
    expect(emergency.pace).toBe(40000)
    expect(emergency.state).toBe('open')
    const japan = goalProgress(d.goals[1]!, ASOF)
    expect(japan.saved).toBe(150000)
    expect(['on-track', 'behind']).toContain(japan.state)
    expect(japan.neededPerMonth).toBeGreaterThan(0)
  })
  it('builds a month-end net worth series that ends at the current position', () => {
    const s = netWorthSeries(d.accounts, d.transactions, d.items, '2025-03', '2026-03')
    expect(s).toHaveLength(13)
    expect(s[12]!.net).toBe(position(d.accounts, d.transactions, d.items, '2026-03-31').net)
    expect(s[12]!.liabilities).toBeGreaterThan(0)
  })
  it('walks months correctly', () => {
    expect(addMonthKey('2026-01', -1)).toBe('2025-12')
  })
})

describe('forecast what-ifs', () => {
  it('pausing a bill raises the balance and does not turn its history into everyday spending', () => {
    const asOf = '2026-03-18'
    const d = generateDemo(asOf)
    const cats = catMapOf(d.categories)
    const rec = detectRecurring(d.transactions, cats, asOf)
    const rent = rec.find((r) => r.merchant === 'Rent')!
    const balance = 3_000_000
    const run = (exclude?: Set<string>) => forecast({ balance, asOf, horizon: 60, recurring: rec, history: d.transactions, cats, exclude })
    const base = run(), paused = run(new Set([rent.id]))
    expect(paused.dailyEveryday).toBe(base.dailyEveryday)
    expect(paused.endBalance - base.endBalance).toBeGreaterThanOrEqual(Math.abs(rent.amount))
  })
})
