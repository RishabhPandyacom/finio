import { addMonthKey, diffDays, monthKey } from './dates'
import { mean, sum } from './money'
import type { Goal } from './types'

export type GoalState = 'done' | 'on-track' | 'behind' | 'open'

export interface GoalProgress {
  saved: number
  pct: number
  remaining: number
  /** Average saved per month over the last three months. */
  pace: number
  /** Needed per month to meet the deadline. */
  neededPerMonth: number | null
  /** Projected completion date at the current pace. */
  eta: string | null
  state: GoalState
}

export const goalSaved = (g: Goal): number => sum(g.contributions.map((c) => c.amount))

export function goalProgress(g: Goal, asOf: string): GoalProgress {
  const saved = goalSaved(g)
  const remaining = Math.max(0, g.target - saved)
  const pct = g.target > 0 ? Math.min(1, saved / g.target) : 0
  const cur = monthKey(asOf)
  const months = [0, 1, 2].map((i) => addMonthKey(cur, -i))
  const pace = Math.round(mean(months.map((k) => sum(g.contributions.filter((c) => monthKey(c.date) === k).map((c) => c.amount)))))
  let neededPerMonth: number | null = null
  if (g.deadline && remaining > 0) {
    const monthsLeft = Math.max(1, diffDays(g.deadline, asOf) / 30.44)
    neededPerMonth = Math.ceil(remaining / monthsLeft)
  }
  let eta: string | null = null
  if (remaining === 0) eta = null
  else if (pace > 0) {
    const m = Math.ceil(remaining / pace)
    eta = `${addMonthKey(cur, m)}-01`
  }
  let state: GoalState = 'open'
  if (remaining === 0) state = 'done'
  else if (g.deadline) state = eta && eta <= g.deadline ? 'on-track' : pace >= (neededPerMonth ?? Infinity) ? 'on-track' : 'behind'
  return { saved, pct, remaining, pace, neededPerMonth, eta, state }
}
