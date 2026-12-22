import type { AssetKind } from '../../server/market'

export type { AssetKind }

/** All money is stored as integer cents. Negative = money out. Dates are ISO `YYYY-MM-DD` local dates. */

export type AccountType = 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan'

export interface Account {
  id: string
  name: string
  type: AccountType
  currency: string
  /** Balance before the first imported transaction, in cents. */
  openingBalance: number
  createdAt: number
  archived?: boolean
}

export type CategoryKind = 'expense' | 'income' | 'transfer'

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  kind: CategoryKind
  builtin?: boolean
}

export type TxSource = 'csv' | 'ofx' | 'qif' | 'manual' | 'demo'

export interface Transaction {
  id: string
  accountId: string
  date: string
  amount: number
  /** Raw bank description. */
  description: string
  /** Cleaned merchant name used for grouping and display. */
  merchant: string
  categoryId: string
  notes?: string
  tags?: string[]
  source: TxSource
  importId?: string
  /** Stable key for de-duplication across overlapping imports. */
  key: string
  /** True when the user set the category by hand (rules must not override it). */
  locked?: boolean
  /** Balance reported by the bank after this transaction, if the file had one. */
  balance?: number
}

export type RuleOp = 'contains' | 'equals' | 'startsWith' | 'regex'

export interface Rule {
  id: string
  field: 'merchant' | 'description'
  op: RuleOp
  value: string
  categoryId: string
  /** Optional sign filter. */
  direction?: 'in' | 'out'
  createdAt: number
  learned?: boolean
}

export interface Budget {
  id: string
  categoryId: string
  /** Monthly limit in cents. */
  amount: number
  rollover: boolean
}

export interface GoalContribution {
  id: string
  date: string
  amount: number
  note?: string
}

export interface Goal {
  id: string
  name: string
  target: number
  deadline?: string
  color: string
  icon: string
  contributions: GoalContribution[]
  createdAt: number
}

export interface ManualItem {
  id: string
  name: string
  kind: 'asset' | 'liability'
  /** Dated value history, oldest first. The latest entry is the current value (cents, always positive). */
  values: { date: string; value: number }[]
  note?: string
}

export interface ImportBatch {
  id: string
  filename: string
  accountId: string
  createdAt: number
  format: 'csv' | 'ofx' | 'qif'
  total: number
  added: number
  skipped: number
}

export type TradeType = 'buy' | 'sell' | 'dividend'

/**
 * One investment event. Market prices are decimals in the instrument's own currency (crypto can trade well below a cent),
 * and are converted to cents only when valued in the home currency.
 */
export interface Trade {
  id: string
  symbol: string
  date: string
  type: TradeType
  /** Units bought or sold. Ignored for dividends. */
  quantity: number
  /** Price per unit. For a dividend, the total cash received. */
  price: number
  fees: number
  currency: string
  note?: string
  importId?: string
  /** De-duplication key for imported trades. */
  key: string
}

/** What Finio knows about a symbol, cached so holdings render offline. `id` is the symbol. */
export interface Instrument { id: string; name: string; kind: AssetKind; currency: string; exchange?: string }

export interface WatchItem { id: string; addedAt: number }

export interface PriceAlert {
  id: string
  symbol: string
  op: 'above' | 'below'
  price: number
  createdAt: number
  triggeredAt?: number
}

export interface Settings {
  currency: string
  locale: string
  /** Default reading of ambiguous dates like 03/04/2026. */
  dateOrder: 'MDY' | 'DMY'
  theme: 'light' | 'dark' | 'system'
  onboarded: boolean
  demo: boolean
  /** Cents of buffer kept when computing safe-to-spend. */
  buffer: number
  /** Fetch live prices and news. Off keeps Finio fully offline. */
  liveMarkets: boolean
  /** Home stock market (an exchange id such as "GB" or "JP"): its indices, hours and news lead the Markets screen. Empty means detect it. */
  market: string
}

export interface Dataset {
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  rules: Rule[]
  budgets: Budget[]
  goals: Goal[]
  items: ManualItem[]
  batches: ImportBatch[]
  trades: Trade[]
  instruments: Instrument[]
  watchlist: WatchItem[]
  alerts: PriceAlert[]
  settings: Settings
}

export const DEFAULT_SETTINGS: Settings = {
  currency: 'USD',
  locale: 'en-US',
  dateOrder: 'MDY',
  theme: 'system',
  onboarded: false,
  demo: false,
  buffer: 50000,
  liveMarkets: true,
  market: '',
}
