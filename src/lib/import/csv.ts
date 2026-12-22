import Papa from 'papaparse'
import type { ISODate } from '../dates'
import { detectDateOrder, parseAmount, parseDate, type DateOrder } from './parse-values'
import type { RawTx } from './types'

export interface ColumnMapping {
  date: number
  /** One or more columns joined into the description (e.g. payee + memo). */
  description: number[]
  /** A single signed amount column… */
  amount?: number
  /** …or separate money-out / money-in columns. */
  debit?: number
  credit?: number
  balance?: number
  /** A column such as "Type" holding Debit/Credit words for unsigned amounts. */
  type?: number
}

export interface CsvAnalysis {
  header: string[]
  /** Data rows (header and preamble removed). */
  rows: string[][]
  mapping: ColumnMapping | null
  dateOrder: DateOrder
  dateOrderAmbiguous: boolean
  delimiter: string
  hadHeader: boolean
  /** Share of parsed amounts that are positive (a hint that charges are exported as positives). */
  positiveShare: number
  warnings: string[]
}

const HINTS = {
  date: /(trans(action)?\s*date|^date$|posted|post\s*date|booking|value\s*date|^date\b|\bdate\b|\btime\b)/i,
  description: /(desc|narrat|payee|merchant|details?|particulars?|memo|reference|^name$|transaction$|text)/i,
  amount: /(^amount$|amount|^amt$|^value$|^sum$)/i,
  debit: /(debit|withdraw|paid\s*out|money\s*out|outflow|spent|charge)/i,
  credit: /(credit|deposit|paid\s*in|money\s*in|inflow|received|payment)/i,
  balance: /(balance|^bal$|running)/i,
  type: /(^type$|dr\s*\/?\s*cr|debit\s*\/?\s*credit|^direction$|trans(action)?\s*type|^indicator$)/i,
  skip: /(check|cheque|number|^#$|^id$|status|currency|category|account|card|location|^ref)/i,
}

const norm = (s: string): string => s.replace(/^﻿/, '').trim()

export function analyseCsv(text: string, prefer: DateOrder = 'MDY'): CsvAnalysis {
  const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' })
  const all = parsed.data.map((r) => r.map((c) => norm(String(c ?? ''))))
  const delimiter = parsed.meta.delimiter
  const warnings: string[] = []

  const width = Math.max(0, ...all.slice(0, 50).map((r) => r.length))
  const looksLikeData = (r: string[]): boolean => r.some((c) => parseDate(c, prefer) !== null) && r.some((c) => parseAmount(c) !== null)

  // Find the header: the row right above the first data-looking row, skipping bank preambles.
  let firstData = all.findIndex(looksLikeData)
  if (firstData < 0) {
    return { header: [], rows: [], mapping: null, dateOrder: prefer, dateOrderAmbiguous: false, delimiter, hadHeader: false, positiveShare: 0, warnings: ['No rows with both a date and an amount were found.'] }
  }
  let hadHeader = false
  let header: string[] = Array.from({ length: width }, (_, i) => `Column ${i + 1}`)
  for (let i = firstData - 1; i >= Math.max(0, firstData - 6); i--) {
    const r = all[i]!
    const filled = r.filter(Boolean).length
    if (filled >= 2 && !looksLikeData(r) && r.every((c) => !c || parseAmount(c) === null)) {
      header = Array.from({ length: width }, (_, k) => r[k] || `Column ${k + 1}`)
      hadHeader = true
      break
    }
  }
  if (!hadHeader && firstData === 0) warnings.push('No header row detected; columns were guessed from their contents.')

  const rows = all.slice(firstData).filter((r) => looksLikeData(r) || r.filter(Boolean).length >= 3)
  const sample = rows.slice(0, 300)

  // Column statistics
  const cols = Array.from({ length: width }, (_, c) => {
    const vals = sample.map((r) => r[c] ?? '').filter(Boolean)
    const n = Math.max(1, vals.length)
    const dateRate = vals.filter((v) => parseDate(v, prefer) ?? parseDate(v, prefer === 'MDY' ? 'DMY' : 'MDY')).length / n
    const amountVals = vals.map((v) => parseAmount(v))
    const numRate = amountVals.filter((v) => v !== null).length / n
    const hasLetters = vals.filter((v) => /[A-Za-z]{3,}/.test(v)).length / n
    const avgLen = vals.reduce((a, v) => a + v.length, 0) / n
    const distinct = new Set(vals).size
    const typeish = vals.length > 0 && vals.every((v) => /^(debit|credit|dr|cr|d|c|withdrawal|deposit|purchase|sale|payment|refund|fee|interest|transfer)$/i.test(v))
    return { c, name: header[c] ?? '', vals, dateRate, numRate, hasLetters, avgLen, distinct, typeish, filled: vals.length / Math.max(1, sample.length) }
  })

  // Date: prefer a transaction date over a post date, then the best-parsing column.
  const dateCols = cols.filter((c) => c.dateRate >= 0.8 && c.filled > 0.5)
  dateCols.sort((a, b) => scoreDate(b.name) - scoreDate(a.name) || b.dateRate - a.dateRate || a.c - b.c)
  const dateCol = dateCols[0]
  if (!dateCol) {
    return { header, rows, mapping: null, dateOrder: prefer, dateOrderAmbiguous: false, delimiter, hadHeader, positiveShare: 0, warnings: [...warnings, 'Could not find a date column.'] }
  }
  const det = detectDateOrder(dateCol.vals, prefer)

  const numeric = cols.filter((c) => c.c !== dateCol.c && c.numRate >= 0.8 && c.hasLetters < 0.2 && c.dateRate < 0.5)
  const balanceCol = numeric.find((c) => HINTS.balance.test(c.name))
  const candidates = numeric.filter((c) => c !== balanceCol)

  let amount: number | undefined, debit: number | undefined, credit: number | undefined
  const debitC = candidates.find((c) => HINTS.debit.test(c.name) && !HINTS.amount.test(c.name))
  const creditC = candidates.find((c) => HINTS.credit.test(c.name) && c !== debitC && !HINTS.amount.test(c.name))
  const amountC = candidates.find((c) => HINTS.amount.test(c.name) && !HINTS.debit.test(c.name)) ?? undefined
  if (amountC) amount = amountC.c
  else if (debitC && creditC) { debit = debitC.c; credit = creditC.c }
  else if (debitC && !creditC) { debit = debitC.c }
  else if (candidates.length) {
    // No names to go on: the numeric column with the most distinct values is the amount.
    amount = [...candidates].sort((a, b) => b.distinct - a.distinct)[0]!.c
  }
  if (amount === undefined && debit === undefined && credit === undefined) warnings.push('Could not find an amount column.')

  const typeC = cols.find((c) => c.typeish && c.c !== dateCol.c) ?? cols.find((c) => HINTS.type.test(c.name) && c.hasLetters > 0.5 && c.distinct <= 6)

  // Description: text columns, hinted ones first; join a memo onto a short payee.
  const used = new Set([dateCol.c, amount, debit, credit, balanceCol?.c, typeC?.c].filter((x): x is number => x !== undefined))
  const textCols = cols.filter((c) => !used.has(c.c) && c.hasLetters >= 0.5 && c.filled > 0.4 && !c.typeish)
  const hinted = textCols.filter((c) => HINTS.description.test(c.name) && !HINTS.skip.test(c.name))
  const pool = hinted.length ? hinted : textCols.filter((c) => !HINTS.skip.test(c.name))
  const ordered = [...pool].sort((a, b) => descScore(b) - descScore(a))
  const description = ordered.length ? [ordered[0]!.c, ...(ordered[1] && ordered[0]!.avgLen < 14 ? [ordered[1].c] : [])] : []
  if (!description.length) warnings.push('Could not find a description column.')

  const mapping: ColumnMapping | null = description.length && (amount !== undefined || debit !== undefined || credit !== undefined)
    ? { date: dateCol.c, description, amount, debit, credit, balance: balanceCol?.c, type: typeC?.c }
    : null

  const amounts = mapping ? extractRows({ header, rows, mapping, dateOrder: det.order }).rows.map((r) => r.amount) : []
  const positiveShare = amounts.length ? amounts.filter((a) => a > 0).length / amounts.length : 0

  return { header, rows, mapping, dateOrder: det.order, dateOrderAmbiguous: det.ambiguous, delimiter, hadHeader, positiveShare, warnings }
}

const scoreDate = (name: string): number => (/trans/i.test(name) ? 3 : /^date$/i.test(name) ? 2 : /post/i.test(name) ? 0 : 1)
const descScore = (c: { name: string; avgLen: number; distinct: number }): number =>
  (/desc|payee|merchant|narr|detail|particular/i.test(c.name) ? 100 : /memo|note|ref/i.test(c.name) ? 10 : 0) + Math.min(c.avgLen, 40) + Math.min(c.distinct, 50) / 10

export interface ExtractOptions {
  header: string[]
  rows: string[][]
  mapping: ColumnMapping
  dateOrder: DateOrder
  /** Flip every sign (credit-card exports that list charges as positive). */
  invert?: boolean
}

const OUT_WORDS = /^(debit|dr|d|withdrawal|purchase|sale|payment|fee|charge|interest charge)$/i

export function extractRows(o: ExtractOptions): { rows: RawTx[]; skipped: number } {
  const { rows, mapping: m, dateOrder, invert } = o
  const out: RawTx[] = []
  let skipped = 0
  for (const r of rows) {
    const date: ISODate | null = parseDate(r[m.date], dateOrder)
    if (!date) { skipped++; continue }
    let amount: number | null = null
    if (m.amount !== undefined) amount = parseAmount(r[m.amount])
    if (m.debit !== undefined || m.credit !== undefined) {
      const d = m.debit !== undefined ? parseAmount(r[m.debit]) : null
      const c = m.credit !== undefined ? parseAmount(r[m.credit]) : null
      if (d !== null || c !== null) amount = (c ?? 0) - Math.abs(d ?? 0)
    }
    if (amount === null) { skipped++; continue }
    if (m.type !== undefined && m.amount !== undefined) {
      const t = (r[m.type] ?? '').trim()
      if (t) amount = OUT_WORDS.test(t) ? -Math.abs(amount) : /^(credit|cr|c|deposit|refund|interest)$/i.test(t) ? Math.abs(amount) : amount
    }
    if (invert) amount = -amount
    const description = m.description.map((i) => r[i] ?? '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
    if (!description) { skipped++; continue }
    const balance = m.balance !== undefined ? parseAmount(r[m.balance]) ?? undefined : undefined
    out.push({ date, amount, description, balance })
  }
  return { rows: out, skipped }
}
