import type { ISODate } from '../dates'

export interface RawTx {
  date: ISODate
  /** Cents, negative = money out. */
  amount: number
  description: string
  /** Running balance after this row when the file carries one. */
  balance?: number
  /** Bank-issued unique id (OFX FITID). The best de-duplication key there is. */
  fitid?: string
}

export type FileFormat = 'csv' | 'ofx' | 'qif'
