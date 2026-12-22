import type { Category } from './types'

/** Sixteen category colours tuned to hold contrast on both the light and the night canvas. */
export const PALETTE = [
  '#5266eb', '#22a6b3', '#e08e45', '#d1568a', '#7b5fd1', '#3fa772', '#c9a227', '#e0605a',
  '#4f9de0', '#8a6f5a', '#6c7a89', '#b0558f', '#2f8f9d', '#94a63a', '#d67f9e', '#5b6bc0',
] as const

export const UNCATEGORISED = 'other'
export const TRANSFER = 'transfer'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'salary', name: 'Paycheck', color: '#3fa772', icon: 'Briefcase', kind: 'income', builtin: true },
  { id: 'other-income', name: 'Other income', color: '#94a63a', icon: 'HandCoins', kind: 'income', builtin: true },
  { id: 'housing', name: 'Housing', color: '#5266eb', icon: 'House', kind: 'expense', builtin: true },
  { id: 'utilities', name: 'Utilities', color: '#2f8f9d', icon: 'Zap', kind: 'expense', builtin: true },
  { id: 'groceries', name: 'Groceries', color: '#3fa772', icon: 'ShoppingBasket', kind: 'expense', builtin: true },
  { id: 'dining', name: 'Dining & coffee', color: '#e08e45', icon: 'UtensilsCrossed', kind: 'expense', builtin: true },
  { id: 'transport', name: 'Transport', color: '#4f9de0', icon: 'Car', kind: 'expense', builtin: true },
  { id: 'shopping', name: 'Shopping', color: '#d1568a', icon: 'ShoppingBag', kind: 'expense', builtin: true },
  { id: 'health', name: 'Health', color: '#e0605a', icon: 'HeartPulse', kind: 'expense', builtin: true },
  { id: 'entertainment', name: 'Entertainment', color: '#7b5fd1', icon: 'Clapperboard', kind: 'expense', builtin: true },
  { id: 'subscriptions', name: 'Subscriptions', color: '#b0558f', icon: 'Repeat', kind: 'expense', builtin: true },
  { id: 'travel', name: 'Travel', color: '#22a6b3', icon: 'Plane', kind: 'expense', builtin: true },
  { id: 'education', name: 'Education', color: '#c9a227', icon: 'GraduationCap', kind: 'expense', builtin: true },
  { id: 'insurance', name: 'Insurance', color: '#6c7a89', icon: 'ShieldCheck', kind: 'expense', builtin: true },
  { id: 'personal', name: 'Personal care', color: '#d67f9e', icon: 'Sparkles', kind: 'expense', builtin: true },
  { id: 'gifts', name: 'Gifts & giving', color: '#8a6f5a', icon: 'Gift', kind: 'expense', builtin: true },
  { id: 'fees', name: 'Fees & interest', color: '#5b6bc0', icon: 'Receipt', kind: 'expense', builtin: true },
  { id: UNCATEGORISED, name: 'Other', color: '#8b8fa3', icon: 'CircleDashed', kind: 'expense', builtin: true },
  { id: TRANSFER, name: 'Transfers', color: '#9aa0b4', icon: 'ArrowLeftRight', kind: 'transfer', builtin: true },
  { id: 'savings', name: 'Savings & investing', color: '#2f8f9d', icon: 'PiggyBank', kind: 'transfer', builtin: true },
]

export const categoryMap = (cats: readonly Category[]): Map<string, Category> => new Map(cats.map((c) => [c.id, c]))

/** Spending = money out of expense categories. Transfers and income never count as spending. */
export const isSpendCategory = (c: Category | undefined): boolean => !!c && c.kind === 'expense'
