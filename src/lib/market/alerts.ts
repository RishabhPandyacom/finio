import type { PriceAlert } from '../types'

/** Alerts that fire at this price: armed ones whose condition now holds. */
export function due(alerts: readonly PriceAlert[], prices: Readonly<Record<string, number | undefined>>): PriceAlert[] {
  return alerts.filter((a) => {
    if (a.triggeredAt) return false
    const p = prices[a.symbol]
    if (p === undefined) return false
    return a.op === 'above' ? p >= a.price : p <= a.price
  })
}

export const describeAlert = (a: PriceAlert, fmt: (n: number) => string): string => `${a.symbol} ${a.op === 'above' ? 'rises above' : 'falls below'} ${fmt(a.price)}`
