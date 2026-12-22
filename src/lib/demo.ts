import { DEFAULT_CATEGORIES } from './categories'
import { demoInvestments } from './demoInvest'
import { addDays, addMonths, diffDays, iso, monthKey, parts, weekday } from './dates'
import { uid } from './id'
import { pairTransfers, toTransactions } from './import'
import type { RawTx } from './import/types'
import { toCents } from './money'
import { DEFAULT_SETTINGS, type Account, type Budget, type Dataset, type Goal, type ManualItem, type Transaction } from './types'

/** Small deterministic PRNG so demo data (and the tests that read it) never changes between runs. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const IDS = { chk: 'demo-checking', sav: 'demo-savings', card: 'demo-card' }

/**
 * Fifteen months of believable activity for a young professional: biweekly pay, rent, bills, a card with a
 * price-hiked subscription and a lapsed one, two trips, a one-off big purchase and a double charge.
 */
export function generateDemo(asOf: string, seed = 7): Dataset {
  const rand = rng(seed)
  const between = (lo: number, hi: number): number => lo + rand() * (hi - lo)
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
  const start = addMonths(iso(parts(asOf).y, parts(asOf).m, 1), -14)
  const raw: Record<string, RawTx[]> = { [IDS.chk]: [], [IDS.sav]: [], [IDS.card]: [] }
  const add = (acct: string, date: string, dollars: number, description: string): void => {
    if (date >= start && date <= asOf) raw[acct]!.push({ date, amount: toCents(dollars), description })
  }

  // Paychecks: every other Friday.
  let pay = start
  while (weekday(pay) !== 5) pay = addDays(pay, 1)
  for (; pay <= asOf; pay = addDays(pay, 14)) add(IDS.chk, pay, 2850, 'ACME CORP PAYROLL PPD ID 1234567')

  const lastMonthStart = iso(parts(asOf).y, parts(asOf).m, 1)
  const bigPurchaseDate = addDays(addMonths(lastMonthStart, -1), 4)
  const trips = [addMonths(lastMonthStart, -9), addMonths(lastMonthStart, -3)]
  const monthsFrom = diffDays(asOf, start) / 30.44

  for (let m = 0; m <= Math.ceil(monthsFrom); m++) {
    const ms = addMonths(start, m)
    const at = (day: number): string => iso(parts(ms).y, parts(ms).m, Math.min(day, 28))
    const monthsAgo = Math.round(diffDays(lastMonthStart, ms) / 30.44)
    add(IDS.chk, at(1), -1850, 'RENT PAYMENT ELMWOOD APTS')
    add(IDS.chk, at(2), -400, 'ONLINE TRANSFER TO SAVINGS')
    add(IDS.sav, at(2), 400, 'ONLINE TRANSFER FROM CHECKING')
    add(IDS.sav, at(28), Number(between(3.5, 9).toFixed(2)), 'INTEREST PAID')
    add(IDS.chk, at(5), -112.4, 'GEICO INSURANCE PREMIUM')
    add(IDS.chk, at(8), -24.99, 'PLANET FITNESS CLUB FEE')
    add(IDS.chk, at(10), -Number(between(62, 138).toFixed(2)), 'AUSTIN ENERGY UTILITY BILL')
    add(IDS.chk, at(15), -69.99, 'XFINITY INTERNET')
    add(IDS.chk, at(20), -85, 'VERIZON WIRELESS PAYMENT')
    // Subscriptions on the card. Netflix rises 5 months ago; Adobe stops 4 months ago.
    add(IDS.card, at(3), monthsAgo > 5 ? -15.49 : -17.99, 'NETFLIX.COM 866-579-7172 CA')
    add(IDS.card, at(6), -11.99, 'SPOTIFY USA 877-7781161 NY')
    add(IDS.card, at(9), -2.99, 'APPLE.COM/BILL 866-712-7753 CA ICLOUD')
    add(IDS.card, at(12), -20, 'OPENAI *CHATGPT SUBSCR SAN FRANCISCO')
    add(IDS.card, at(14), -17.99, 'HULU 877-8244858 CA')
    add(IDS.card, at(17), -17, 'NYTIMES DIGITAL SUBSCRIPTION')
    if (monthsAgo >= 4) add(IDS.card, at(21), -59.99, 'ADOBE *CREATIVE CLOUD 408-536-6000')

    // Everyday spending, day by day.
    const dim = 28
    for (let d = 1; d <= dim; d++) {
      const date = at(d)
      const dow = weekday(date)
      if (dow >= 1 && dow <= 5 && rand() < 0.55) add(IDS.card, date, -Number(between(5.25, 7.8).toFixed(2)), 'STARBUCKS STORE 12345 AUSTIN TX')
      if (rand() < 0.1) add(IDS.chk, date, -Number(between(48, 132).toFixed(2)), pick(['WHOLE FOODS MKT #10234 AUSTIN TX', "TRADER JOE'S #123 AUSTIN TX", 'COSTCO WHSE #0123 AUSTIN TX', 'H-E-B #451 AUSTIN TX']))
      if (rand() < 0.07) add(IDS.chk, date, -Number(between(12, 30).toFixed(2)), "TRADER JOE'S #123 AUSTIN TX")
      if (rand() < 0.14) add(IDS.card, date, -Number(between(12, 58).toFixed(2)), pick(['CHIPOTLE 2012 AUSTIN TX', 'DOORDASH*TACO DELIGHT CA', 'UBER EATS HELP.UBER.COM', 'PANDA EXPRESS #2231 AUSTIN TX', 'SQ *EAST SIDE KING AUSTIN TX', 'SWEETGREEN AUSTIN TX']))
      if (rand() < 0.1) add(IDS.chk, date, -Number(between(38, 56).toFixed(2)), 'SHELL OIL 57444212345 AUSTIN TX')
      if (rand() < 0.08) add(IDS.card, date, -Number(between(9, 24).toFixed(2)), 'UBER   *TRIP HELP.UBER.COM CA')
      if (rand() < 0.1) add(IDS.card, date, -Number(between(14, 92).toFixed(2)), pick(['AMAZON MKTPL*2K4RT81 AMZN.COM/BILL WA', 'AMZN MKTP US*3H7YU22', 'TARGET 00012345 AUSTIN TX']))
      if (rand() < 0.04) add(IDS.card, date, -Number(between(18, 64).toFixed(2)), pick(['CVS/PHARMACY #04512 AUSTIN TX', 'KAISER PERMANENTE COPAY', 'WALGREENS #3321 AUSTIN TX']))
      if (rand() < 0.03) add(IDS.card, date, -Number(between(18, 70).toFixed(2)), pick(['AMC THEATRES 0123 AUSTIN TX', 'TICKETMASTER AUSTIN TX', 'STEAM PURCHASE']))
      if (rand() < 0.012) add(IDS.chk, date, -Number(between(25, 80).toFixed(2)), 'GOFUNDME DONATION')
    }
    // Card statement paid from checking.
    const spentThisMonth = Math.round(
      raw[IDS.card]!.filter((t) => monthKey(t.date) === monthKey(ms) && t.amount < 0).reduce((a, t) => a - t.amount, 0),
    ) / 100
    if (spentThisMonth > 0) {
      const payDay = addMonths(iso(parts(ms).y, parts(ms).m, 25), 0)
      add(IDS.chk, payDay, -spentThisMonth, 'CHASE CARD AUTOPAY')
      add(IDS.card, addDays(payDay, 1), spentThisMonth, 'PAYMENT THANK YOU')
    }
  }

  for (const [i, t] of trips.entries()) {
    add(IDS.card, t, -Number((412 + i * 36).toFixed(2)), 'DELTA AIR LINES ATLANTA GA')
    add(IDS.card, addDays(t, 1), -Number((640 + i * 90).toFixed(2)), 'AIRBNB * HM8XK2 SAN FRANCISCO CA')
    add(IDS.card, addDays(t, 2), -8.4, 'FOREIGN TRANSACTION FEE')
    add(IDS.card, addDays(t, 3), -138.2, 'HERTZ RENT A CAR')
  }
  add(IDS.card, bigPurchaseDate, -1899, 'APPLE STORE R123 AUSTIN TX')
  add(IDS.card, addDays(asOf, -6), -31.15, 'UBER EATS HELP.UBER.COM')
  add(IDS.card, addDays(asOf, -6), -31.15, 'UBER EATS HELP.UBER.COM')

  const accounts: Account[] = [
    { id: IDS.chk, name: 'Everyday Checking', type: 'checking', currency: 'USD', openingBalance: toCents(3200), createdAt: Date.now() },
    { id: IDS.sav, name: 'High-yield Savings', type: 'savings', currency: 'USD', openingBalance: toCents(11500), createdAt: Date.now() },
    { id: IDS.card, name: 'Rewards Card', type: 'credit', currency: 'USD', openingBalance: toCents(-640), createdAt: Date.now() },
  ]
  const batchId = 'demo-batch'
  let transactions: Transaction[] = accounts.flatMap((a) =>
    toTransactions(raw[a.id]!.sort((x, y) => x.date.localeCompare(y.date)), { accountId: a.id, importId: batchId, source: 'demo', rules: [] }),
  )
  const pairs = pairTransfers(transactions)
  transactions = transactions.map((t) => (pairs.has(t.id) ? { ...t, categoryId: pairs.get(t.id)! } : t))

  const budget = (categoryId: string, dollars: number, rollover = false): Budget => ({ id: uid(), categoryId, amount: toCents(dollars), rollover })
  const budgets: Budget[] = [
    budget('groceries', 520), budget('dining', 380), budget('transport', 160), budget('shopping', 260),
    budget('subscriptions', 140), budget('entertainment', 60), budget('health', 90, true),
  ]

  const monthsOf = (n: number): string[] => Array.from({ length: n }, (_, i) => addMonths(lastMonthStart, -(n - 1 - i)))
  const goals: Goal[] = [
    {
      id: uid(), name: 'Emergency fund', target: toCents(15000), color: '#3fa772', icon: 'ShieldCheck', createdAt: Date.now(),
      contributions: monthsOf(12).map((d) => ({ id: uid(), date: iso(parts(d).y, parts(d).m, 2), amount: toCents(400), note: 'Monthly transfer' })),
    },
    {
      id: uid(), name: 'Japan trip', target: toCents(4500), deadline: addMonths(asOf, 8), color: '#d1568a', icon: 'Plane', createdAt: Date.now(),
      contributions: monthsOf(5).map((d) => ({ id: uid(), date: iso(parts(d).y, parts(d).m, 3), amount: toCents(300) })),
    },
  ]
  const series = (from: number, step: number, n = 8): { date: string; value: number }[] =>
    monthsOf(n).map((d, i) => ({ date: [iso(parts(d).y, parts(d).m, 28), asOf].sort()[0]!, value: toCents(from + step * i + (rand() - 0.5) * Math.abs(step) * 0.6) }))
  const items: ManualItem[] = [
    { id: uid(), name: '401(k)', kind: 'asset', values: series(17200, 420, 12) },
    { id: uid(), name: 'Honda Civic', kind: 'asset', values: series(15200, -120, 12) },
    { id: uid(), name: 'Student loan', kind: 'liability', values: series(12600, -175, 12) },
  ]

  return {
    accounts, transactions, categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), rules: [], budgets, goals, items,
    batches: [{ id: batchId, filename: 'Sample data', accountId: IDS.chk, createdAt: Date.now(), format: 'csv', total: transactions.length, added: transactions.length, skipped: 0 }],
    ...demoInvestments(asOf),
    settings: { ...DEFAULT_SETTINGS, demo: true, onboarded: true },
  }
}
