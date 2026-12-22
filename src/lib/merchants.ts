import type { Rule } from './types'
import { TRANSFER, UNCATEGORISED } from './categories'

/**
 * Merchant cleaning and categorisation.
 *   1. user rules win
 *   2. a curated brand dictionary (pattern → canonical name + category)
 *   3. keyword heuristics
 *   4. sign-aware fallback
 */

// [pattern, canonical name, category]. Patterns are matched on a lower-cased, punctuation-light string.
const BRANDS: [string, string, string][] = [
  // groceries
  ['whole foods', 'Whole Foods', 'groceries'], ['trader joe', "Trader Joe's", 'groceries'], ['safeway', 'Safeway', 'groceries'],
  ['kroger', 'Kroger', 'groceries'], ['costco whse', 'Costco', 'groceries'], ['costco', 'Costco', 'groceries'], ['aldi', 'Aldi', 'groceries'],
  ['publix', 'Publix', 'groceries'], ['wegmans', 'Wegmans', 'groceries'], ['h-e-b', 'H-E-B', 'groceries'], ['heb ', 'H-E-B', 'groceries'],
  ['sprouts', 'Sprouts', 'groceries'], ['albertsons', 'Albertsons', 'groceries'], ['giant eagle', 'Giant Eagle', 'groceries'],
  ['stop & shop', 'Stop & Shop', 'groceries'], ['food lion', 'Food Lion', 'groceries'], ['instacart', 'Instacart', 'groceries'],
  ['woolworths', 'Woolworths', 'groceries'], ['coles', 'Coles', 'groceries'], ['sams club', "Sam's Club", 'groceries'], ['walmart grocery', 'Walmart Grocery', 'groceries'],
  // dining
  ['starbucks', 'Starbucks', 'dining'], ['dunkin', "Dunkin'", 'dining'], ['mcdonald', "McDonald's", 'dining'], ['chipotle', 'Chipotle', 'dining'],
  ['chick-fil-a', 'Chick-fil-A', 'dining'], ['chick fil a', 'Chick-fil-A', 'dining'], ['taco bell', 'Taco Bell', 'dining'], ['wendy', "Wendy's", 'dining'],
  ['burger king', 'Burger King', 'dining'], ['subway', 'Subway', 'dining'], ['panera', 'Panera', 'dining'], ['domino', "Domino's", 'dining'],
  ['pizza hut', 'Pizza Hut', 'dining'], ['shake shack', 'Shake Shack', 'dining'], ['five guys', 'Five Guys', 'dining'], ['in-n-out', 'In-N-Out', 'dining'],
  ['sweetgreen', 'Sweetgreen', 'dining'], ['panda express', 'Panda Express', 'dining'], ['popeyes', 'Popeyes', 'dining'], ['kfc', 'KFC', 'dining'],
  ['doordash', 'DoorDash', 'dining'], ['uber eats', 'Uber Eats', 'dining'], ['ubereats', 'Uber Eats', 'dining'], ['grubhub', 'Grubhub', 'dining'],
  ['postmates', 'Postmates', 'dining'], ['peets', "Peet's Coffee", 'dining'], ['blue bottle', 'Blue Bottle', 'dining'], ['tim hortons', 'Tim Hortons', 'dining'],
  ['mcdonalds', "McDonald's", 'dining'], ['menulog', 'Menulog', 'dining'], ['hungry jack', "Hungry Jack's", 'dining'],
  // transport
  ['uber trip', 'Uber', 'transport'], ['uber *trip', 'Uber', 'transport'], ['uber', 'Uber', 'transport'], ['lyft', 'Lyft', 'transport'],
  ['shell oil', 'Shell', 'transport'], ['shell service', 'Shell', 'transport'], ['chevron', 'Chevron', 'transport'], ['exxon', 'Exxon', 'transport'],
  ['mobil ', 'Mobil', 'transport'], ['bp#', 'BP', 'transport'], ['arco', 'Arco', 'transport'], ['76 -', '76', 'transport'], ['sunoco', 'Sunoco', 'transport'],
  ['wawa', 'Wawa', 'transport'], ['7-eleven', '7-Eleven', 'transport'], ['circle k', 'Circle K', 'transport'], ['ampol', 'Ampol', 'transport'],
  ['clipper', 'Clipper', 'transport'], ['mta', 'MTA', 'transport'], ['bart ', 'BART', 'transport'], ['myki', 'Myki', 'transport'], ['ezpass', 'E-ZPass', 'transport'],
  ['fastrak', 'FasTrak', 'transport'], ['parkmobile', 'ParkMobile', 'transport'], ['spothero', 'SpotHero', 'transport'], ['amtrak', 'Amtrak', 'transport'],
  ['bird ', 'Bird', 'transport'], ['lime ', 'Lime', 'transport'],
  // shopping
  ['amazon prime', 'Amazon Prime', 'subscriptions'], ['amzn mktp', 'Amazon', 'shopping'], ['amazon.com', 'Amazon', 'shopping'], ['amazon', 'Amazon', 'shopping'],
  ['target', 'Target', 'shopping'], ['walmart', 'Walmart', 'shopping'], ['best buy', 'Best Buy', 'shopping'], ['home depot', 'Home Depot', 'shopping'],
  ["lowe's", "Lowe's", 'shopping'], ['lowes', "Lowe's", 'shopping'], ['ikea', 'IKEA', 'shopping'], ['etsy', 'Etsy', 'shopping'], ['ebay', 'eBay', 'shopping'],
  ['nike', 'Nike', 'shopping'], ['adidas', 'Adidas', 'shopping'], ['zara', 'Zara', 'shopping'], ['h&m', 'H&M', 'shopping'], ['uniqlo', 'Uniqlo', 'shopping'],
  ['nordstrom', 'Nordstrom', 'shopping'], ["macy's", "Macy's", 'shopping'], ['tj maxx', 'TJ Maxx', 'shopping'], ['marshalls', 'Marshalls', 'shopping'], ['ross stores', 'Ross', 'shopping'],
  ['old navy', 'Old Navy', 'shopping'], ['gap ', 'Gap', 'shopping'], ['sephora', 'Sephora', 'personal'], ['ulta', 'Ulta', 'personal'], ['wayfair', 'Wayfair', 'shopping'],
  ['kmart', 'Kmart', 'shopping'], ['big w', 'Big W', 'shopping'], ['jb hi-fi', 'JB Hi-Fi', 'shopping'], ['bunnings', 'Bunnings', 'shopping'], ['costco.com', 'Costco', 'shopping'],
  ['apple store', 'Apple Store', 'shopping'], ['apple.com/us', 'Apple', 'shopping'], ['dollar tree', 'Dollar Tree', 'shopping'], ['staples', 'Staples', 'shopping'],
  // subscriptions & digital
  ['netflix', 'Netflix', 'subscriptions'], ['spotify', 'Spotify', 'subscriptions'], ['hulu', 'Hulu', 'subscriptions'], ['disney', 'Disney+', 'subscriptions'],
  ['hbo', 'Max', 'subscriptions'], ['max.com', 'Max', 'subscriptions'], ['youtube premium', 'YouTube Premium', 'subscriptions'], ['youtubepremium', 'YouTube Premium', 'subscriptions'],
  ['apple.com/bill', 'Apple', 'subscriptions'], ['icloud', 'iCloud', 'subscriptions'], ['google one', 'Google One', 'subscriptions'], ['google *', 'Google', 'subscriptions'],
  ['microsoft', 'Microsoft', 'subscriptions'], ['adobe', 'Adobe', 'subscriptions'], ['dropbox', 'Dropbox', 'subscriptions'], ['notion', 'Notion', 'subscriptions'],
  ['openai', 'OpenAI', 'subscriptions'], ['chatgpt', 'ChatGPT', 'subscriptions'], ['anthropic', 'Anthropic', 'subscriptions'], ['github', 'GitHub', 'subscriptions'],
  ['canva', 'Canva', 'subscriptions'], ['figma', 'Figma', 'subscriptions'], ['linkedin', 'LinkedIn', 'subscriptions'], ['audible', 'Audible', 'subscriptions'],
  ['peacock', 'Peacock', 'subscriptions'], ['paramount', 'Paramount+', 'subscriptions'], ['crunchyroll', 'Crunchyroll', 'subscriptions'], ['stan.com', 'Stan', 'subscriptions'],
  ['nytimes', 'The New York Times', 'subscriptions'], ['new york times', 'The New York Times', 'subscriptions'], ['wsj', 'Wall Street Journal', 'subscriptions'],
  ['patreon', 'Patreon', 'subscriptions'], ['substack', 'Substack', 'subscriptions'], ['1password', '1Password', 'subscriptions'], ['nordvpn', 'NordVPN', 'subscriptions'],
  ['duolingo', 'Duolingo', 'subscriptions'], ['headspace', 'Headspace', 'subscriptions'], ['calm.com', 'Calm', 'subscriptions'],
  // entertainment
  ['amc ', 'AMC Theatres', 'entertainment'], ['regal', 'Regal', 'entertainment'], ['cinemark', 'Cinemark', 'entertainment'], ['ticketmaster', 'Ticketmaster', 'entertainment'],
  ['stubhub', 'StubHub', 'entertainment'], ['eventbrite', 'Eventbrite', 'entertainment'], ['steam', 'Steam', 'entertainment'], ['playstation', 'PlayStation', 'entertainment'],
  ['xbox', 'Xbox', 'entertainment'], ['nintendo', 'Nintendo', 'entertainment'], ['hoyts', 'Hoyts', 'entertainment'], ['topgolf', 'Topgolf', 'entertainment'],
  // utilities & telecom
  ['comcast', 'Xfinity', 'utilities'], ['xfinity', 'Xfinity', 'utilities'], ['verizon', 'Verizon', 'utilities'], ['at&t', 'AT&T', 'utilities'], ['att*', 'AT&T', 'utilities'],
  ['t-mobile', 'T-Mobile', 'utilities'], ['tmobile', 'T-Mobile', 'utilities'], ['spectrum', 'Spectrum', 'utilities'], ['cox comm', 'Cox', 'utilities'],
  ['pg&e', 'PG&E', 'utilities'], ['pge ', 'PG&E', 'utilities'], ['con ed', 'Con Edison', 'utilities'], ['coned', 'Con Edison', 'utilities'], ['duke energy', 'Duke Energy', 'utilities'],
  ['national grid', 'National Grid', 'utilities'], ['water & power', 'Water & Power', 'utilities'], ['waste management', 'Waste Management', 'utilities'],
  ['google fi', 'Google Fi', 'utilities'], ['mint mobile', 'Mint Mobile', 'utilities'], ['telstra', 'Telstra', 'utilities'], ['optus', 'Optus', 'utilities'],
  ['agl ', 'AGL', 'utilities'], ['origin energy', 'Origin Energy', 'utilities'],
  // housing
  ['rent', 'Rent', 'housing'], ['mortgage', 'Mortgage', 'housing'], ['hoa ', 'HOA', 'housing'], ['zillow', 'Zillow', 'housing'], ['apartments.com', 'Apartments.com', 'housing'],
  ['avalon', 'AvalonBay', 'housing'], ['equity residential', 'Equity Residential', 'housing'], ['greystar', 'Greystar', 'housing'],
  // health
  ['cvs', 'CVS', 'health'], ['walgreens', 'Walgreens', 'health'], ['rite aid', 'Rite Aid', 'health'], ['planet fitness', 'Planet Fitness', 'health'], ['equinox', 'Equinox', 'health'],
  ['24 hour fitness', '24 Hour Fitness', 'health'], ['orangetheory', 'Orangetheory', 'health'], ['peloton', 'Peloton', 'health'], ['classpass', 'ClassPass', 'health'],
  ['one medical', 'One Medical', 'health'], ['quest diag', 'Quest Diagnostics', 'health'], ['labcorp', 'Labcorp', 'health'], ['kaiser', 'Kaiser Permanente', 'health'],
  ['chemist warehouse', 'Chemist Warehouse', 'health'], ['priceline pharmacy', 'Priceline Pharmacy', 'health'],
  // insurance
  ['geico', 'GEICO', 'insurance'], ['state farm', 'State Farm', 'insurance'], ['progressive', 'Progressive', 'insurance'], ['allstate', 'Allstate', 'insurance'],
  ['lemonade', 'Lemonade', 'insurance'], ['blue cross', 'Blue Cross', 'insurance'], ['aetna', 'Aetna', 'insurance'], ['cigna', 'Cigna', 'insurance'],
  ['unitedhealth', 'UnitedHealthcare', 'insurance'], ['medibank', 'Medibank', 'insurance'], ['nib ', 'NIB', 'insurance'], ['insurance', 'Insurance', 'insurance'],
  // travel
  ['airbnb', 'Airbnb', 'travel'], ['vrbo', 'Vrbo', 'travel'], ['booking.com', 'Booking.com', 'travel'], ['expedia', 'Expedia', 'travel'], ['marriott', 'Marriott', 'travel'],
  ['hilton', 'Hilton', 'travel'], ['hyatt', 'Hyatt', 'travel'], ['delta air', 'Delta', 'travel'], ['united air', 'United', 'travel'], ['american air', 'American Airlines', 'travel'],
  ['southwest', 'Southwest', 'travel'], ['jetblue', 'JetBlue', 'travel'], ['alaska air', 'Alaska Airlines', 'travel'], ['qantas', 'Qantas', 'travel'], ['virgin australia', 'Virgin Australia', 'travel'],
  ['hertz', 'Hertz', 'travel'], ['avis', 'Avis', 'travel'], ['enterprise rent', 'Enterprise', 'travel'], ['turo', 'Turo', 'travel'], ['tsa precheck', 'TSA PreCheck', 'travel'],
  // education
  ['coursera', 'Coursera', 'education'], ['udemy', 'Udemy', 'education'], ['tuition', 'Tuition', 'education'], ['university', 'University', 'education'],
  ['college', 'College', 'education'], ['bookstore', 'Bookstore', 'education'], ['chegg', 'Chegg', 'education'], ['skillshare', 'Skillshare', 'education'],
  // personal
  ['great clips', 'Great Clips', 'personal'], ['supercuts', 'Supercuts', 'personal'], ['barber', 'Barber', 'personal'], ['salon', 'Salon', 'personal'], ['nail', 'Nails', 'personal'], ['nails', 'Nails', 'personal'],
  ['spa ', 'Spa', 'personal'], ['massage', 'Massage', 'personal'],
  // fees
  ['overdraft', 'Overdraft fee', 'fees'], ['atm fee', 'ATM fee', 'fees'], ['monthly service fee', 'Monthly service fee', 'fees'], ['maintenance fee', 'Maintenance fee', 'fees'],
  ['foreign transaction', 'Foreign transaction fee', 'fees'], ['late fee', 'Late fee', 'fees'], ['interest charge', 'Interest charge', 'fees'], ['annual fee', 'Annual fee', 'fees'],
  ['service charge', 'Service charge', 'fees'], ['nsf', 'NSF fee', 'fees'],
  // gifts
  ['gofundme', 'GoFundMe', 'gifts'], ['red cross', 'Red Cross', 'gifts'], ['unicef', 'UNICEF', 'gifts'], ['donation', 'Donation', 'gifts'], ['charity', 'Charity', 'gifts'], ['wikimedia', 'Wikimedia', 'gifts'],
  // savings & investing
  ['vanguard', 'Vanguard', 'savings'], ['fidelity', 'Fidelity', 'savings'], ['schwab', 'Charles Schwab', 'savings'], ['robinhood', 'Robinhood', 'savings'], ['coinbase', 'Coinbase', 'savings'],
  ['acorns', 'Acorns', 'savings'], ['betterment', 'Betterment', 'savings'], ['wealthfront', 'Wealthfront', 'savings'], ['etrade', 'E*TRADE', 'savings'], ['e*trade', 'E*TRADE', 'savings'],
  ['interactive brokers', 'Interactive Brokers', 'savings'], ['stash', 'Stash', 'savings'], ['m1 finance', 'M1 Finance', 'savings'],
  // income
  ['payroll', 'Payroll', 'salary'], ['direct dep', 'Direct deposit', 'salary'], ['direct deposit', 'Direct deposit', 'salary'], ['salary', 'Salary', 'salary'], ['paycheck', 'Paycheck', 'salary'],
  ['gusto', 'Gusto payroll', 'salary'], ['adp ', 'ADP payroll', 'salary'], ['paychex', 'Paychex payroll', 'salary'], ['wages', 'Wages', 'salary'],
  ['dividend', 'Dividend', 'other-income'], ['interest paid', 'Interest', 'other-income'], ['interest earned', 'Interest', 'other-income'], ['tax refund', 'Tax refund', 'other-income'],
  ['irs treas', 'IRS refund', 'other-income'], ['refund', 'Refund', 'other-income'], ['cashback', 'Cash back', 'other-income'], ['cash back', 'Cash back', 'other-income'], ['reimburse', 'Reimbursement', 'other-income'],
  // transfers
  ['payment thank you', 'Card payment', TRANSFER], ['autopay', 'Autopay', TRANSFER], ['credit card payment', 'Card payment', TRANSFER], ['online transfer', 'Transfer', TRANSFER],
  ['transfer to', 'Transfer', TRANSFER], ['transfer from', 'Transfer', TRANSFER], ['xfer', 'Transfer', TRANSFER], ['internal transfer', 'Transfer', TRANSFER],
  ['to savings', 'Transfer to savings', TRANSFER], ['from savings', 'Transfer from savings', TRANSFER], ['to checking', 'Transfer to checking', TRANSFER], ['from checking', 'Transfer from checking', TRANSFER],
  ['transfer', 'Transfer', TRANSFER],
]

