import { create } from 'zustand'
import { DEFAULT_CATEGORIES, TRANSFER } from '../lib/categories'
import { today } from '../lib/dates'
import { generateDemo } from '../lib/demo'
import { DEMO_SYMBOLS, demoInvestments } from '../lib/demoInvest'
import type { ParsedTrade } from '../lib/import/trades'
import { fetchChart } from '../lib/market/api'
import { closeAt } from '../lib/portfolio'
import { uid } from '../lib/id'
import { dedupe, inferOpeningBalance, pairTransfers, toTransactions, type RawTx } from '../lib/import'
import { categorise, cleanMerchant, suggestRuleValue } from '../lib/merchants'
import { DEFAULT_SETTINGS, type Account, type Budget, type Dataset, type Goal, type ImportBatch, type Instrument, type ManualItem, type PriceAlert, type Rule, type Settings, type Trade, type Transaction } from '../lib/types'
import * as db from './db'

/** Import batches for broker trades use this in place of an account id. */
export const PORTFOLIO = 'portfolio'

const EMPTY: Dataset = {
  accounts: [], transactions: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), rules: [], budgets: [], goals: [], items: [], batches: [], trades: [], instruments: [], watchlist: [], alerts: [],
  settings: { ...DEFAULT_SETTINGS },
}

export interface ImportRequest {
  accountId: string
  filename: string
  format: ImportBatch['format']
  rows: RawTx[]
  skipped: number
  /** Closing balance from the file, used to set the opening balance of a brand-new account. */
  closing?: number
  setOpeningFromClosing?: boolean
}

export interface ImportResult { added: number; duplicates: number; skipped: number; batchId: string }

interface State extends Dataset {
  ready: boolean
  init: () => Promise<void>
  // data lifecycle
  loadDemo: () => Promise<void>
  resetAll: () => Promise<void>
  restore: (d: Dataset) => Promise<void>
  snapshot: () => Dataset
  // settings
  setSettings: (p: Partial<Settings>) => Promise<void>
  // accounts
  addAccount: (a: Omit<Account, 'id' | 'createdAt'>) => Promise<Account>
  updateAccount: (id: string, p: Partial<Account>) => Promise<void>
  deleteAccount: (id: string) => Promise<void>
  // transactions
  importRows: (r: ImportRequest) => Promise<ImportResult>
  undoImport: (batchId: string) => Promise<void>
  addTransaction: (t: { accountId: string; date: string; amount: number; description: string; categoryId?: string; notes?: string }) => Promise<void>
  updateTransaction: (id: string, p: Partial<Transaction>) => Promise<void>
  setCategory: (ids: string[], categoryId: string, opts?: { learn?: boolean }) => Promise<number>
  deleteTransactions: (ids: string[]) => Promise<void>
  // rules
  addRule: (r: Omit<Rule, 'id' | 'createdAt'>, apply?: boolean) => Promise<number>
  deleteRule: (id: string) => Promise<void>
  applyRules: () => Promise<number>
  // categories
  addCategory: (c: Omit<Dataset['categories'][number], 'id'>) => Promise<void>
  updateCategory: (id: string, p: Partial<Dataset['categories'][number]>) => Promise<void>
  deleteCategory: (id: string) => Promise<void>
  // budgets, goals, items
  setBudget: (categoryId: string, amount: number, rollover?: boolean) => Promise<void>
  deleteBudget: (id: string) => Promise<void>
  saveGoal: (g: Omit<Goal, 'id' | 'createdAt' | 'contributions'> & { id?: string }) => Promise<void>
  deleteGoal: (id: string) => Promise<void>
  contribute: (goalId: string, amount: number, date?: string, note?: string) => Promise<void>
  removeContribution: (goalId: string, id: string) => Promise<void>
  saveItem: (i: { id?: string; name: string; kind: 'asset' | 'liability'; value: number; date?: string; note?: string }) => Promise<void>
  deleteItem: (id: string) => Promise<void>
  // investments
  saveTrade: (t: Omit<Trade, 'id' | 'key'> & { id?: string }, inst?: Instrument) => Promise<void>
  deleteTrades: (ids: string[]) => Promise<void>
  importTrades: (rows: ParsedTrade[], filename: string, instruments?: Instrument[]) => Promise<ImportResult>
  saveInstruments: (list: Instrument[]) => Promise<void>
  watch: (symbol: string, inst?: Instrument) => Promise<void>
  unwatch: (symbol: string) => Promise<void>
  addAlert: (a: Pick<PriceAlert, 'symbol' | 'op' | 'price'>) => Promise<void>
  deleteAlert: (id: string) => Promise<void>
  setAlertTriggered: (ids: string[], at: number | undefined) => Promise<void>
}

