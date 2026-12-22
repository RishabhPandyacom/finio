import Papa from 'papaparse'
import type { Trade, TradeType } from '../types'
import { detectDateOrder, parseAmount, parseDate, type DateOrder } from './parse-values'

/**
 * Broker activity exports (Robinhood, Fidelity, Schwab, Vanguard, IBKR, Coinbase and most others) share a shape:
 * a date, a symbol, an action, a quantity and a price or amount. This finds those columns by name and reads
 * buys, sells and dividends. Everything else (deposits, interest, journal entries) is counted and skipped.
 */

export interface TradeMapping { date: number; symbol: number; action?: number; quantity?: number; price?: number; amount?: number; fees?: number[]; currency?: number }
export interface TradeAnalysis { header: string[]; rows: string[][]; mapping: TradeMapping | null; dateOrder: DateOrder; warnings: string[] }
export type ParsedTrade = Omit<Trade, 'id' | 'importId'>

const H = {
  date: [/^(trade|activity|run|transaction|execution)\s*date/i, /^date(\s*\(.*\))?$/i, /^timestamp$/i, /date/i],
  symbol: [/^(symbol|ticker)$/i, /^instrument$/i, /^asset$/i, /symbol|ticker/i, /^security(\s*id)?$/i],
  action: [/^(action|side)$/i, /^trans(action)?\s*(code|type)$/i, /^type$/i, /^activity(\s*type)?$/i, /action|type/i],
  quantity: [/^(quantity|qty|shares|units)$/i, /quantity|qty|shares|units/i],
  price: [/^price(\s*\(.*\))?$/i, /^(trade|execution|unit|share)\s*price/i, /^spot\s*price/i, /price/i],
  amount: [/^(net\s*)?amount(\s*\(.*\))?$/i, /^total(\s*\(.*\))?$/i, /^(proceeds|value|net\s*value)$/i, /amount|total/i],
  fees: [/^(fees?|commission)(\s*\(.*\))?$/i, /fee|commission/i],
  currency: [/^(currency|ccy)$/i, /currency/i],
}

const ACTIONS: [RegExp, TradeType][] = [
  [/reinvest/i, 'buy'],
  [/\b(div|dividend|cdiv|qualified dividend|distribution)\b/i, 'dividend'],
  [/^(buy|bought|purchase|bto|btc|b|market buy|limit buy|advanced trade buy|buy to open|you bought)\b/i, 'buy'],
  [/\b(buy|bought|purchase)\b/i, 'buy'],
  [/^(sell|sold|sale|sto|stc|s|market sell|limit sell|advanced trade sell|you sold)\b/i, 'sell'],
  [/\b(sell|sold|sale)\b/i, 'sell'],
]

export function actionOf(raw: string, qty?: number): TradeType | null {
  const s = raw.trim()
  for (const [re, t] of ACTIONS) if (re.test(s)) return t
  if (!s && qty !== undefined) return qty < 0 ? 'sell' : 'buy'
  return null
}

function find(header: string[], res: RegExp[], taken: Set<number>, not?: RegExp): number | undefined {
  for (const re of res) {
    const i = header.findIndex((h, k) => !taken.has(k) && re.test(h) && !not?.test(h))
    if (i >= 0) { taken.add(i); return i }
  }
  return undefined
}

