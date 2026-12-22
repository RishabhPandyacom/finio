import { addMonthKey, daysInMonth, diffDays, monthEnd, monthStart } from './dates'
import { spendByCategory, inRange, type CatMap } from './analytics'
import type { Budget, Transaction } from './types'

export type BudgetState = 'ok' | 'watch' | 'over'

export interface BudgetRow {
  budget: Budget
  spent: number
  /** Monthly limit plus any rollover brought in. */
  limit: number
  rolloverIn: number
  remaining: number
  pct: number
  state: BudgetState
  /** Where month-end lands if the current pace continues (only for the month in progress). */
  projected: number | null
}

function spentIn(txs: readonly Transaction[], cats: CatMap, categoryId: string, key: string): number {
  const slice = spendByCategory(inRange(txs, monthStart(key), monthEnd(key)), cats).find((s) => s.categoryId === categoryId)
  return slice?.amount ?? 0
}

/** Unspent budget carried in from earlier months (up to a year back, never negative). */
function rolloverFor(b: Budget, txs: readonly Transaction[], cats: CatMap, key: string, first: string): number {
  if (!b.rollover) return 0
  let carry = 0
  let k = first
  let guard = 0
  while (k < key && guard++ < 12) {
    carry = Math.max(0, b.amount + carry - spentIn(txs, cats, b.categoryId, k))
    k = addMonthKey(k, 1)
  }
  return carry
}

/**
 * Budget progress for one month. `asOf` marks "today" so the pace line and projection only apply to the
 * month in progress; for past months everything is final.
 */
export function budgetRows(budgets: readonly Budget[], txs: readonly Transaction[], cats: CatMap, key: string, asOf: string, firstMonth: string): BudgetRow[] {
  const inProgress = asOf >= monthStart(key) && asOf <= monthEnd(key)
  const dim = daysInMonth(Number(key.slice(0, 4)), Number(key.slice(5, 7)))
  const day = inProgress ? diffDays(asOf, monthStart(key)) + 1 : dim
  return budgets
    .map((b) => {
      const spent = spentIn(txs, cats, b.categoryId, key)
      const rolloverIn = rolloverFor(b, txs, cats, key, firstMonth)
      const limit = b.amount + rolloverIn
      const pct = limit > 0 ? spent / limit : spent > 0 ? 1 : 0
      const projected = inProgress ? Math.round((spent / Math.max(1, day)) * dim) : null
      const pace = inProgress ? day / dim : 1
      const state: BudgetState = pct > 1 ? 'over' : pct >= 0.85 || (inProgress && pct > pace + 0.2 && pct > 0.5) ? 'watch' : 'ok'
      return { budget: b, spent, limit, rolloverIn, remaining: limit - spent, pct, state, projected }
    })
    .sort((a, b) => b.pct - a.pct)
}

/** Suggest a monthly limit per expense category from the average of recent full months, rounded up to $10. */
export function suggestBudgets(txs: readonly Transaction[], cats: CatMap, lastFullMonth: string, months = 3): { categoryId: string; amount: number }[] {
  const keys = Array.from({ length: months }, (_, i) => addMonthKey(lastFullMonth, -i))
  const total = new Map<string, number>()
  for (const k of keys) {
    for (const s of spendByCategory(inRange(txs, monthStart(k), monthEnd(k)), cats)) total.set(s.categoryId, (total.get(s.categoryId) ?? 0) + s.amount)
  }
  return [...total.entries()]
    .map(([categoryId, sum]) => ({ categoryId, amount: Math.ceil(sum / months / 1000) * 1000 }))
    .filter((s) => s.amount >= 2000 && cats.get(s.categoryId)?.kind === 'expense')
    .sort((a, b) => b.amount - a.amount)
}
