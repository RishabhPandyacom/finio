import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dedupe, inferOpeningBalance, inspect, pairTransfers, rowsFor, suggestInvert, toTransactions } from '../src/lib/import'
import { detectDateOrder, parseAmount, parseDate } from '../src/lib/import/parse-values'

const sample = (n: string): string => readFileSync(new URL(`../samples/${n}`, import.meta.url), 'utf8')

describe('parseAmount', () => {
  it.each([
    ['12.34', 1234], ['-12.34', -1234], ['(40.00)', -4000], ['$1,234.56', 123456], ['1.234,56', 123456], ['12,34', 1234],
    ['1,234', 123400], ['1,234,567.89', 123456789], ['12.34-', -1234], ['12.34 DR', -1234], ['12.34 CR', 1234], ['−5.00', -500],
    ['US$20', 2000], ['0', 0], ['+7.5', 750],
  ])('parses %s', (input, cents) => expect(parseAmount(input)).toBe(cents))
  it.each(['', 'abc', '--', '12.3.4x', 'N/A'])('rejects %j', (input) => expect(parseAmount(input)).toBeNull())
})

describe('parseDate', () => {
  it('reads ISO and compact forms', () => {
    expect(parseDate('2026-03-15')).toBe('2026-03-15')
    expect(parseDate('20260315')).toBe('2026-03-15')
    expect(parseDate('2026/3/5')).toBe('2026-03-05')
    expect(parseDate('2026-03-15T09:30:00Z')).toBe('2026-03-15')
  })
  it('respects the requested order for ambiguous dates', () => {
    expect(parseDate('03/04/2026', 'MDY')).toBe('2026-03-04')
    expect(parseDate('03/04/2026', 'DMY')).toBe('2026-04-03')
  })
  it('lets an impossible month settle the order', () => {
    expect(parseDate('25/12/2026', 'MDY')).toBe('2026-12-25')
    expect(parseDate('12/25/2026', 'DMY')).toBe('2026-12-25')
  })
  it('reads month names and two-digit years', () => {
    expect(parseDate('15 Mar 2026')).toBe('2026-03-15')
    expect(parseDate('Mar 15, 2026')).toBe('2026-03-15')
    expect(parseDate('15-Mar-26')).toBe('2026-03-15')
    expect(parseDate('3/15/26')).toBe('2026-03-15')
  })
  it('rejects impossible dates', () => {
    expect(parseDate('02/30/2026')).toBeNull()
    expect(parseDate('hello')).toBeNull()
  })
  it('detects day-first files', () => {
    expect(detectDateOrder(['13/03/2026', '01/02/2026']).order).toBe('DMY')
    expect(detectDateOrder(['03/13/2026', '01/02/2026']).order).toBe('MDY')
    expect(detectDateOrder(['01/02/2026', '03/04/2026']).ambiguous).toBe(true)
  })
})

describe('CSV: US checking export with a type and balance column', () => {
  const insp = inspect(sample('chase-checking.csv'), 'chase-checking.csv')
  it('finds the columns', () => {
    const m = insp.csv!.mapping!
    expect(insp.csv!.header[m.date]).toBe('Posting Date')
    expect(m.description.map((i) => insp.csv!.header[i])).toEqual(['Description'])
    expect(insp.csv!.header[m.amount!]).toBe('Amount')
    expect(insp.csv!.header[m.balance!]).toBe('Balance')
  })
  it('imports every row with signed cents', () => {
    expect(insp.rows).toHaveLength(18)
    expect(insp.rows[0]).toMatchObject({ date: '2026-03-01', amount: 315000, balance: 452118 })
    expect(insp.rows[1]!.amount).toBe(-185000)
  })
  it('flags the date order as ambiguous-free (day 13/14/15 present)', () => {
    expect(insp.dateOrder).toBe('MDY')
    expect(insp.dateOrderAmbiguous).toBe(false)
  })
})

describe('CSV: card export where charges are positive', () => {
  const insp = inspect(sample('amex-card.csv'), 'amex-card.csv')
  it('suggests inverting for a credit card', () => {
    expect(insp.rows).toHaveLength(10)
    expect(suggestInvert(insp.csv!.positiveShare, 'credit', insp.rows.length)).toBe(true)
    const flipped = rowsFor(insp, { invert: true }).rows
    expect(flipped.find((r) => r.description.startsWith('DELTA'))!.amount).toBe(-41260)
    expect(flipped.find((r) => r.description.startsWith('AUTOPAY'))!.amount).toBe(110000)
  })
})