const KEYWORDS: [RegExp, string][] = [
  [/\b(restaurant|cafe|café|coffee|pizza|pizzeria|burger|sushi|ramen|taco|grill|diner|bakery|bistro|brewery|brew|pub|tavern|kitchen|bbq|deli|eatery|steakhouse|noodle|thai|donut|bagel|boba|gelato|ice cream|food truck|catering|bar & grill)\b/, 'dining'],
  [/\b(grocery|grocer|supermarket|market|foods?|mart|produce|butcher|fresh)\b/, 'groceries'],
  [/\b(gas|fuel|petrol|parking|toll|taxi|cab|transit|metro|subway fare|train|rideshare|car wash|auto|garage|tire|dmv)\b/, 'transport'],
  [/\b(pharmacy|drug|clinic|medical|dental|dentist|doctor|hospital|physio|optical|vision|therapy|health|urgent care|gym|fitness|yoga|pilates)\b/, 'health'],
  [/\b(electric|energy|water|sewer|internet|broadband|wireless|mobile|phone|telecom|utility|utilities|gas & electric)\b/, 'utilities'],
  [/\b(hotel|motel|inn|resort|airlines?|airways|flight|airport|cruise|lodging|hostel)\b/, 'travel'],
  [/\b(cinema|theatre|theater|movie|concert|museum|arcade|bowling|games?|tickets?|festival|sports|golf)\b/, 'entertainment'],
  [/\b(subscription|membership|monthly plan|annual plan|premium|plus plan)\b/, 'subscriptions'],
  [/\b(school|tuition|course|class|lesson|academy|training|textbook)\b/, 'education'],
  [/\b(clothing|apparel|shoes|boutique|outlet|department store|electronics|furniture|hardware|garden|pet|florist|gift shop)\b/, 'shopping'],
  [/\b(fee|fees|penalty|interest charge|finance charge)\b/, 'fees'],
  [/\b(insurance|assurance|premium)\b/, 'insurance'],
  [/\b(salary|payroll|direct dep|paycheck|wages?)\b/, 'salary'],
]

