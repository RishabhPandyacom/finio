/**
 * Procedural engraved-banknote art: guilloche rosettes, wave bands, hatching and an isometric stack.
 * Everything is generated from constants here (never from user input), so the strings are safe to inject as SVG.
 * The portrait is the public-domain Duplessis portrait of Benjamin Franklin, engraved to ink-only line work
 * (see scripts/engrave-portrait.py) and used as an alpha mask so it follows the theme colour.
 */

const INK = '#173528'
const LINE = '#21503a'
const RED = '#8a2f3b'
const IND = '#4a5fe0'
const GOLD = '#d8b158'

const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/'
export const PORTRAIT_URL = `${base}art/franklin.webp`

function rng(seed: number): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const f = (n: number): string => n.toFixed(2)

function hatch(cx: number, cy: number, ang: number, gap: number, len: number, w: number, col: string, op: number): string {
  let d = ''
  for (let y = -len; y <= len; y += gap) d += `M${-len},${y}H${len}`
  return `<path transform="translate(${cx} ${cy}) rotate(${ang})" d="${d}" stroke="${col}" stroke-width="${w}" stroke-opacity="${op}" fill="none"/>`
}

function rosette(cx: number, cy: number, R: number, a: number, n: number, count: number, col: string, w: number): string {
  let out = ''
  for (let i = 0; i < count; i++) {
    const ph = (i * Math.PI * 2) / count
    let d = ''
    for (let t = 0; t <= 360; t += 4) {
      const th = (t * Math.PI) / 180
      const r = R + a * Math.sin(n * th + ph)
      d += `${t ? 'L' : 'M'}${f(cx + r * Math.cos(th))},${f(cy + r * Math.sin(th))}`
    }
    out += `<path d="${d}Z" fill="none" stroke="${col}" stroke-width="${w}"/>`
  }
  return out
}

