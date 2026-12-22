/**
 * The world's major stock exchanges: where they are, what they trade in, when they open, how their tickers are
 * written and which index represents them. Sessions are local exchange times. Live quotes also carry the exchange's
 * own trading period, which takes priority (it already accounts for holidays).
 */

export interface Exchange {
  id: string
  /** City or market name, as people say it. */
  name: string
  /** Exchange operators. */
  venue: string
  country: string
  flag: string
  tz: string
  currency: string
  /** Regular session, local time, "HH:MM". */
  open: string
  close: string
  /** Trading weekdays (0 = Sunday). */
  days: number[]
  /** Ticker suffixes used by quote providers (".L" for London). */
  suffixes: string[]
  /** Headline index first. */
  indices: string[]
  /** Locale that formats this market's numbers naturally. */
  locale: string
}

const WEEK = [1, 2, 3, 4, 5]

export const EXCHANGES: Exchange[] = [
  { id: 'US', name: 'New York', venue: 'NYSE · Nasdaq', country: 'United States', flag: '🇺🇸', tz: 'America/New_York', currency: 'USD', open: '09:30', close: '16:00', days: WEEK, suffixes: [''], indices: ['^GSPC', '^IXIC', '^DJI', '^RUT'], locale: 'en-US' },
  { id: 'CA', name: 'Toronto', venue: 'TSX', country: 'Canada', flag: '🇨🇦', tz: 'America/Toronto', currency: 'CAD', open: '09:30', close: '16:00', days: WEEK, suffixes: ['.TO', '.V', '.NE', '.CN'], indices: ['^GSPTSE'], locale: 'en-CA' },
  { id: 'MX', name: 'Mexico City', venue: 'BMV', country: 'Mexico', flag: '🇲🇽', tz: 'America/Mexico_City', currency: 'MXN', open: '08:30', close: '15:00', days: WEEK, suffixes: ['.MX'], indices: ['^MXX'], locale: 'es-MX' },
  { id: 'BR', name: 'São Paulo', venue: 'B3', country: 'Brazil', flag: '🇧🇷', tz: 'America/Sao_Paulo', currency: 'BRL', open: '10:00', close: '17:00', days: WEEK, suffixes: ['.SA'], indices: ['^BVSP'], locale: 'pt-BR' },
  { id: 'GB', name: 'London', venue: 'LSE', country: 'United Kingdom', flag: '🇬🇧', tz: 'Europe/London', currency: 'GBP', open: '08:00', close: '16:30', days: WEEK, suffixes: ['.L', '.IL'], indices: ['^FTSE'], locale: 'en-GB' },
  { id: 'DE', name: 'Frankfurt', venue: 'Xetra', country: 'Germany', flag: '🇩🇪', tz: 'Europe/Berlin', currency: 'EUR', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.DE', '.F', '.BE', '.MU', '.DU', '.HM', '.SG'], indices: ['^GDAXI', '^STOXX50E'], locale: 'de-DE' },
  { id: 'FR', name: 'Paris', venue: 'Euronext', country: 'France', flag: '🇫🇷', tz: 'Europe/Paris', currency: 'EUR', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.PA'], indices: ['^FCHI'], locale: 'fr-FR' },
  { id: 'NL', name: 'Amsterdam', venue: 'Euronext', country: 'Netherlands', flag: '🇳🇱', tz: 'Europe/Amsterdam', currency: 'EUR', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.AS', '.BR', '.LS', '.IR'], indices: ['^AEX'], locale: 'nl-NL' },
  { id: 'CH', name: 'Zurich', venue: 'SIX', country: 'Switzerland', flag: '🇨🇭', tz: 'Europe/Zurich', currency: 'CHF', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.SW', '.VX'], indices: ['^SSMI'], locale: 'de-CH' },
  { id: 'ES', name: 'Madrid', venue: 'BME', country: 'Spain', flag: '🇪🇸', tz: 'Europe/Madrid', currency: 'EUR', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.MC'], indices: ['^IBEX'], locale: 'es-ES' },
  { id: 'IT', name: 'Milan', venue: 'Borsa Italiana', country: 'Italy', flag: '🇮🇹', tz: 'Europe/Rome', currency: 'EUR', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.MI'], indices: ['FTSEMIB.MI'], locale: 'it-IT' },
  { id: 'SE', name: 'Stockholm', venue: 'Nasdaq Nordic', country: 'Sweden', flag: '🇸🇪', tz: 'Europe/Stockholm', currency: 'SEK', open: '09:00', close: '17:30', days: WEEK, suffixes: ['.ST', '.CO', '.HE', '.OL', '.IC'], indices: ['^OMX'], locale: 'sv-SE' },
  { id: 'ZA', name: 'Johannesburg', venue: 'JSE', country: 'South Africa', flag: '🇿🇦', tz: 'Africa/Johannesburg', currency: 'ZAR', open: '09:00', close: '17:00', days: WEEK, suffixes: ['.JO'], indices: ['^J203.JO'], locale: 'en-ZA' },
  { id: 'SA', name: 'Riyadh', venue: 'Tadawul', country: 'Saudi Arabia', flag: '🇸🇦', tz: 'Asia/Riyadh', currency: 'SAR', open: '10:00', close: '15:00', days: [0, 1, 2, 3, 4], suffixes: ['.SR'], indices: ['^TASI.SR'], locale: 'en-US' },
  { id: 'IL', name: 'Tel Aviv', venue: 'TASE', country: 'Israel', flag: '🇮🇱', tz: 'Asia/Jerusalem', currency: 'ILS', open: '09:59', close: '17:25', days: WEEK, suffixes: ['.TA'], indices: ['^TA125.TA'], locale: 'en-IL' },
  { id: 'IN', name: 'Mumbai', venue: 'NSE · BSE', country: 'India', flag: '🇮🇳', tz: 'Asia/Kolkata', currency: 'INR', open: '09:15', close: '15:30', days: WEEK, suffixes: ['.NS', '.BO'], indices: ['^NSEI', '^BSESN'], locale: 'en-IN' },
  { id: 'SG', name: 'Singapore', venue: 'SGX', country: 'Singapore', flag: '🇸🇬', tz: 'Asia/Singapore', currency: 'SGD', open: '09:00', close: '17:00', days: WEEK, suffixes: ['.SI'], indices: ['^STI'], locale: 'en-SG' },
  { id: 'HK', name: 'Hong Kong', venue: 'HKEX', country: 'Hong Kong', flag: '🇭🇰', tz: 'Asia/Hong_Kong', currency: 'HKD', open: '09:30', close: '16:00', days: WEEK, suffixes: ['.HK'], indices: ['^HSI'], locale: 'en-HK' },
  { id: 'CN', name: 'Shanghai', venue: 'SSE · SZSE', country: 'China', flag: '🇨🇳', tz: 'Asia/Shanghai', currency: 'CNY', open: '09:30', close: '15:00', days: WEEK, suffixes: ['.SS', '.SZ'], indices: ['000001.SS'], locale: 'zh-CN' },
  { id: 'TW', name: 'Taipei', venue: 'TWSE', country: 'Taiwan', flag: '🇹🇼', tz: 'Asia/Taipei', currency: 'TWD', open: '09:00', close: '13:30', days: WEEK, suffixes: ['.TW', '.TWO'], indices: ['^TWII'], locale: 'zh-TW' },
  { id: 'KR', name: 'Seoul', venue: 'KRX', country: 'South Korea', flag: '🇰🇷', tz: 'Asia/Seoul', currency: 'KRW', open: '09:00', close: '15:30', days: WEEK, suffixes: ['.KS', '.KQ'], indices: ['^KS11'], locale: 'ko-KR' },
  { id: 'JP', name: 'Tokyo', venue: 'TSE', country: 'Japan', flag: '🇯🇵', tz: 'Asia/Tokyo', currency: 'JPY', open: '09:00', close: '15:30', days: WEEK, suffixes: ['.T'], indices: ['^N225'], locale: 'ja-JP' },
  { id: 'AU', name: 'Sydney', venue: 'ASX', country: 'Australia', flag: '🇦🇺', tz: 'Australia/Sydney', currency: 'AUD', open: '10:00', close: '16:00', days: WEEK, suffixes: ['.AX'], indices: ['^AXJO'], locale: 'en-AU' },
  { id: 'NZ', name: 'Wellington', venue: 'NZX', country: 'New Zealand', flag: '🇳🇿', tz: 'Pacific/Auckland', currency: 'NZD', open: '10:00', close: '16:45', days: WEEK, suffixes: ['.NZ'], indices: ['^NZ50'], locale: 'en-NZ' },
]

export const EXCHANGE = Object.fromEntries(EXCHANGES.map((e) => [e.id, e])) as Record<string, Exchange>

const INDEX_HOME = new Map(EXCHANGES.flatMap((e) => e.indices.map((i) => [i, e.id] as const)))
const SUFFIX = EXCHANGES.flatMap((e) => e.suffixes.filter(Boolean).map((s) => [s, e.id] as const)).sort((a, b) => b[0].length - a[0].length)

/** Which exchange a symbol trades on, from its suffix. Crypto, currencies and futures trade around the clock and have none. */
export function exchangeOf(symbol: string, kind?: string): Exchange | undefined {
  if (kind === 'crypto' || kind === 'fx' || kind === 'future' || /-USD$|=X$|=F$/.test(symbol)) return undefined
  const idx = INDEX_HOME.get(symbol)
  if (idx) return EXCHANGE[idx]
  if (symbol.startsWith('^')) return undefined
  for (const [s, id] of SUFFIX) if (symbol.toUpperCase().endsWith(s)) return EXCHANGE[id]
  return EXCHANGE.US
}

/** Best guess at someone's home market from their time zone, then their language region. */
export function guessHomeMarket(tz = Intl.DateTimeFormat().resolvedOptions().timeZone, locale = typeof navigator === 'undefined' ? 'en-US' : navigator.language): string {
  const byTz = EXCHANGES.find((e) => e.tz === tz)
  if (byTz) return byTz.id
  // A time zone names a place far more reliably than a browser language does (plenty of people run en-US anywhere).
  const TZ: [RegExp, string][] = [
    [/^Australia\//, 'AU'], [/^Pacific\/(Auckland|Chatham)/, 'NZ'], [/^Asia\/(Calcutta|Kolkata)/, 'IN'], [/^Asia\/(Kuala_Lumpur|Jakarta|Manila|Bangkok|Ho_Chi_Minh)/, 'SG'],
    [/^Asia\/(Shanghai|Chongqing|Urumqi)/, 'CN'], [/^Asia\/(Dubai|Qatar|Kuwait|Bahrain)/, 'SA'], [/^Europe\/(London|Dublin|Belfast)/, 'GB'], [/^Europe\/(Berlin|Vienna|Warsaw|Prague|Budapest)/, 'DE'],
    [/^Europe\/(Paris|Monaco)/, 'FR'], [/^Europe\/(Brussels|Lisbon|Luxembourg)/, 'NL'], [/^Europe\/(Oslo|Copenhagen|Helsinki)/, 'SE'], [/^America\/(Toronto|Vancouver|Montreal|Edmonton|Winnipeg|Halifax)/, 'CA'],
    [/^America\/(Sao_Paulo|Fortaleza|Recife|Manaus)/, 'BR'], [/^America\/(Mexico_City|Monterrey|Tijuana|Cancun)/, 'MX'], [/^Africa\/(Johannesburg|Lagos|Nairobi|Cairo)/, 'ZA'],
  ]
  for (const [re, id] of TZ) if (re.test(tz)) return id
  const zone: Record<string, string> = { Australia: 'AU', Europe: 'DE', Asia: 'SG', Africa: 'ZA', Pacific: 'NZ' }
  const region = (locale.split('-')[1] ?? '').toUpperCase()
  const byRegion: Record<string, string> = { US: 'US', GB: 'GB', IE: 'GB', CA: 'CA', MX: 'MX', BR: 'BR', DE: 'DE', AT: 'DE', FR: 'FR', BE: 'NL', NL: 'NL', CH: 'CH', ES: 'ES', PT: 'NL', IT: 'IT', SE: 'SE', DK: 'SE', NO: 'SE', FI: 'SE', ZA: 'ZA', SA: 'SA', AE: 'SA', IL: 'IL', IN: 'IN', SG: 'SG', MY: 'SG', HK: 'HK', CN: 'CN', TW: 'TW', KR: 'KR', JP: 'JP', AU: 'AU', NZ: 'NZ' }
  if (byRegion[region]) return byRegion[region]!
  if (tz.startsWith('America/')) return tz.includes('Toronto') || tz.includes('Vancouver') ? 'CA' : 'US'
  return zone[tz.split('/')[0] ?? ''] ?? 'US'
}

/* ───────── Sessions ───────── */

export type Session = 'pre' | 'open' | 'after' | 'closed'
export interface Period { start: number; end: number }

// US full-day closures. Other markets rely on the trading period each live quote carries.
const US_HOLIDAYS = new Set([
  '2025-01-01', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
  '2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25',
])

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function localParts(at: Date, tz: string): { date: string; minutes: number; weekday: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(at).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: WD.indexOf(p.weekday!) }
}
const mins = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
const isTradingDay = (e: Exchange, date: string, weekday: number): boolean => e.days.includes(weekday) && !(e.id === 'US' && US_HOLIDAYS.has(date))
const fmtLocal = (m: number): string => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
const dur = (m: number): string => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`)

export interface SessionInfo { session: Session; label: string; detail: string; localTime: string }

/**
 * Where an exchange is in its day. `period` is the regular session the market data reported for the latest
 * trading day; when present it decides open versus closed, so holidays and early closes are right.
 */
export function sessionOf(e: Exchange, at: Date = new Date(), period?: Period): SessionInfo {
  const { date, minutes, weekday } = localParts(at, e.tz)
  const localTime = at.toLocaleTimeString('en-US', { timeZone: e.tz, hour: 'numeric', minute: '2-digit' })
  const o = mins(e.open), c = mins(e.close)
  const t = at.getTime() / 1000
  let open: boolean
  if (period && t >= period.start - 86400 * 0.5 && t < period.end + 86400) open = t >= period.start && t < period.end
  else open = isTradingDay(e, date, weekday) && minutes >= o && minutes < c
  if (open) return { session: 'open', label: `${e.name} open`, detail: `Closes in ${dur(c - minutes > 0 ? c - minutes : Math.round(((period?.end ?? t) - t) / 60))}`, localTime }
  const today = isTradingDay(e, date, weekday)
  if (e.id === 'US' && today && minutes >= 240 && minutes < o) return { session: 'pre', label: 'Pre-market', detail: `Opens in ${dur(o - minutes)}`, localTime }
  if (e.id === 'US' && today && minutes >= c && minutes < 1200) return { session: 'after', label: 'After hours', detail: `Regular session closed at ${fmtLocal(c)} local time`, localTime }
  return { session: 'closed', label: `${e.name} closed`, detail: `Opens ${nextOpen(e, at)}`, localTime }
}

function nextOpen(e: Exchange, at: Date): string {
  const { date, minutes, weekday } = localParts(at, e.tz)
  const when = `${fmtLocal(mins(e.open))} local time`
  if (isTradingDay(e, date, weekday) && minutes < mins(e.open)) return `today ${when}`
  for (let i = 1; i < 10; i++) {
    const p = localParts(new Date(at.getTime() + i * 86400000), e.tz)
    if (isTradingDay(e, p.date, p.weekday)) return `${i === 1 ? 'tomorrow' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][p.weekday]} ${when}`
  }
  return 'soon'
}

/* ───────── Money and formats ───────── */

/** Currencies Finio offers for the home currency, with a sample of each region's formatting. */
export const CURRENCIES: [string, string][] = [
  ['USD', 'US dollar'], ['EUR', 'Euro'], ['GBP', 'British pound'], ['JPY', 'Japanese yen'], ['CNY', 'Chinese yuan'], ['INR', 'Indian rupee'],
  ['CAD', 'Canadian dollar'], ['AUD', 'Australian dollar'], ['NZD', 'New Zealand dollar'], ['CHF', 'Swiss franc'], ['HKD', 'Hong Kong dollar'], ['SGD', 'Singapore dollar'],
  ['KRW', 'South Korean won'], ['TWD', 'New Taiwan dollar'], ['SEK', 'Swedish krona'], ['NOK', 'Norwegian krone'], ['DKK', 'Danish krone'], ['PLN', 'Polish złoty'],
  ['CZK', 'Czech koruna'], ['HUF', 'Hungarian forint'], ['TRY', 'Turkish lira'], ['ILS', 'Israeli shekel'], ['AED', 'UAE dirham'], ['SAR', 'Saudi riyal'],
  ['ZAR', 'South African rand'], ['NGN', 'Nigerian naira'], ['KES', 'Kenyan shilling'], ['EGP', 'Egyptian pound'], ['BRL', 'Brazilian real'], ['MXN', 'Mexican peso'],
  ['ARS', 'Argentine peso'], ['CLP', 'Chilean peso'], ['COP', 'Colombian peso'], ['PEN', 'Peruvian sol'], ['IDR', 'Indonesian rupiah'], ['MYR', 'Malaysian ringgit'],
  ['THB', 'Thai baht'], ['PHP', 'Philippine peso'], ['VND', 'Vietnamese dong'], ['PKR', 'Pakistani rupee'], ['BDT', 'Bangladeshi taka'],
]

export const LOCALES: [string, string][] = [
  ['en-US', 'English (United States)'], ['en-GB', 'English (United Kingdom)'], ['en-CA', 'English (Canada)'], ['en-AU', 'English (Australia)'], ['en-NZ', 'English (New Zealand)'],
  ['en-IN', 'English (India)'], ['en-SG', 'English (Singapore)'], ['en-ZA', 'English (South Africa)'], ['en-IE', 'English (Ireland)'],
  ['de-DE', 'Deutsch (Deutschland)'], ['de-CH', 'Deutsch (Schweiz)'], ['fr-FR', 'Français (France)'], ['fr-CA', 'Français (Canada)'], ['es-ES', 'Español (España)'], ['es-MX', 'Español (México)'],
  ['pt-BR', 'Português (Brasil)'], ['it-IT', 'Italiano'], ['nl-NL', 'Nederlands'], ['sv-SE', 'Svenska'], ['pl-PL', 'Polski'], ['tr-TR', 'Türkçe'],
  ['ja-JP', '日本語'], ['zh-CN', '中文 (简体)'], ['zh-HK', '中文 (香港)'], ['zh-TW', '中文 (台灣)'], ['ko-KR', '한국어'], ['id-ID', 'Bahasa Indonesia'], ['th-TH', 'ไทย'], ['vi-VN', 'Tiếng Việt'],
]

/** "1,234.56" as that locale writes it. */
export const sampleNumber = (locale: string): string => { try { return new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(1234567.89) } catch { return '1,234,567.89' } }