const STATE = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|NSW|VIC|QLD|WA|SA|TAS|ACT|NT|ON|BC|AB|QC)\b/

const PREFIXES: RegExp[] = [
  /^(pos|ach|eft|dd|chk|check ?card|debit card|credit card|visa|mastercard|mc|purchase|recurring|online|mobile|web|bill pay|bill payment|payment to|payment|withdrawal|deposit|debit|credit)\b[\s:*-]*(purchase|payment|debit|credit|authorized on)?/i,
  /^purchase authorized on \d{1,2}\/\d{1,2}\s*/i,
  /^(sq|tst|sp|pp|paypal|py|ic|gg|stripe|zettle|toast|dd|doordash)\s?\*\s*/i,
]

/** Collapse a raw bank description into a stable, human merchant name. */
export function cleanMerchant(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim()
  const lower = s.toLowerCase()
  const brand = matchBrand(lower)
  if (brand) return brand[1]
  for (const p of PREFIXES) s = s.replace(p, '').trim()
  s = s
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
    .replace(/\bx{2,}\d{2,4}\b/gi, ' ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/[*]+/g, ' ')
    .replace(/\s{2,}.*$/, '') // banks pad fields with double spaces: keep the first field
  s = s.replace(/\s+/g, ' ').trim()
  const toks = s.split(' ')
  // drop a trailing "<CITY> <ST>" pair
  const last = toks[toks.length - 1] ?? ''
  if (toks.length > 2 && STATE.test(last.toUpperCase()) && last.length <= 3) toks.pop()
  const out = toks.slice(0, 4).join(' ').trim()
  if (!out) return raw.trim().slice(0, 32)
  return titleCase(out)
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s/&-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(Llc|Inc|Ltd|Usa|Atm|Pos|Ach|Ebay|Iphone)\b/g, (m) => m.toUpperCase())
}

