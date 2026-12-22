import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup, isEncryptedBackup } from '../src/lib/backup'
import { inspect } from '../src/lib/import'
import { useStore } from '../src/store/useStore'
import { readFileSync } from 'node:fs'

const sample = (n: string) => readFileSync(new URL(`../samples/${n}`, import.meta.url), 'utf8')
const s = () => useStore.getState()

beforeEach(async () => {
  await s().init()
  await s().resetAll()
})

describe('store', () => {
  it('imports a statement, dedupes a re-import and undoes a batch', async () => {
    const acct = await s().addAccount({ name: 'Checking', type: 'checking', currency: 'USD', openingBalance: 0 })
    const insp = inspect(sample('chase-checking.csv'), 'chase-checking.csv')
    const r1 = await s().importRows({ accountId: acct.id, filename: 'a.csv', format: 'csv', rows: insp.rows, skipped: 0 })
    expect(r1.added).toBe(18)
    const r2 = await s().importRows({ accountId: acct.id, filename: 'a.csv', format: 'csv', rows: insp.rows, skipped: 0 })
    expect(r2).toMatchObject({ added: 0, duplicates: 18 })
    await s().undoImport(r1.batchId)
    expect(s().transactions).toHaveLength(0)
  })

  it('learns a rule when the user recategorises and applies it everywhere', async () => {
    await s().loadDemo()
    const starbucks = s().transactions.filter((t) => t.merchant === 'Starbucks')
    expect(starbucks.length).toBeGreaterThan(20)
    const n = await s().setCategory([starbucks[0]!.id], 'entertainment', { learn: true })
    expect(n).toBeGreaterThan(20)
    expect(s().transactions.filter((t) => t.merchant === 'Starbucks').every((t) => t.categoryId === 'entertainment')).toBe(true)
  })

  it('persists to IndexedDB and reloads', async () => {
    await s().loadDemo()
    const count = s().transactions.length
    useStore.setState({ transactions: [], accounts: [] })
    await s().init()
    expect(s().transactions).toHaveLength(count)
  })

  it('deleting an account removes its transactions', async () => {
    await s().loadDemo()
    await s().deleteAccount('demo-card')
    expect(s().transactions.some((t) => t.accountId === 'demo-card')).toBe(false)
  })

  it('manages budgets, goals and manual items', async () => {
    await s().setBudget('dining', 30000)
    await s().setBudget('dining', 35000, true)
    expect(s().budgets).toHaveLength(1)
    expect(s().budgets[0]).toMatchObject({ amount: 35000, rollover: true })
    await s().saveGoal({ name: 'Bike', target: 100000, color: '#000', icon: 'Bike' })
    const g = s().goals[0]!
    await s().contribute(g.id, 5000, '2026-03-01')
    expect(s().goals[0]!.contributions).toHaveLength(1)
    await s().saveItem({ name: 'Car', kind: 'asset', value: 900000, date: '2026-01-01' })
    await s().saveItem({ id: s().items[0]!.id, name: 'Car', kind: 'asset', value: 850000, date: '2026-02-01' })
    expect(s().items[0]!.values).toHaveLength(2)
  })
})

describe('backup', () => {
  it('round-trips plain and encrypted backups and rejects a wrong passphrase', async () => {
    await s().loadDemo()
    const snap = s().snapshot()
    const plain = await exportBackup(snap)
    expect((await importBackup(plain)).transactions).toHaveLength(snap.transactions.length)
    const enc = await exportBackup(snap, 'correct horse')
    expect(isEncryptedBackup(enc)).toBe(true)
    expect(enc).not.toContain('Starbucks')
    expect((await importBackup(enc, 'correct horse')).accounts).toHaveLength(3)
    await expect(importBackup(enc, 'nope')).rejects.toThrow(/Wrong passphrase/)
    await expect(importBackup('{"hello":1}')).rejects.toThrow(/not a Finio backup/)
  })
})

describe('investments in the store', () => {
  it('imports broker trades once, keeps them across reloads and undoes the batch', async () => {
    const { analyseTrades, readTrades } = await import('../src/lib/import/trades')
    const parsed = readTrades(analyseTrades(sample('fidelity-history.csv'))).trades
    const r1 = await s().importTrades(parsed, 'fidelity.csv')
    expect(r1.added).toBe(5)
    expect((await s().importTrades(parsed, 'fidelity.csv')).added).toBe(0)
    const { loadAll } = await import('../src/store/db')
    expect((await loadAll())!.trades).toHaveLength(5)
    await s().undoImport(r1.batchId)
    expect(s().trades).toHaveLength(0)
    expect((await loadAll())!.trades).toHaveLength(0)
  })

  it('adds, edits and deletes trades, watchlist items and alerts', async () => {
    await s().saveTrade({ symbol: 'aapl', date: '2026-01-02', type: 'buy', quantity: 3, price: 200, fees: 0, currency: 'USD' }, { id: 'AAPL', name: 'Apple Inc.', kind: 'stock', currency: 'USD' })
    const t = s().trades[0]!
    expect(t.symbol).toBe('AAPL')
    await s().saveTrade({ ...t, quantity: 4 })
    expect(s().trades).toHaveLength(1)
    expect(s().trades[0]!.quantity).toBe(4)
    expect(s().instruments.find((i) => i.id === 'AAPL')?.name).toBe('Apple Inc.')
    await s().watch('msft')
    await s().watch('MSFT')
    expect(s().watchlist.map((w) => w.id)).toEqual(['MSFT'])
    await s().addAlert({ symbol: 'msft', op: 'above', price: 500 })
    const a = s().alerts[0]!
    await s().setAlertTriggered([a.id], 123)
    expect(s().alerts[0]!.triggeredAt).toBe(123)
    await s().deleteAlert(a.id)
    await s().unwatch('MSFT')
    await s().deleteTrades([t.id])
    expect([s().trades.length, s().watchlist.length, s().alerts.length]).toEqual([0, 0, 0])
  })

  it('backs up investments and restores backups made before they existed', async () => {
    await s().loadDemo()
    expect(s().trades.length).toBeGreaterThan(15)
    const back = await importBackup(await exportBackup(s().snapshot()))
    expect(back.trades).toHaveLength(s().trades.length)
    expect(back.watchlist.length).toBe(s().watchlist.length)
    const old = JSON.parse(await exportBackup(s().snapshot())) as { data: Record<string, unknown> }
    for (const k of ['trades', 'instruments', 'watchlist', 'alerts']) delete old.data[k]
    const restored = await importBackup(JSON.stringify(old))
    expect(restored.trades).toEqual([])
    await s().restore(restored)
    expect(s().trades).toEqual([])
  })
})