export function analyseTrades(text: string, prefer: DateOrder = 'MDY'): TradeAnalysis {
  const all = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' }).data.map((r) => r.map((c) => String(c ?? '').trim()))
  // The header is the first row that names both a date and a symbol column (brokers often add a preamble).
  const hi = all.findIndex((r) => r.some((c) => H.date.some((re) => re.test(c))) && r.some((c) => H.symbol.some((re) => re.test(c))))
  if (hi < 0) return { header: [], rows: [], mapping: null, dateOrder: prefer, warnings: ['Could not find a header with a date and a symbol column.'] }
  const header = all[hi]!
  const rows = all.slice(hi + 1).filter((r) => r.length >= header.length - 2 && r.some(Boolean))
  const taken = new Set<number>()
  const date = find(header, H.date, taken)!
  const symbol = find(header, H.symbol, taken)!
  const m: TradeMapping = { date, symbol }
  m.quantity = find(header, H.quantity, taken)
  m.price = find(header, H.price, taken, /currency/i)
  m.amount = find(header, H.amount, taken, /currency|sub\s*total/i)
  // Brokers often split costs into commission and fees: add every such column.
  m.fees = header.map((h, k) => (!taken.has(k) && /^(fees?|commission)|\bfees?\b|commission/i.test(h) && !/total|inclusive|amount/i.test(h) ? k : -1)).filter((k) => k >= 0)
  m.fees.forEach((k) => taken.add(k))
  m.action = find(header, H.action, taken)
  m.currency = find(header, H.currency, taken)
  const warnings: string[] = []
  if (m.quantity === undefined) warnings.push('No quantity column found.')
  if (m.price === undefined && m.amount === undefined) warnings.push('No price or amount column found.')
  const det = detectDateOrder(rows.map((r) => r[date] ?? '').filter(Boolean).slice(0, 200), prefer)
  return { header, rows, mapping: warnings.length ? null : m, dateOrder: det.order, warnings }
}

const n = (s: string | undefined): number | undefined => {
  if (!s) return undefined
  const c = parseAmount(s)
  return c === null ? undefined : c / 100
}
// parseAmount works in cents; prices and quantities need full precision.
const dec = (s: string | undefined): number | undefined => {
  if (!s) return undefined
  const neg = /^\(.*\)$/.test(s.trim()) || /^-|−/.test(s.trim())
  const v = Number(s.replace(/[^0-9.]/g, ''))
  if (!s.replace(/[^0-9]/g, '') || !Number.isFinite(v)) return n(s)
  return neg ? -v : v
}

export function readTrades(a: TradeAnalysis, o: { mapping?: TradeMapping; dateOrder?: DateOrder; currency?: string } = {}): { trades: ParsedTrade[]; skipped: number } {
  const m = o.mapping ?? a.mapping
  if (!m) return { trades: [], skipped: a.rows.length }
  const order = o.dateOrder ?? a.dateOrder
  const out: ParsedTrade[] = []
  const seen = new Map<string, number>()
  // Crypto exchanges label the column "Asset" and list bare coins (BTC); markets quote them as pairs (BTC-USD).
  const cryptoFile = /^(asset|coin|currency\s*pair)$/i.test(a.header[m.symbol] ?? '')
  let skipped = 0
  for (const r of a.rows) {
    const date = parseDate(r[m.date], order)
    const symbol = (r[m.symbol] ?? '').toUpperCase().replace(/\s+/g, '')
    const qtyRaw = m.quantity !== undefined ? dec(r[m.quantity]) : undefined
    const type = actionOf(m.action !== undefined ? r[m.action] ?? '' : '', qtyRaw)
    if (!date || !symbol || !/^[A-Z0-9.^=-]{1,24}$/.test(symbol) || !type) { skipped++; continue }
    const qty = Math.abs(qtyRaw ?? 0)
    const amount = m.amount !== undefined ? Math.abs(dec(r[m.amount]) ?? 0) : 0
    const fees = (m.fees ?? []).reduce((a, k) => a + Math.abs(dec(r[k]) ?? 0), 0)
    let price = m.price !== undefined ? Math.abs(dec(r[m.price]) ?? 0) : 0
    if (type === 'dividend') {
      price = amount || price * (qty || 1)
      if (!price) { skipped++; continue }
    } else {
      if (!qty) { skipped++; continue }
      if (!price && amount) price = type === 'buy' ? (amount - fees) / qty : (amount + fees) / qty
      if (!price) { skipped++; continue }
    }
    const currency = (m.currency !== undefined && /^[A-Za-z]{3}$/.test(r[m.currency] ?? '') ? r[m.currency]! : o.currency ?? 'USD').toUpperCase()
    const sym = cryptoFile && !symbol.includes('-') ? `${symbol}-${currency}` : symbol
    const base = `${date}|${sym}|${type}|${qty}|${price.toFixed(6)}`
    const k = (seen.get(base) ?? 0) + 1
    seen.set(base, k)
    out.push({ symbol: sym, date, type, quantity: type === 'dividend' ? 0 : qty, price, fees, currency, key: `${base}|${k}` })
  }
  return { trades: out, skipped }
}