// Words that are brands only when nothing more specific matched ("Geico insurance" is GEICO, not "Insurance").
const GENERIC = new Set([
  'rent', 'mortgage', 'insurance', 'donation', 'charity', 'refund', 'salary', 'wages', 'tuition', 'university', 'college', 'bookstore',
  'salon', 'barber', 'nail', 'spa ', 'massage', 'transfer', 'overdraft', 'nsf', 'service charge', 'direct dep', 'payroll', 'reimburse',
])

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

interface Compiled { re: RegExp; len: number; name: string; cat: string; generic: boolean }
const COMPILED: Compiled[] = BRANDS.map(([p, name, cat]) => {
  const t = p.trim()
  const tail = /[a-z0-9]$/.test(t) ? '(?![a-z0-9])' : ''
  return { re: new RegExp(`(?:^|[^a-z0-9])${esc(t)}${tail}`), len: t.length, name, cat, generic: GENERIC.has(p) }
})

/** Best brand for a lower-cased description: specific beats generic, then the earliest mention, then the longest pattern. */
function matchBrand(lower: string): [string, string, string] | undefined {
  let best: Compiled | undefined
  let bestIdx = Infinity
  for (const c of COMPILED) {
    const m = c.re.exec(lower)
    if (!m) continue
    const idx = m.index
    const better = !best
      || (best.generic && !c.generic)
      || (best.generic === c.generic && (idx < bestIdx || (idx === bestIdx && c.len > best.len)))
    if (better) { best = c; bestIdx = idx }
  }
  return best ? [best.re.source, best.name, best.cat] : undefined
}

