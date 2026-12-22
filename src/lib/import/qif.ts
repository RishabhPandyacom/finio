import { detectDateOrder, parseAmount, parseDate, type DateOrder } from './parse-values'
import type { RawTx } from './types'

export function isQif(text: string): boolean {
  return /^!Type:/im.test(text) || /^!Account/im.test(text)
}

interface Rec { d?: string; t?: string; p?: string; m?: string; n?: string }

export function parseQif(text: string, prefer: DateOrder = 'MDY'): { rows: RawTx[]; skipped: number; dateOrder: DateOrder; dateOrderAmbiguous: boolean } {
  const recs: Rec[] = []
  let cur: Rec = {}
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue
    const code = line[0]!
    const val = line.slice(1).trim()
    if (code === '!') continue
    if (code === '^') { if (cur.d || cur.t) recs.push(cur); cur = {}; continue }
    if (code === 'D') cur.d = val
    else if (code === 'T' || code === 'U') cur.t = cur.t ?? val
    else if (code === 'P') cur.p = val
    else if (code === 'M') cur.m = val
    else if (code === 'N') cur.n = val
  }
  if (cur.d || cur.t) recs.push(cur)
  const det = detectDateOrder(recs.map((r) => r.d ?? ''), prefer)
  const rows: RawTx[] = []
  let skipped = 0
  for (const r of recs) {
    const date = parseDate(r.d, det.order)
    const amount = parseAmount(r.t)
    const description = [r.p, r.m && r.m !== r.p ? r.m : ''].filter(Boolean).join(' ').trim()
    if (!date || amount === null || !description) { skipped++; continue }
    rows.push({ date, amount, description })
  }
  return { rows, skipped, dateOrder: det.order, dateOrderAmbiguous: det.ambiguous }
}
