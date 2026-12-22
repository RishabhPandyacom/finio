import { describe, expect, it } from 'vitest'
import { catMapOf } from '../src/lib/analytics'
import { generateDemo } from '../src/lib/demo'
import { buildInsights } from '../src/lib/insights'
import { detectRecurring } from '../src/lib/recurring'

const ASOF = '2026-03-18'
const d = generateDemo(ASOF)
const cats = catMapOf(d.categories)
const recurring = detectRecurring(d.transactions, cats, ASOF)
const out = buildInsights({ txs: d.transactions, cats, recurring, budgets: d.budgets, goals: d.goals, forecast: null, anchor: ASOF, month: '2026-03', firstMonth: '2025-01', fmt: { currency: 'USD', locale: 'en-US' } })

describe('insights', () => {
  it('produces readable, unique findings with dollar amounts formatted', () => {
    expect(out.length).toBeGreaterThan(3)
    expect(new Set(out.map((i) => i.id)).size).toBe(out.length)
    for (const i of out) { expect(i.title.length).toBeGreaterThan(5); expect(i.body).not.toMatch(/NaN|undefined|\d{4}-\d{2}-\d{2}/) }
  })
  it('spots the Netflix price rise, the cancelled Adobe plan and the double charge', () => {
    expect(out.some((i) => /Netflix raised its price/.test(i.title))).toBe(true)
    expect(out.some((i) => /Adobe looks cancelled/.test(i.title))).toBe(true)
    expect(out.some((i) => /double charge at Uber Eats/.test(i.title))).toBe(true)
  })
})