/** Real closes for the sample portfolio when the market relay is reachable, so its history is true. Quietly falls back offline. */
async function demoPriceLookup(): Promise<(s: string, d: string) => number | undefined> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), 5000)
  try {
    const series = await Promise.all(DEMO_SYMBOLS.map((s) => fetchChart(s, '2y', ctl.signal).catch(() => undefined)))
    const by = Object.fromEntries(series.filter(Boolean).map((x) => [x!.symbol, x!]))
    return (s, d) => closeAt(by[s], Date.parse(`${d}T23:59:59Z`))
  } catch { return () => undefined } finally { clearTimeout(t) }
}

const pick = (s: State): Dataset => ({
  accounts: s.accounts, transactions: s.transactions, categories: s.categories, rules: s.rules, budgets: s.budgets, goals: s.goals, items: s.items, batches: s.batches, trades: s.trades, instruments: s.instruments, watchlist: s.watchlist, alerts: s.alerts, settings: s.settings,
})

export const useStore = create<State>((set, get) => {
  const apply = (p: Partial<Dataset>): void => set(p as Partial<State>)

  /** Persist a list of changed transactions and merge them into state. */
  const patchTx = async (changed: Transaction[]): Promise<void> => {
    if (!changed.length) return
    const byId = new Map(changed.map((t) => [t.id, t]))
    apply({ transactions: get().transactions.map((t) => byId.get(t.id) ?? t) })
    await db.put('transactions', changed)
  }

  const pairAll = async (): Promise<void> => {
    const pairs = pairTransfers(get().transactions)
    const changed = get().transactions.filter((t) => pairs.has(t.id) && t.categoryId !== TRANSFER && !t.locked).map((t) => ({ ...t, categoryId: TRANSFER }))
    await patchTx(changed)
  }

  return {
    ...EMPTY,
    ready: false,

    async init() {
      const loaded = await db.loadAll()
      if (loaded) apply(loaded)
      set({ ready: true })
    },

    snapshot: () => pick(get()),

    async loadDemo() {
      const asOf = today()
      const d = { ...generateDemo(asOf), ...demoInvestments(asOf, typeof fetch === 'undefined' ? undefined : await demoPriceLookup()) }
      await db.replaceAll(d)
      apply(d)
    },

    async resetAll() {
      await db.wipe()
      const keepTheme = get().settings.theme
      const fresh: Dataset = { ...EMPTY, categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), settings: { ...DEFAULT_SETTINGS, theme: keepTheme, onboarded: true } }
      await db.replaceAll(fresh)
      apply(fresh)
    },

    async restore(d) {
      await db.replaceAll(d)
      apply(d)
    },

    async setSettings(p) {
      const settings = { ...get().settings, ...p }
      apply({ settings })
      await db.saveSettings(settings)
    },

    async addAccount(a) {
      const acct: Account = { ...a, id: uid(), createdAt: Date.now() }
      apply({ accounts: [...get().accounts, acct] })
      await db.put('accounts', [acct])
      if (!get().settings.onboarded) await get().setSettings({ onboarded: true })
      return acct
    },

    async updateAccount(id, p) {
      const accounts = get().accounts.map((a) => (a.id === id ? { ...a, ...p } : a))
      apply({ accounts })
      await db.put('accounts', accounts.filter((a) => a.id === id))
    },

    async deleteAccount(id) {
      const txIds = get().transactions.filter((t) => t.accountId === id).map((t) => t.id)
      apply({
        accounts: get().accounts.filter((a) => a.id !== id),
        transactions: get().transactions.filter((t) => t.accountId !== id),
        batches: get().batches.filter((b) => b.accountId !== id),
      })
      await db.remove('accounts', [id])
      await db.remove('transactions', txIds)
      await db.remove('batches', get().batches.filter((b) => b.accountId === id).map((b) => b.id))
    },

    async importRows(r) {
      const s = get()
      const batchId = uid()
      const built = toTransactions(r.rows, { accountId: r.accountId, importId: batchId, source: r.format, rules: s.rules })
      const { fresh, duplicates } = dedupe(s.transactions, built)
      const batch: ImportBatch = { id: batchId, filename: r.filename, accountId: r.accountId, createdAt: Date.now(), format: r.format, total: r.rows.length, added: fresh.length, skipped: r.skipped }
      apply({ transactions: [...s.transactions, ...fresh], batches: [...s.batches, batch] })
      await db.put('transactions', fresh)
      await db.put('batches', [batch])
      if (r.setOpeningFromClosing && r.closing !== undefined) {
        const existing = get().transactions.filter((t) => t.accountId === r.accountId && t.importId !== batchId)
        if (existing.length === 0) await get().updateAccount(r.accountId, { openingBalance: inferOpeningBalance(r.closing, fresh) })
      }
      await pairAll()
      return { added: fresh.length, duplicates: duplicates.length, skipped: r.skipped, batchId }
    },

    async undoImport(batchId) {
      const tradeIds = get().trades.filter((t) => t.importId === batchId).map((t) => t.id)
      if (tradeIds.length) { apply({ trades: get().trades.filter((t) => t.importId !== batchId) }); await db.remove('trades', tradeIds) }
      const ids = get().transactions.filter((t) => t.importId === batchId).map((t) => t.id)
      apply({ transactions: get().transactions.filter((t) => t.importId !== batchId), batches: get().batches.filter((b) => b.id !== batchId) })
      await db.remove('transactions', ids)
      await db.remove('batches', [batchId])
    },

    async addTransaction(t) {
      const merchant = cleanMerchant(t.description)
      const cat = t.categoryId ?? categorise({ merchant, description: t.description, amount: t.amount }, get().rules).categoryId
      const tx: Transaction = {
        id: uid(), accountId: t.accountId, date: t.date, amount: t.amount, description: t.description, merchant, categoryId: cat, notes: t.notes,
        source: 'manual', key: `manual|${uid()}`, locked: !!t.categoryId,
      }
      apply({ transactions: [...get().transactions, tx] })
      await db.put('transactions', [tx])
    },

    async updateTransaction(id, p) {
      const cur = get().transactions.find((t) => t.id === id)
      if (!cur) return
      await patchTx([{ ...cur, ...p }])
    },

    async setCategory(ids, categoryId, opts) {
      const set_ = new Set(ids)
      const changed = get().transactions.filter((t) => set_.has(t.id)).map((t) => ({ ...t, categoryId, locked: true }))
      await patchTx(changed)
      if (opts?.learn && changed[0]) {
        // Teach Finio: every other transaction from this merchant follows the same category from now on.
        return get().addRule({ field: 'merchant', op: 'equals', value: suggestRuleValue(changed[0].merchant), categoryId, learned: true }, true)
      }
      return 0
    },

    async deleteTransactions(ids) {
      const s = new Set(ids)
      apply({ transactions: get().transactions.filter((t) => !s.has(t.id)) })
      await db.remove('transactions', ids)
    },

    async addRule(r, applyNow = true) {
      const rule: Rule = { ...r, id: uid(), createdAt: Date.now() }
      apply({ rules: [...get().rules, rule] })
      await db.put('rules', [rule])
      return applyNow ? get().applyRules() : 0
    },

    async deleteRule(id) {
      apply({ rules: get().rules.filter((r) => r.id !== id) })
      await db.remove('rules', [id])
    },

    /** Re-categorise every transaction the user has not set by hand. Returns how many changed. */
    async applyRules() {
      const { transactions, rules } = get()
      const changed: Transaction[] = []
      for (const t of transactions) {
        if (t.locked || t.categoryId === TRANSFER) continue
        const c = categorise({ merchant: t.merchant, description: t.description, amount: t.amount }, rules).categoryId
        if (c !== t.categoryId) changed.push({ ...t, categoryId: c })
      }
      await patchTx(changed)
      return changed.length
    },

    async addCategory(c) {
      const cat = { ...c, id: `c-${uid().slice(0, 8)}` }
      apply({ categories: [...get().categories, cat] })
      await db.put('categories', [cat])
    },

    async updateCategory(id, p) {
      const categories = get().categories.map((c) => (c.id === id ? { ...c, ...p } : c))
      apply({ categories })
      await db.put('categories', categories.filter((c) => c.id === id))
    },

    async deleteCategory(id) {
      const cat = get().categories.find((c) => c.id === id)
      if (!cat || cat.builtin) return
      const moved = get().transactions.filter((t) => t.categoryId === id).map((t) => ({ ...t, categoryId: 'other' }))
      await patchTx(moved)
      const budgets = get().budgets.filter((b) => b.categoryId === id)
      const rules = get().rules.filter((r) => r.categoryId === id)
      apply({ categories: get().categories.filter((c) => c.id !== id), budgets: get().budgets.filter((b) => b.categoryId !== id), rules: get().rules.filter((r) => r.categoryId !== id) })
      await db.remove('categories', [id])
      await db.remove('budgets', budgets.map((b) => b.id))
      await db.remove('rules', rules.map((r) => r.id))
    },

    async setBudget(categoryId, amount, rollover) {
      const cur = get().budgets.find((b) => b.categoryId === categoryId)
      const b: Budget = cur ? { ...cur, amount, rollover: rollover ?? cur.rollover } : { id: uid(), categoryId, amount, rollover: rollover ?? false }
      apply({ budgets: cur ? get().budgets.map((x) => (x.id === b.id ? b : x)) : [...get().budgets, b] })
      await db.put('budgets', [b])
    },

    async deleteBudget(id) {
      apply({ budgets: get().budgets.filter((b) => b.id !== id) })
      await db.remove('budgets', [id])
    },

    async saveGoal(g) {
      const cur = g.id ? get().goals.find((x) => x.id === g.id) : undefined
      const goal: Goal = cur ? { ...cur, ...g, id: cur.id } : { ...g, id: uid(), createdAt: Date.now(), contributions: [] }
      apply({ goals: cur ? get().goals.map((x) => (x.id === goal.id ? goal : x)) : [...get().goals, goal] })
      await db.put('goals', [goal])
    },

    async deleteGoal(id) {
      apply({ goals: get().goals.filter((g) => g.id !== id) })
      await db.remove('goals', [id])
    },

    async contribute(goalId, amount, date = today(), note) {
      const goals = get().goals.map((g) => (g.id === goalId ? { ...g, contributions: [...g.contributions, { id: uid(), date, amount, note }] } : g))
      apply({ goals })
      await db.put('goals', goals.filter((g) => g.id === goalId))
    },

    async removeContribution(goalId, id) {
      const goals = get().goals.map((g) => (g.id === goalId ? { ...g, contributions: g.contributions.filter((c) => c.id !== id) } : g))
      apply({ goals })
      await db.put('goals', goals.filter((g) => g.id === goalId))
    },

    async saveItem(i) {
      const date = i.date ?? today()
      const cur = i.id ? get().items.find((x) => x.id === i.id) : undefined
      const item: ManualItem = cur
        ? { ...cur, name: i.name, kind: i.kind, note: i.note, values: [...cur.values.filter((v) => v.date !== date), { date, value: i.value }].sort((a, b) => a.date.localeCompare(b.date)) }
        : { id: uid(), name: i.name, kind: i.kind, note: i.note, values: [{ date, value: i.value }] }
      apply({ items: cur ? get().items.map((x) => (x.id === item.id ? item : x)) : [...get().items, item] })
      await db.put('items', [item])
    },

    async deleteItem(id) {
      apply({ items: get().items.filter((i) => i.id !== id) })
      await db.remove('items', [id])
    },

    async saveTrade(t, inst) {
      const cur = t.id ? get().trades.find((x) => x.id === t.id) : undefined
      const trade: Trade = { ...cur, ...t, symbol: t.symbol.toUpperCase(), id: cur?.id ?? uid(), key: cur?.key ?? `manual|${uid()}` }
      apply({ trades: cur ? get().trades.map((x) => (x.id === trade.id ? trade : x)) : [...get().trades, trade] })
      await db.put('trades', [trade])
      if (inst) await get().saveInstruments([inst])
    },

    async deleteTrades(ids) {
      const s = new Set(ids)
      apply({ trades: get().trades.filter((t) => !s.has(t.id)) })
      await db.remove('trades', ids)
    },

    async importTrades(rows, filename, instruments = []) {
      const batchId = uid()
      const have = new Set(get().trades.map((t) => t.key))
      const fresh: Trade[] = rows.filter((r) => !have.has(r.key)).map((r) => ({ ...r, id: uid(), importId: batchId }))
      const batch: ImportBatch = { id: batchId, filename, accountId: PORTFOLIO, createdAt: Date.now(), format: 'csv', total: rows.length, added: fresh.length, skipped: 0 }
      apply({ trades: [...get().trades, ...fresh], batches: [...get().batches, batch] })
      await db.put('trades', fresh)
      await db.put('batches', [batch])
      await get().saveInstruments(instruments)
      if (!get().settings.onboarded) await get().setSettings({ onboarded: true })
      return { added: fresh.length, duplicates: rows.length - fresh.length, skipped: 0, batchId }
    },

    async saveInstruments(list) {
      if (!list.length) return
      const by = new Map(get().instruments.map((i) => [i.id, i]))
      for (const i of list) by.set(i.id, { ...by.get(i.id), ...i })
      apply({ instruments: [...by.values()] })
      await db.put('instruments', list.map((i) => by.get(i.id)!))
    },

    async watch(symbol, inst) {
      const id = symbol.toUpperCase()
      if (get().watchlist.some((w) => w.id === id)) return
      const w = { id, addedAt: Date.now() }
      apply({ watchlist: [w, ...get().watchlist] })
      await db.put('watchlist', [w])
      if (inst) await get().saveInstruments([inst])
    },

    async unwatch(symbol) {
      apply({ watchlist: get().watchlist.filter((w) => w.id !== symbol) })
      await db.remove('watchlist', [symbol])
    },

    async addAlert(a) {
      const al: PriceAlert = { ...a, symbol: a.symbol.toUpperCase(), id: uid(), createdAt: Date.now() }
      apply({ alerts: [...get().alerts, al] })
      await db.put('alerts', [al])
    },

    async deleteAlert(id) {
      apply({ alerts: get().alerts.filter((a) => a.id !== id) })
      await db.remove('alerts', [id])
    },

    async setAlertTriggered(ids, at) {
      const s = new Set(ids)
      const alerts = get().alerts.map((a) => (s.has(a.id) ? { ...a, triggeredAt: at } : a))
      apply({ alerts })
      await db.put('alerts', alerts.filter((a) => s.has(a.id)))
    },
  }
})
