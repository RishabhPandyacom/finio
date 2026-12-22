import { useMemo } from 'react'
import { catMapOf, dataRange } from '../lib/analytics'
import { monthKey, today } from '../lib/dates'
import { detectRecurring } from '../lib/recurring'
import { compact, money, percent, type Fmt } from '../lib/money'
import { useStore } from '../store/useStore'

export function useFmt() {
  const currency = useStore((s) => s.settings.currency)
  const locale = useStore((s) => s.settings.locale)
  return useMemo(() => {
    const f: Fmt = { currency, locale }
    return {
      f,
      m: (c: number, o?: { cents?: boolean; sign?: boolean }) => money(c, f, o),
      /** Whole dollars, for headline figures. */
      w: (c: number, o?: { sign?: boolean }) => money(c, f, { cents: false, ...o }),
      k: (c: number) => compact(c, f),
      p: percent,
    }
  }, [currency, locale])
}

/** Memoised views of the dataset shared by every screen. */
export function useData() {
  const accounts = useStore((s) => s.accounts)
  const transactions = useStore((s) => s.transactions)
  const categories = useStore((s) => s.categories)
  const items = useStore((s) => s.items)
  const goals = useStore((s) => s.goals)
  const budgets = useStore((s) => s.budgets)
  const rules = useStore((s) => s.rules)

  const cats = useMemo(() => catMapOf(categories), [categories])
  const range = useMemo(() => dataRange(transactions), [transactions])
  /** "Today" for analysis: the real date, unless the data stops earlier (an old statement). */
  const anchor = useMemo(() => (range && range.to < today() ? range.to : today()), [range])
  const month = monthKey(anchor)
  const firstMonth = range ? monthKey(range.from) : month
  const recurring = useMemo(() => detectRecurring(transactions, cats, anchor), [transactions, cats, anchor])

  return { accounts, transactions, categories, items, goals, budgets, rules, cats, range, anchor, month, firstMonth, recurring }
}

import { forecast as runForecast } from '../lib/forecast'
import { accountBalance } from '../lib/networth'

/** Cash you can actually spend: checking and cash accounts, less what is owed on cards. */
export function useForecast(o: { horizon?: number; everydayScale?: number; exclude?: ReadonlySet<string> } = {}) {
  const d = useData()
  const buffer = useStore((s) => s.settings.buffer)
  return useMemo(() => {
    const spendable = d.accounts.filter((a) => !a.archived && (a.type === 'checking' || a.type === 'cash' || a.type === 'credit'))
    if (!spendable.length || !d.transactions.length) return null
    const balance = spendable.reduce((a, acc) => a + accountBalance(acc, d.transactions, d.anchor), 0)
    return { balance, forecast: runForecast({ balance, asOf: d.anchor, horizon: o.horizon ?? 90, recurring: d.recurring, history: d.transactions, cats: d.cats, buffer, everydayScale: o.everydayScale, exclude: o.exclude }) }
  }, [d.accounts, d.transactions, d.recurring, d.anchor, d.cats, buffer, o.horizon, o.everydayScale, o.exclude])
}