export interface Matchable {
  merchant: string
  description: string
  amount: number
}

export function ruleMatches(rule: Rule, tx: Matchable): boolean {
  if (rule.direction === 'in' && tx.amount <= 0) return false
  if (rule.direction === 'out' && tx.amount >= 0) return false
  const hay = (rule.field === 'merchant' ? tx.merchant : tx.description).toLowerCase()
  const v = rule.value.toLowerCase()
  switch (rule.op) {
    case 'equals': return hay === v
    case 'startsWith': return hay.startsWith(v)
    case 'contains': return hay.includes(v)
    case 'regex':
      try { return new RegExp(rule.value, 'i').test(rule.field === 'merchant' ? tx.merchant : tx.description) } catch { return false }
  }
}

export interface Categorised {
  categoryId: string
  /** `rule` when a user rule decided, otherwise how the built-in engine got there. */
  via: 'rule' | 'brand' | 'keyword' | 'fallback'
  ruleId?: string
}

export function categorise(tx: Matchable, rules: readonly Rule[]): Categorised {
  for (const r of rules) if (ruleMatches(r, tx)) return { categoryId: r.categoryId, via: 'rule', ruleId: r.id }
  const lower = `${tx.description} ${tx.merchant}`.toLowerCase()
  const brand = matchBrand(lower)
  if (brand) {
    const cat = brand[2]
    // A brand mapped to income/transfer only makes sense with the right sign.
    if ((cat === 'salary' || cat === 'other-income') && tx.amount < 0) return { categoryId: UNCATEGORISED, via: 'fallback' }
    return { categoryId: cat, via: 'brand' }
  }
  for (const [re, cat] of KEYWORDS) {
    if (re.test(lower)) {
      if (cat === 'salary' && tx.amount < 0) continue
      return { categoryId: cat, via: 'keyword' }
    }
  }
  return { categoryId: tx.amount > 0 ? 'other-income' : UNCATEGORISED, via: 'fallback' }
}

/** Suggest a rule value (the stable, shortest useful token) for a merchant. */
export function suggestRuleValue(merchant: string): string {
  return merchant.trim()
}
