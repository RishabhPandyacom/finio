<div align="center">

<img src="public/favicon.svg" width="64" alt="" />

# Finio

**Private money, understood.** Spending, investments and the world’s markets in one place, in any currency. Drop in a bank statement or a broker export and Finio sorts it, values your portfolio at live prices, forecasts your cash and tells you what is safe to spend. No account, no bank login, and your data never leaves your device.

**[Live demo: finio-gold.vercel.app](https://finio-gold.vercel.app)**

![Finio landing page](docs/landing.png)

</div>

## Why it exists

Most money apps want your bank credentials and a monthly fee, then make you do the bookkeeping. And your budget lives in one app while your investments live in another. Finio puts it all in one place and inverts the deal: your data never leaves your browser, and the app does the work of reading statements, categorising, valuing holdings, spotting what repeats and projecting what comes next.

## The flow

1. **Drop a statement or a broker export.** CSV, OFX, QFX or QIF from any bank; activity CSVs from Robinhood, Fidelity, Schwab, Vanguard, Interactive Brokers, Coinbase and others.
2. **Finio reads it.** Columns, date order and sign convention are detected. Merchants are cleaned and categorised. Transfers between your accounts are paired so they never count as spending.
3. **You see what is next.** Safe-to-spend, a 30 to 90 day cash forecast, budgets, goals, a live portfolio and a net worth that finally includes everything.

![Overview](docs/overview.png)

## Features

- **Import anything.** Header and preamble detection, separate debit and credit columns, day-first or month-first dates, flipped signs on card exports, OFX ids, and de-duplication so overlapping files are safe.
- **Smart categories.** A curated merchant dictionary plus keyword fallbacks. Recategorise one transaction and Finio writes the rule and applies it everywhere.
- **Recurring detection.** Weekly to yearly cadence by interval regularity, with price-rise flags, variable bills and lapsed subscriptions.
- **Cash forecast.** Today's spendable balance plus every expected bill and paycheck on its due date, plus weekday-shaped everyday spending learned from the last 90 days. Includes a safe-to-spend figure and what-if controls.
- **Budgets.** Monthly limits with rollover, a pace marker and month-end projection, plus suggestions from your own history.
- **Goals.** Targets with optional deadlines, real pace, needed pace and a projected finish date.
- **Net worth.** Accounts plus manual assets and debts with a dated value history.
- **Insights.** Spending pace against last month, category movers, double charges and unusual purchases, in plain sentences.
- **Portfolio.** Stocks, ETFs, funds and crypto listed anywhere, each in its own currency and converted to yours at live FX rates, with average-cost basis, realised and unrealised gains, dividends, allocation and a value-versus-invested chart built from real historical closes.
- **Every major market.** 24 exchanges, from New York, Toronto and São Paulo to London, Frankfurt, Zurich, Riyadh, Mumbai, Hong Kong, Tokyo and Sydney: headline indices, local time, and open or closed status from each exchange's own trading session (holidays included). Your home market leads, with its own headlines; plus crypto, currencies in your home currency, commodities and rates, a watchlist, and a detail page for any symbol with charts from one day to all time.
- **News.** Headlines about exactly what you hold and watch, each tagged with its tickers and their moves.
- **Price alerts.** Set a level for any symbol; Finio tells you in-app or with a browser notification when it crosses.
- **Any currency, any format.** 41 home currencies and 29 number formats (1,234.56 · 1.234,56 · 12,34,567.89 · 1’234.56), with your home market detected from your time zone.
- **Command palette** (`⌘K`), dark mode, CSV export, encrypted backups.

![Portfolio](docs/portfolio.png)

![Markets](docs/markets.png)

![A symbol in dark mode](docs/symbol-dark.png)

## Privacy

- Everything you enter or import is stored in IndexedDB on your device. There is no account system, no database and no analytics.
- Live prices and headlines come through a small stateless relay (`server/market.ts`) that only ever receives ticker symbols and search words, never holdings, quantities or balances. Crypto ticks stream straight from Coinbase's public feed. Turn live data off in Settings and Finio makes no network requests at all.
- Backups can be encrypted with a passphrase: AES-256-GCM with a PBKDF2-SHA256 key (310,000 iterations).
- Erase everything from Settings at any time.

## Run it

```bash
npm install
npm run dev
```

Open the printed address and choose **Try it with sample data**, or drop in a statement. Sample bank statements in four formats and broker exports from three brokers live in [`samples/`](samples). The dev server also serves the market relay at `/api/market`, so live prices work locally with no keys.

```bash
npm test        # Vitest: parsers, imports, analytics, forecast, portfolio maths, market relay, store, backups
npm run lint
npm run build   # type-checks, then builds to dist/
```

## Architecture

```
src/
  lib/            Pure TypeScript engine. No React, no browser APIs except crypto.
    import/       CSV analysis, OFX, QIF, value parsing, de-duplication, transfer pairing
    merchants.ts  Merchant cleaning and the categorisation cascade
    recurring.ts  Cadence detection
    forecast.ts   Balance projection and safe-to-spend
    portfolio.ts  Holdings, average cost, valuation, performance series
    market/       Relay client, world exchange registry and trading sessions, price alerts
    budgets.ts goals.ts networth.ts analytics.ts insights.ts backup.ts demo.ts
  store/          IndexedDB layer (idb), the Zustand store, and the live market store (polling + crypto stream)
  components/     UI kit, hand-built SVG charts, layout, command palette
  art/            Procedural engraved-banknote illustrations
  pages/          Landing and the app screens
server/market.ts  The market relay: Yahoo Finance chart, spark and search endpoints plus Google News RSS, normalised
api/market.ts     The same relay as a Vercel Edge Function
tests/            Engine, portfolio, relay, store and backup tests (fake-indexeddb, recorded fixtures)
```

Design decisions worth knowing:

- **Money is integer cents** everywhere, negative for money out. Dates are ISO `YYYY-MM-DD` and date arithmetic is done in UTC, so there are no floating-point or time-zone surprises.
- **The engine is pure.** Every screen is a function of the dataset, which keeps the maths testable without a DOM.
- **The preview on the landing page runs the real engine** over generated sample data, and the sample portfolio is priced from real historical closes when the relay is reachable.
- **Market prices keep full precision** in the instrument's own currency (crypto trades well below a cent) and convert to home-currency cents only when valued, using live FX pairs.
- **No API keys.** The relay uses public endpoints, caches upstream answers in memory and at the CDN edge, and rejects anything that is not a valid symbol or range before calling out.
- Charts are custom SVG on `d3-scale` and `d3-shape`, with no charting framework.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, idb, PapaParse, d3-scale and d3-shape, Vitest, Inter Variable. Deploys to Vercel as a static site plus one Edge Function (`vercel.json` has the SPA fallback, security headers and CSP). The visual system follows the Mercury design language, adapted with engraved banknote illustration.

The engraved notes and cash stack on the landing page use the public-domain Duplessis portrait of Benjamin Franklin, converted to line engraving. The "Finio reserve note" itself is original artwork, not a reproduction of any real banknote.

Market data is provided for personal use, may be delayed by 15 minutes or more depending on the exchange, and is not investment advice.

## Licence

MIT. See [LICENSE](LICENSE). Made by Rishabh Pandya.
