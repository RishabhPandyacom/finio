import { addMonthKey, monthEnd, monthsBetween } from './dates'
import type { Account, ManualItem, Transaction } from './types'

export function accountBalance(a: Account, txs: readonly Transaction[], upTo?: string): number {
  let b = a.openingBalance
  for (const t of txs) if (t.accountId === a.id && (!upTo || t.date <= upTo)) b += t.amount
  return b
}

export function itemValue(i: ManualItem, upTo?: string): number {
  let v = 0
  for (const p of i.values) if (!upTo || p.date <= upTo) v = p.value
  return v
}

export interface NetWorthPoint { month: string; assets: number; liabilities: number; net: number }

/** Is the account a liability for presentation (credit cards and loans)? Balances can still be positive if overpaid. */
export const isDebtAccount = (a: Account): boolean => a.type === 'credit' || a.type === 'loan'

export interface Position { assets: number; liabilities: number; net: number; liquid: number }

export function position(accounts: readonly Account[], txs: readonly Transaction[], items: readonly ManualItem[], upTo?: string, investments = 0): Position {
  let assets = investments, liabilities = 0, liquid = 0
  for (const a of accounts) {
    if (a.archived) continue
    const b = accountBalance(a, txs, upTo)
    if (b >= 0) assets += b
    else liabilities += -b
    if (a.type === 'checking' || a.type === 'savings' || a.type === 'cash') liquid += b
  }
  for (const i of items) {
    const v = itemValue(i, upTo)
    if (i.kind === 'asset') assets += v
    else liabilities += v
  }
  return { assets, liabilities, net: assets - liabilities, liquid }
}

/** Month-end net worth for each month in the range. */
export function netWorthSeries(accounts: readonly Account[], txs: readonly Transaction[], items: readonly ManualItem[], from: string, to: string, investments?: (monthEnd: string) => number): NetWorthPoint[] {
  // Single pass per account: sort once, sweep months.
  const keys = monthsBetween(from, to)
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date))
  const bal = new Map(accounts.map((a) => [a.id, a.openingBalance]))
  let i = 0
  const out: NetWorthPoint[] = []
  for (const k of keys) {
    const end = monthEnd(k)
    while (i < sorted.length && sorted[i]!.date <= end) {
      const t = sorted[i]!
      if (bal.has(t.accountId)) bal.set(t.accountId, bal.get(t.accountId)! + t.amount)
      i++
    }
    let assets = investments?.(end) ?? 0, liabilities = 0
    for (const a of accounts) {
      if (a.archived) continue
      const b = bal.get(a.id) ?? 0
      if (b >= 0) assets += b
      else liabilities += -b
    }
    for (const it of items) {
      const v = itemValue(it, end)
      if (it.kind === 'asset') assets += v
      else liabilities += v
    }
    out.push({ month: k, assets, liabilities, net: assets - liabilities })
  }
  return out
}

export { addMonthKey }
