import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { DEFAULT_CATEGORIES } from '../lib/categories'
import { DEFAULT_SETTINGS, type Account, type Budget, type Category, type Dataset, type Goal, type ImportBatch, type Instrument, type ManualItem, type PriceAlert, type Rule, type Settings, type Trade, type Transaction, type WatchItem } from '../lib/types'

interface FinioDB extends DBSchema {
  accounts: { key: string; value: Account }
  transactions: { key: string; value: Transaction; indexes: { byAccount: string; byDate: string } }
  categories: { key: string; value: Category }
  rules: { key: string; value: Rule }
  budgets: { key: string; value: Budget }
  goals: { key: string; value: Goal }
  items: { key: string; value: ManualItem }
  batches: { key: string; value: ImportBatch }
  trades: { key: string; value: Trade }
  instruments: { key: string; value: Instrument }
  watchlist: { key: string; value: WatchItem }
  alerts: { key: string; value: PriceAlert }
  meta: { key: string; value: Settings }
}

type TableName = 'accounts' | 'transactions' | 'categories' | 'rules' | 'budgets' | 'goals' | 'items' | 'batches' | 'trades' | 'instruments' | 'watchlist' | 'alerts'
export const TABLES: readonly TableName[] = ['accounts', 'transactions', 'categories', 'rules', 'budgets', 'goals', 'items', 'batches', 'trades', 'instruments', 'watchlist', 'alerts']

const ALL: (TableName | 'meta')[] = [...TABLES, 'meta']

let dbp: Promise<IDBPDatabase<FinioDB>> | null = null

export function db(): Promise<IDBPDatabase<FinioDB>> {
  dbp ??= openDB<FinioDB>('finio', 2, {
    // v1: money. v2: investments (trades, instruments, watchlist, alerts). Only missing stores are created, so upgrades keep data.
    upgrade(d) {
      const names = d.objectStoreNames as unknown as DOMStringList
      for (const t of TABLES) {
        if (names.contains(t)) continue
        const s = d.createObjectStore(t, { keyPath: 'id' }) as unknown as { createIndex(n: string, k: string): void }
        if (t === 'transactions') {
          s.createIndex('byAccount', 'accountId')
          s.createIndex('byDate', 'date')
        }
      }
      if (!names.contains('meta')) d.createObjectStore('meta')
    },
  })
  return dbp
}

export async function loadAll(): Promise<Dataset | null> {
  const d = await db()
  const settings = await d.get('meta', 'settings')
  if (!settings) return null
  const [accounts, transactions, categories, rules, budgets, goals, items, batches, trades, instruments, watchlist, alerts] = await Promise.all(TABLES.map((t) => d.getAll(t)))
  return {
    accounts: accounts as Account[], transactions: transactions as Transaction[],
    categories: (categories as Category[]).length ? (categories as Category[]) : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    rules: rules as Rule[], budgets: budgets as Budget[], goals: goals as Goal[], items: items as ManualItem[], batches: batches as ImportBatch[],
    trades: trades as Trade[], instruments: instruments as Instrument[], watchlist: watchlist as WatchItem[], alerts: alerts as PriceAlert[],
    settings: { ...DEFAULT_SETTINGS, ...settings },
  }
}

export async function put<T extends TableName>(table: T, rows: FinioDB[T]['value'][]): Promise<void> {
  if (!rows.length) return
  const d = await db()
  const tx = d.transaction(table, 'readwrite')
  await Promise.all([...rows.map((r) => tx.store.put(r as never)), tx.done])
}

export async function remove(table: TableName, ids: string[]): Promise<void> {
  if (!ids.length) return
  const d = await db()
  const tx = d.transaction(table, 'readwrite')
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done])
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('meta', s, 'settings')
}

/** Replace everything (restore, demo load, reset). One transaction, so a failure leaves the old data intact. */
export async function replaceAll(ds: Dataset): Promise<void> {
  const d = await db()
  const tx = d.transaction(ALL, 'readwrite')
  const writes: Promise<unknown>[] = []
  for (const t of TABLES) {
    writes.push(tx.objectStore(t).clear())
    for (const row of ds[t] as { id: string }[]) writes.push(tx.objectStore(t).put(row as never))
  }
  writes.push(tx.objectStore('meta').put(ds.settings, 'settings'))
  await Promise.all([...writes, tx.done])
}

export async function wipe(): Promise<void> {
  const d = await db()
  const tx = d.transaction(ALL, 'readwrite')
  await Promise.all([...TABLES.map((t) => tx.objectStore(t).clear()), tx.objectStore('meta').clear(), tx.done])
}