describe('CSV: day-first export with a preamble and split debit/credit', () => {
  const insp = inspect(sample('bank-dmy.csv'), 'bank-dmy.csv')
  it('skips the preamble and reads DMY dates', () => {
    expect(insp.csv!.hadHeader).toBe(true)
    expect(insp.dateOrder).toBe('DMY')
    expect(insp.rows[0]).toMatchObject({ date: '2026-03-01', amount: 421055 })
    expect(insp.rows.find((r) => r.description.startsWith('MENULOG'))).toMatchObject({ date: '2026-03-13', amount: -3875 })
    expect(insp.rows).toHaveLength(6)
  })
})

describe('OFX and QIF', () => {
  it('parses SGML OFX with ids, currency and balance', () => {
    const insp = inspect(sample('statement.ofx'), 'statement.ofx')
    expect(insp.format).toBe('ofx')
    expect(insp.rows).toHaveLength(4)
    expect(insp.rows[1]).toMatchObject({ amount: -8412, fitid: '2026030201', description: 'WHOLE FOODS MKT AUSTIN TX' })
    expect(insp.ofx).toMatchObject({ currency: 'USD', accountType: 'checking', closing: { amount: 330010, date: '2026-03-15' } })
  })
  it('parses QIF', () => {
    const insp = inspect(sample('statement.qif'), 'statement.qif')
    expect(insp.format).toBe('qif')
    expect(insp.rows).toHaveLength(4)
    expect(insp.rows[3]).toMatchObject({ date: '2026-03-13', amount: -2765 })
  })
})

describe('transactions, dedupe and transfers', () => {
  const insp = inspect(sample('chase-checking.csv'), 'chase-checking.csv')
  const txs = toTransactions(insp.rows, { accountId: 'a1', source: 'csv', rules: [] })

  it('cleans merchants and categorises', () => {
    const by = (s: string) => txs.find((t) => t.description.startsWith(s))!
    expect(by('STARBUCKS')).toMatchObject({ merchant: 'Starbucks', categoryId: 'dining' })
    expect(by('WHOLE FOODS')).toMatchObject({ merchant: 'Whole Foods', categoryId: 'groceries' })
    expect(by('ACME CORP PAYROLL')).toMatchObject({ categoryId: 'salary' })
    expect(by('RENT PAYMENT')).toMatchObject({ categoryId: 'housing' })
    expect(by('NETFLIX')).toMatchObject({ merchant: 'Netflix', categoryId: 'subscriptions' })
    expect(by('DOORDASH')).toMatchObject({ merchant: 'DoorDash', categoryId: 'dining' })
    expect(by('Online Transfer')).toMatchObject({ categoryId: 'transfer' })
  })

  it('keeps identical same-day charges but drops a re-import', () => {
    expect(new Set(txs.map((t) => t.key)).size).toBe(txs.length)
    const again = toTransactions(insp.rows, { accountId: 'a1', source: 'csv', rules: [] })
    const { fresh, duplicates } = dedupe(txs, again)
    expect(fresh).toHaveLength(0)
    expect(duplicates).toHaveLength(txs.length)
  })

  it('imports only the new rows of an overlapping file', () => {
    const half = txs.slice(0, 9)
    const { fresh } = dedupe(half, txs)
    expect(fresh).toHaveLength(txs.length - 9)
  })

  it('pairs a card payment with the matching checking outflow across accounts', () => {
    const a = [{ id: 'x', accountId: 'chk', date: '2026-03-12', amount: -110000, categoryId: 'other' }]
    const b = [{ id: 'y', accountId: 'card', date: '2026-03-13', amount: 110000, categoryId: 'other' }]
    const pairs = pairTransfers([...a, ...b])
    expect(pairs.get('x')).toBe('transfer')
    expect(pairs.get('y')).toBe('transfer')
    expect(pairTransfers([{ ...a[0]!, accountId: 'card' }, ...b]).size).toBe(0)
  })

  it('infers the opening balance from a closing balance', () => {
    const closing = insp.rows[insp.rows.length - 1]!.balance!
    expect(inferOpeningBalance(closing, insp.rows)).toBe(452118 - 315000)
  })
})
