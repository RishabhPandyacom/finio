import { isValidYMD, iso } from '../dates'
import { parseAmount } from './parse-values'
import type { RawTx } from './types'

export interface OfxResult {
  rows: RawTx[]
  skipped: number
  currency?: string
  accountId?: string
  accountType?: 'checking' | 'savings' | 'credit' | 'investment'
  /** Ledger balance at the statement date. */
  closing?: { amount: number; date: string }
}

/** Value of an OFX tag in either SGML (`<TAG>value`) or XML (`<TAG>value</TAG>`) form. */
function tag(block: string, name: string): string | undefined {
  const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block)
  return m ? m[1]!.trim() : undefined
}

function ofxDate(s: string | undefined): string | null {
  const m = s ? /^(\d{4})(\d{2})(\d{2})/.exec(s) : null
  if (!m) return null
  return isValidYMD(+m[1]!, +m[2]!, +m[3]!) ? iso(+m[1]!, +m[2]!, +m[3]!) : null
}

const decode = (s: string): string => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")

export function isOfx(text: string): boolean {
  return /<OFX>/i.test(text) || /^OFXHEADER:/m.test(text)
}

export function parseOfx(text: string): OfxResult {
  const rows: RawTx[] = []
  let skipped = 0
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|<\/CCSTMTRS>|<\/STMTRS>|$)/gi) ?? []
  for (const b of blocks) {
    const date = ofxDate(tag(b, 'DTPOSTED'))
    const amount = parseAmount(tag(b, 'TRNAMT'))
    const name = decode(tag(b, 'NAME') ?? '')
    const memo = decode(tag(b, 'MEMO') ?? '')
    const description = [name, memo && memo !== name ? memo : ''].filter(Boolean).join(' ').trim()
    if (!date || amount === null || !description) { skipped++; continue }
    rows.push({ date, amount, description, fitid: tag(b, 'FITID') })
  }
  const bal = /<LEDGERBAL>[\s\S]*?(?:<\/LEDGERBAL>|$)/i.exec(text)?.[0]
  const closingAmt = bal ? parseAmount(tag(bal, 'BALAMT')) : null
  const closingDate = bal ? ofxDate(tag(bal, 'DTASOF')) : null
  const typeRaw = (tag(text, 'ACCTTYPE') ?? '').toUpperCase()
  return {
    rows,
    skipped,
    currency: tag(text, 'CURDEF'),
    accountId: tag(text, 'ACCTID'),
    accountType: /<CCSTMTRS>/i.test(text) ? 'credit' : typeRaw === 'SAVINGS' ? 'savings' : typeRaw === 'CHECKING' ? 'checking' : /<INVSTMTRS>/i.test(text) ? 'investment' : undefined,
    closing: closingAmt !== null && closingDate ? { amount: closingAmt, date: closingDate } : undefined,
  }
}
