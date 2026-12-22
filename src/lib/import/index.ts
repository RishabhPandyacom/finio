import { categorise, cleanMerchant } from '../merchants'
import { TRANSFER } from '../categories'
import { diffDays } from '../dates'
import { uid } from '../id'
import type { Rule, Transaction, TxSource } from '../types'
import { analyseCsv, extractRows, type ColumnMapping, type CsvAnalysis } from './csv'
import { isOfx, parseOfx, type OfxResult } from './ofx'
import { normDesc, type DateOrder } from './parse-values'
import { isQif, parseQif } from './qif'
import type { FileFormat, RawTx } from './types'

export type { ColumnMapping, CsvAnalysis, DateOrder, FileFormat, RawTx, OfxResult }

export interface Inspection {
  format: FileFormat
  filename: string
  csv?: CsvAnalysis
  ofx?: OfxResult
  /** Rows ready to import for OFX and QIF; for CSV call `rowsFor`. */
  rows: RawTx[]
  skipped: number
  dateOrder: DateOrder
  dateOrderAmbiguous: boolean
  warnings: string[]
}

export function detectFormat(text: string, filename = ''): FileFormat {
  if (isOfx(text) || /\.(ofx|qfx)$/i.test(filename)) return 'ofx'
  if (isQif(text) || /\.qif$/i.test(filename)) return 'qif'
  return 'csv'
}

/** Read a statement file and work out its structure. Nothing is saved. */
export function inspect(text: string, filename: string, prefer: DateOrder = 'MDY'): Inspection {
  const format = detectFormat(text, filename)
  if (format === 'ofx') {
    const ofx = parseOfx(text)
    return { format, filename, ofx, rows: ofx.rows, skipped: ofx.skipped, dateOrder: prefer, dateOrderAmbiguous: false, warnings: ofx.rows.length ? [] : ['No transactions found in this OFX file.'] }
  }
  if (format === 'qif') {
    const q = parseQif(text, prefer)
    return { format, filename, rows: q.rows, skipped: q.skipped, dateOrder: q.dateOrder, dateOrderAmbiguous: q.dateOrderAmbiguous, warnings: q.rows.length ? [] : ['No transactions found in this QIF file.'] }
  }
  const csv = analyseCsv(text, prefer)
  const rows = csv.mapping ? extractRows({ header: csv.header, rows: csv.rows, mapping: csv.mapping, dateOrder: csv.dateOrder }) : { rows: [], skipped: csv.rows.length }
  return { format, filename, csv, rows: rows.rows, skipped: rows.skipped, dateOrder: csv.dateOrder, dateOrderAmbiguous: csv.dateOrderAmbiguous, warnings: csv.warnings }
}

/** Re-extract CSV rows after the user changes the mapping, date order or sign. */
export function rowsFor(insp: Inspection, o: { mapping?: ColumnMapping; dateOrder?: DateOrder; invert?: boolean }): { rows: RawTx[]; skipped: number } {
  if (insp.format !== 'csv' || !insp.csv) {
    return { rows: o.invert ? insp.rows.map((r) => ({ ...r, amount: -r.amount })) : insp.rows, skipped: insp.skipped }
  }
  const mapping = o.mapping ?? insp.csv.mapping
  if (!mapping) return { rows: [], skipped: insp.csv.rows.length }
  return extractRows({ header: insp.csv.header, rows: insp.csv.rows, mapping, dateOrder: o.dateOrder ?? insp.dateOrder, invert: o.invert })
}

export interface BuildCtx {
  accountId: string
  importId?: string
  source: TxSource
  rules: readonly Rule[]
}

/** Turn raw rows into transactions: clean merchants, categorise, and compute stable de-duplication keys. */
export function toTransactions(rows: readonly RawTx[], ctx: BuildCtx): Transaction[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const merchant = cleanMerchant(r.description)
    const base = r.fitid ? `${ctx.accountId}|fit|${r.fitid}` : `${ctx.accountId}|${r.date}|${r.amount}|${normDesc(r.description)}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    const cat = categorise({ merchant, description: r.description, amount: r.amount }, ctx.rules)
    return {
      id: uid(),
      accountId: ctx.accountId,
      date: r.date,
      amount: r.amount,
      description: r.description,
      merchant,
      categoryId: cat.categoryId,
      source: ctx.source,
      importId: ctx.importId,
      key: r.fitid ? base : `${base}|${n}`,
      balance: r.balance,
    }
  })
}

/** Drop transactions already stored. Identical same-day charges are kept: the nth copy matches the nth copy. */
export function dedupe(existing: readonly Transaction[], incoming: readonly Transaction[]): { fresh: Transaction[]; duplicates: Transaction[] } {
  const have = new Set(existing.map((t) => t.key))
  const fresh: Transaction[] = []
  const duplicates: Transaction[] = []
  for (const t of incoming) (have.has(t.key) ? duplicates : fresh).push(t)
  return { fresh, duplicates }
}

/** Opening balance that makes the running balance land on `closing` after all `txs`. */
export function inferOpeningBalance(closing: number, txs: readonly { amount: number }[]): number {
  return closing - txs.reduce((a, t) => a + t.amount, 0)
}

/**
 * Money moving between the user's own accounts is not spending. Pair an outflow with an equal inflow
 * in a different account within three days and mark both as transfers (unless the user set a category).
 */
export function pairTransfers<T extends Pick<Transaction, 'id' | 'accountId' | 'date' | 'amount' | 'locked' | 'categoryId'>>(txs: readonly T[]): Map<string, string> {
  const byAmount = new Map<number, T[]>()
  for (const t of txs) {
    if (t.locked || t.amount === 0) continue
    const list = byAmount.get(Math.abs(t.amount)) ?? []
    list.push(t)
    byAmount.set(Math.abs(t.amount), list)
  }
  const out = new Map<string, string>()
  for (const list of byAmount.values()) {
    const outs = list.filter((t) => t.amount < 0).sort((a, b) => a.date.localeCompare(b.date))
    const ins = list.filter((t) => t.amount > 0).sort((a, b) => a.date.localeCompare(b.date))
    const used = new Set<string>()
    for (const o of outs) {
      const match = ins.find((i) => !used.has(i.id) && i.accountId !== o.accountId && Math.abs(diffDays(i.date, o.date)) <= 3)
      if (match) { used.add(match.id); out.set(o.id, TRANSFER); out.set(match.id, TRANSFER) }
    }
  }
  return out
}

/** True when most amounts are positive, which suggests charges were exported as positives. */
export function suggestInvert(positiveShare: number, accountType: string, count: number): boolean {
  if (count < 5) return false
  if (accountType === 'credit') return positiveShare >= 0.6
  return positiveShare >= 0.95
}