function waveBand(x0: number, x1: number, y: number, amp: number, lam: number, count: number, col: string, w: number, vertical = false): string {
  let out = ''
  for (let i = 0; i < count; i++) {
    const ph = (i * Math.PI * 2) / count
    let d = ''
    for (let x = x0; x <= x1; x += 0.6) {
      const yy = y + amp * Math.sin(((x - x0) / lam) * Math.PI * 2 + ph)
      d += `${x === x0 ? 'M' : 'L'}${vertical ? `${f(yy)},${f(x)}` : `${f(x)},${f(yy)}`}`
    }
    out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`
  }
  return out
}

/** The flat-on note, drawn in a 156 × 66 box. `id` keeps clip/mask ids unique per instance. */
export function noteBody(id: string): string {
  const cx = 78, cy = 33
  const text = (x: number, y: number, s: string, size = 2.7, bold = true, fill = INK, ls = 0.25): string =>
    `<text x="${x}" y="${y}" font-size="${size}" letter-spacing="${ls}" font-family="Georgia, 'Times New Roman', serif" ${bold ? 'font-weight="700"' : ''} text-anchor="middle" fill="${fill}">${s}</text>`
  const corners = [[16, 16], [140, 16], [16, 50], [140, 50]]
    .map(([x, y]) => `${rosette(x!, y!, 5, 1.4, 9, 10, LINE, 0.16)}<text x="${x}" y="${y! + 1.4}" font-size="4" font-family="Georgia, serif" font-weight="700" text-anchor="middle" fill="${INK}">100</text>`)
    .join('')
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2
    return `<line x1="${f(122 + 9.6 * Math.cos(a))}" y1="${f(33 + 9.6 * Math.sin(a))}" x2="${f(122 + 11 * Math.cos(a))}" y2="${f(33 + 11 * Math.sin(a))}" stroke="${IND}" stroke-width=".2"/>`
  }).join('')
  return `
  <defs>
    <clipPath id="${id}-ov"><ellipse cx="${cx}" cy="${cy}" rx="17.5" ry="21.8"/></clipPath>
    <mask id="${id}-pm" maskUnits="userSpaceOnUse" x="${cx - 20}" y="${cy - 25}" width="40" height="50" style="mask-type:alpha"><image href="${PORTRAIT_URL}" x="${cx - 19}" y="${cy - 23.5}" width="38" height="47" preserveAspectRatio="xMidYMid slice"/></mask>
  </defs>
  <rect width="156" height="66" fill="#ecf1e2"/>
  <rect x="1.5" y="1.5" width="153" height="63" fill="none" stroke="${LINE}" stroke-width=".6"/>
  ${waveBand(10, 146, 5.2, 1.6, 9, 4, LINE, 0.22)}${waveBand(10, 146, 60.8, 1.6, 9, 4, LINE, 0.22)}
  <rect x="8.5" y="8.5" width="139" height="49" fill="none" stroke="${LINE}" stroke-width=".4"/>
  <rect x="10" y="10" width="136" height="46" fill="none" stroke="${LINE}" stroke-width=".2"/>
  ${corners}
  <ellipse cx="${cx}" cy="${cy}" rx="18.6" ry="22.9" fill="none" stroke="${LINE}" stroke-width=".5"/>
  <ellipse cx="${cx}" cy="${cy}" rx="17.5" ry="21.8" fill="#f3f6ea" stroke="${LINE}" stroke-width=".35"/>
  <g clip-path="url(#${id}-ov)">${hatch(cx, cy, 0, 0.75, 40, 0.18, LINE, 0.5)}<rect x="${cx - 20}" y="${cy - 25}" width="40" height="50" fill="${INK}" mask="url(#${id}-pm)"/></g>
  ${rosette(32, 41, 7.5, 1.7, 8, 12, LINE, 0.15)}<circle cx="32" cy="41" r="3.6" fill="none" stroke="${LINE}" stroke-width=".3"/>
  ${rosette(122, 33, 7.5, 1.7, 8, 12, IND, 0.15)}<circle cx="122" cy="33" r="3.6" fill="none" stroke="${IND}" stroke-width=".3"/><circle cx="122" cy="33" r="9.6" fill="none" stroke="${IND}" stroke-width=".35"/>${ticks}
  <line x1="101" y1="3" x2="101" y2="63" stroke="${IND}" stroke-width=".5" stroke-dasharray="1.2 .8" stroke-opacity=".7"/>
  ${text(31.5, 25, 'FINIO')}${text(31.5, 28.4, 'RESERVE NOTE')}
  ${text(122, 49.6, 'ONE HUNDRED', 2.5)}${text(122, 52.8, 'DOLLARS', 2.5)}
  <text x="104.5" y="15" font-size="2.3" font-family="Menlo, monospace" fill="${RED}">L 28461937 A</text>
  ${text(32, 55, 'SERIES 2026', 2, false, LINE, 0.4)}`
}

/** A single flat banknote as a complete SVG string. */
export function noteSvg(id: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 66" role="img" aria-label="A Finio reserve note">${noteBody(id)}</svg>`
}

/** The isometric stack of notes with a gold strap, as a complete SVG string (460 × 500 box). */
export function stackSvg(id: string): string {
  const rnd = rng(11)
  const s = 1.9, c = Math.cos(Math.PI / 6), W = 156, D = 66, H = 120, ox = 156, oy = 255
  const P = (x: number, y: number, z: number): [number, number] => [ox + (x - y) * c * s, oy + (x + y) * 0.5 * s - z * s]
  const poly = (pts: [number, number][]): string => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const topO = P(0, 0, H)
  const topM = `matrix(${c * s} ${0.5 * s} ${-c * s} ${0.5 * s} ${topO[0]} ${topO[1]})`
  const TOP = [P(0, 0, H), P(W, 0, H), P(W, D, H), P(0, D, H)]
  const LEFT = [P(0, D, H), P(W, D, H), P(W, D, 0), P(0, D, 0)]
  const RIGHT = [P(W, 0, H), P(W, D, H), P(W, D, 0), P(W, 0, 0)]
  const SX0 = 44, SX1 = 52
  const strapLeft = [P(SX0, D, H), P(SX1, D, H), P(SX1, D, 0), P(SX0, D, 0)]

  let sheets = ''
  for (let k = 1; k < 150; k++) {
    const z = (k * H) / 150
    const j = (rnd() - 0.5) * 0.35
    const a = P(0, D, z), b = P(W, D, z), d = P(W, 0, z)
    const major = k % 15 === 0
    sheets += `<polyline points="${poly([[a[0], a[1] + j], [b[0], b[1] + j], [d[0], d[1] + j]])}" fill="none" stroke="${INK}" stroke-width="${major ? 0.9 : 0.45}" stroke-opacity="${major ? 0.8 : 0.22 + rnd() * 0.35}"/>`
  }
  const strap = `<g transform="${topM}"><rect x="${SX0}" y="0" width="${SX1 - SX0}" height="66" fill="${GOLD}"/><path d="M${SX0},0 V66 M${SX1},0 V66" stroke="${INK}" stroke-width=".35"/><text transform="translate(${(SX0 + SX1) / 2 - 1.3} 33) rotate(-90)" font-size="3.8" font-family="Georgia, serif" font-weight="700" letter-spacing=".5" text-anchor="middle" fill="${INK}">$10,000</text></g>`
  const strapRules = Array.from({ length: 22 }, (_, i) => {
    const z = ((i + 0.5) * H) / 22
    const a = P(SX0, D, z), b = P(SX1, D, z)
    return `M${a[0]},${a[1]}L${b[0]},${b[1]}`
  }).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 500" role="img" aria-label="A banded stack of hundred-dollar notes">
  <defs>
    <linearGradient id="${id}-gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9efe0"/><stop offset="1" stop-color="#cdd9c3"/></linearGradient>
    <linearGradient id="${id}-gr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b6c7ae"/><stop offset="1" stop-color="#8ea88f"/></linearGradient>
    <filter id="${id}-bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <ellipse cx="240" cy="438" rx="170" ry="24" fill="#0a1a12" opacity=".3" filter="url(#${id}-bl)"/>
  <polygon points="${poly(LEFT)}" fill="url(#${id}-gl)"/><polygon points="${poly(RIGHT)}" fill="url(#${id}-gr)"/><polygon points="${poly(TOP)}" fill="#ecf1e2"/>
  ${sheets}
  <g transform="${topM}">${noteBody(id)}</g>
  ${strap}
  <polygon points="${poly(strapLeft)}" fill="#c99d43"/>
  <path d="${strapRules}" stroke="${INK}" stroke-width=".4" stroke-opacity=".45"/>
  <polygon points="${poly(strapLeft)}" fill="none" stroke="${INK}" stroke-width=".9"/>
  <polygon points="${poly(TOP)}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
  <polyline points="${poly([P(0, D, H), P(0, D, 0), P(W, D, 0), P(W, 0, 0), P(W, 0, H)])}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
  <polyline points="${poly([P(W, D, H), P(W, D, 0)])}" fill="none" stroke="${INK}" stroke-width="1.1"/>
  <polyline points="${poly([P(0, D, H), P(W, D, H), P(W, 0, H)])}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".8"/>
</svg>`
}

/** A gold coin face with a ridged rim, drawn in a 100 × 100 box. */
export function coinSvg(id: string): string {
  const ridges = Array.from({ length: 56 }, (_, i) => {
    const a = (i / 56) * Math.PI * 2
    return `<line x1="${f(50 + 46 * Math.cos(a))}" y1="${f(50 + 46 * Math.sin(a))}" x2="${f(50 + 49 * Math.cos(a))}" y2="${f(50 + 49 * Math.sin(a))}" stroke="#7a5a17" stroke-width="1.2"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true">
  <defs><radialGradient id="${id}-g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f6dc8e"/><stop offset=".55" stop-color="#d8b158"/><stop offset="1" stop-color="#a9852f"/></radialGradient></defs>
  <circle cx="50" cy="50" r="49" fill="url(#${id}-g)"/>${ridges}
  <circle cx="50" cy="50" r="41" fill="none" stroke="#7a5a17" stroke-width="1.4"/><circle cx="50" cy="50" r="38" fill="none" stroke="#fff6d6" stroke-opacity=".55" stroke-width=".8"/>
  ${rosette(50, 50, 30, 2.2, 9, 8, '#8a6a1f', 0.35)}
  <path d="M36 30h30v9H46v7h16v9H46v15H36z" fill="#8a6a1f"/><path d="M34 28h30v9H44v7h16v9H44v15H34z" fill="#f9e7a6" fill-opacity=".9"/>
</svg>`
}
