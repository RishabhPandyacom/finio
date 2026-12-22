import { area, curveMonotoneX, line } from 'd3-shape'
import { scaleBand, scaleLinear } from 'd3-scale'
import { useMemo, useState, type ReactNode } from 'react'
import { useSize } from '../../hooks/useSize'

const AXIS = 'var(--c-faint)'
const GRID = 'var(--c-line)'

function niceTicks(min: number, max: number, n = 4): number[] {
  if (max === min) return [min]
  const step0 = (max - min) / n
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6)
  return out
}

function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const w = 168
  const left = Math.min(Math.max(x - w / 2, 4), Math.max(4, width - w - 4))
  return (
    <div className="pointer-events-none absolute z-10 rounded-md border border-line bg-card px-3 py-2 text-[12.5px] shadow-float" style={{ left, top: Math.max(0, y - 8), width: w, transform: 'translateY(-100%)' }}>
      {children}
    </div>
  )
}

/* ───────── Area / line ───────── */
export interface Pt { x: string; y: number; low?: number; high?: number }

export function AreaChart({ data, height = 240, color = 'var(--color-primary)', fmt, label, tipLabel, zero = false, xTicks = 6, markers = [], baseline, compare, compareLabel, yWidth = 52 }: {
  data: Pt[]; height?: number; color?: string; fmt: (v: number) => string; label?: (x: string) => string; tipLabel?: (x: string) => string; zero?: boolean; xTicks?: number; markers?: { x: string; text: string }[]
  /** A dashed reference level, such as the previous close. */
  baseline?: number
  /** A second, dashed series on the same scale (for example, money invested). */
  compare?: number[]
  compareLabel?: string
  yWidth?: number
}) {
  const [ref, w] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { t: 12, r: 12, b: 26, l: yWidth }
  const g = useMemo(() => {
    if (!data.length || !w) return null
    const lows = data.map((d) => d.low ?? d.y), highs = data.map((d) => d.high ?? d.y)
    if (baseline !== undefined) { lows.push(baseline); highs.push(baseline) }
    if (compare) { lows.push(...compare); highs.push(...compare) }
    let lo = Math.min(...lows), hi = Math.max(...highs)
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.1
    const y = scaleLinear().domain([lo - (lo === 0 && zero ? 0 : pad), hi + pad]).range([height - m.b, m.t])
    const x = scaleLinear().domain([0, Math.max(1, data.length - 1)]).range([m.l, w - m.r])
    const ticks = niceTicks(y.domain()[0]!, y.domain()[1]!)
    const ln = line<Pt>().x((_, i) => x(i)).y((d) => y(d.y)).curve(curveMonotoneX)(data)
    const ar = area<Pt>().x((_, i) => x(i)).y0(y(Math.max(y.domain()[0]!, Math.min(0, y.domain()[1]!) || y.domain()[0]!))).y1((d) => y(d.y)).curve(curveMonotoneX)(data)
    const band = data[0]?.low !== undefined ? area<Pt>().x((_, i) => x(i)).y0((d) => y(d.low!)).y1((d) => y(d.high!)).curve(curveMonotoneX)(data) : null
    const cmp = compare ? line<number>().x((_, i) => x(i)).y((v) => y(v)).curve(curveMonotoneX)(compare) : null
    return { x, y, ticks, ln, ar, band, cmp }
  }, [data, w, height, zero, baseline, compare, m.l])
  const gid = useMemo(() => `ag-${Math.random().toString(36).slice(2, 8)}`, [])
  // Fewer labels on narrow screens so they never collide.
  const step = Math.max(1, Math.round(data.length / Math.min(xTicks, Math.max(2, Math.floor((w || 600) / 95)))))

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {g && (
        <svg width={w} height={height} role="img" aria-label="Chart" onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const i = Math.round(g.x.invert(e.clientX - r.left))
            setHover(Math.max(0, Math.min(data.length - 1, i)))
          }}>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.28" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {g.ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={g.y(t)} y2={g.y(t)} stroke={GRID} strokeDasharray={t === 0 ? undefined : '2 4'} />
              <text x={m.l - 8} y={g.y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill={AXIS} className="num">{fmt(t)}</text>
            </g>
          ))}
          {data.map((d, i) => i % step === 0 && (data.length - 1 - i >= step * 0.6 || i === data.length - 1) ? (
            <text key={d.x} x={g.x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : 'middle'} fontSize="11" fill={AXIS}>{label ? label(d.x) : d.x}</text>
          ) : null)}
          {g.band && <path d={g.band} fill={color} opacity="0.1" />}
          {baseline !== undefined && <line x1={m.l} x2={w - m.r} y1={g.y(baseline)} y2={g.y(baseline)} stroke="var(--c-faint)" strokeDasharray="2 4" opacity="0.8" />}
          {g.cmp && <path d={g.cmp} fill="none" stroke="var(--c-faint)" strokeWidth="1.6" strokeDasharray="4 4" />}
          {g.ar && <path d={g.ar} fill={`url(#${gid})`} />}
          {g.ln && <path d={g.ln} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
          {markers.map((mk) => {
            const i = data.findIndex((d) => d.x === mk.x)
            return i < 0 ? null : <g key={mk.x}><line x1={g.x(i)} x2={g.x(i)} y1={m.t} y2={height - m.b} stroke="var(--c-neg)" strokeDasharray="3 3" /><text x={g.x(i) + 6} y={m.t + 10} fontSize="11" fill="var(--c-neg)">{mk.text}</text></g>
          })}
          {hover !== null && data[hover] && (
            <g>
              <line x1={g.x(hover)} x2={g.x(hover)} y1={m.t} y2={height - m.b} stroke="var(--c-line-strong)" />
              <circle cx={g.x(hover)} cy={g.y(data[hover]!.y)} r="5" fill="var(--c-card)" stroke={color} strokeWidth="2.4" />
            </g>
          )}
        </svg>
      )}
      {g && hover !== null && data[hover] && (
        <Tip x={g.x(hover)} y={g.y(data[hover]!.y)} width={w}>
          <div className="text-faint">{tipLabel ? tipLabel(data[hover]!.x) : label ? label(data[hover]!.x) : data[hover]!.x}</div>
          <div className="num text-[15px] font-[560]">{fmt(data[hover]!.y)}</div>
          {compare?.[hover] !== undefined && <div className="num flex justify-between text-faint"><span>{compareLabel}</span><span>{fmt(compare[hover]!)}</span></div>}
          {data[hover]!.low !== undefined && <div className="num text-faint">{fmt(data[hover]!.low!)} – {fmt(data[hover]!.high!)}</div>}
        </Tip>
      )}
    </div>
  )
}

/* ───────── Grouped bars ───────── */
export interface BarDatum { x: string; a: number; b: number }

export function BarChart({ data, height = 220, fmt, label, aLabel = 'Income', bLabel = 'Spending', onPick, active }: {
  data: BarDatum[]; height?: number; fmt: (v: number) => string; label: (x: string) => string; aLabel?: string; bLabel?: string; onPick?: (x: string) => void; active?: string
}) {
  const [ref, w] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const m = { t: 10, r: 8, b: 26, l: 52 }
  const g = useMemo(() => {
    if (!data.length || !w) return null
    const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b]))
    const y = scaleLinear().domain([0, max * 1.08]).range([height - m.b, m.t])
    const x = scaleBand<number>().domain(data.map((_, i) => i)).range([m.l, w - m.r]).paddingInner(0.28).paddingOuter(0.1)
    return { y, x, ticks: niceTicks(0, y.domain()[1]!, 4) }
  }, [data, w, height])

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {g && (
        <svg width={w} height={height} role="img" aria-label="Income and spending by month" onMouseLeave={() => setHover(null)}>
          {g.ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={g.y(t)} y2={g.y(t)} stroke={GRID} strokeDasharray={t === 0 ? undefined : '2 4'} />
              <text x={m.l - 8} y={g.y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill={AXIS} className="num">{fmt(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const bw = g.x.bandwidth()
            const x0 = g.x(i)!
            const half = (bw - 2) / 2
            const on = active === d.x
            return (
              <g key={d.x} onMouseEnter={() => setHover(i)} onClick={() => onPick?.(d.x)} style={{ cursor: onPick ? 'pointer' : undefined }} opacity={active && !on ? 0.5 : 1}>
                <rect x={x0 - 2} y={m.t} width={bw + 4} height={height - m.t - m.b} fill={hover === i ? 'var(--c-subtle)' : 'transparent'} rx="6" />
                <rect x={x0} y={g.y(d.a)} width={half} height={Math.max(0, g.y(0) - g.y(d.a))} rx="3" fill="var(--c-pos)" opacity="0.9" />
                <rect x={x0 + half + 2} y={g.y(d.b)} width={half} height={Math.max(0, g.y(0) - g.y(d.b))} rx="3" fill="var(--color-primary)" />
                <text x={x0 + bw / 2} y={height - 8} textAnchor="middle" fontSize="11" fill={on ? 'var(--c-text)' : AXIS} fontWeight={on ? 600 : 400}>{label(d.x)}</text>
              </g>
            )
          })}
        </svg>
      )}
      {g && hover !== null && data[hover] && (
        <Tip x={g.x(hover)! + g.x.bandwidth() / 2} y={Math.min(g.y(data[hover]!.a), g.y(data[hover]!.b))} width={w}>
          <div className="text-faint">{label(data[hover]!.x)}</div>
          <div className="num flex justify-between"><span className="text-pos">{aLabel}</span><b className="font-[560]">{fmt(data[hover]!.a)}</b></div>
          <div className="num flex justify-between"><span className="text-primary">{bLabel}</span><b className="font-[560]">{fmt(data[hover]!.b)}</b></div>
          <div className="num flex justify-between border-t border-line pt-1 mt-1"><span className="text-faint">Net</span><b className="font-[560]">{fmt(data[hover]!.a - data[hover]!.b)}</b></div>
        </Tip>
      )}
    </div>
  )
}

/* ───────── Donut ───────── */
export interface Slice { id: string; label: string; value: number; color: string }

export function Donut({ slices, size = 188, thickness = 22, center, fmt, active, onHover }: {
  slices: Slice[]; size?: number; thickness?: number; center?: ReactNode; fmt: (v: number) => string; active?: string | null; onHover?: (id: string | null) => void
}) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let acc = 0
  const gap = slices.length > 1 ? 2.5 : 0
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Spending by category" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-subtle)" strokeWidth={thickness} />
        {slices.map((s) => {
          const len = (s.value / total) * c
          const dash = Math.max(0, len - gap)
          const el = (
            <circle key={s.id} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={active === s.id ? thickness + 4 : thickness}
              strokeDasharray={`${dash} ${c - dash}`} strokeDashoffset={-acc} strokeLinecap="butt"
              opacity={active && active !== s.id ? 0.35 : 1} style={{ transition: 'all .2s' }}
              onMouseEnter={() => onHover?.(s.id)} onMouseLeave={() => onHover?.(null)}><title>{`${s.label}: ${fmt(s.value)}`}</title></circle>
          )
          acc += len
          return el
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>
    </div>
  )
}

/* ───────── Sparkline ───────── */
export function Sparkline({ values, width = 120, height = 36, color = 'var(--color-primary)', fill = true }: { values: number[]; width?: number; height?: number; color?: string; fill?: boolean }) {
  const gid = useMemo(() => `sp-${Math.random().toString(36).slice(2, 8)}`, [])
  if (values.length < 2) return <svg width={width} height={height} />
  const lo = Math.min(...values), hi = Math.max(...values)
  const x = scaleLinear().domain([0, values.length - 1]).range([2, width - 2])
  const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([height - 3, 3])
  const pts = values.map((v, i) => ({ v, i }))
  const ln = line<{ v: number; i: number }>().x((d) => x(d.i)).y((d) => y(d.v)).curve(curveMonotoneX)(pts)!
  const ar = area<{ v: number; i: number }>().x((d) => x(d.i)).y0(height).y1((d) => y(d.v)).curve(curveMonotoneX)(pts)!
  return (
    <svg width={width} height={height} aria-hidden>
      <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.25" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {fill && <path d={ar} fill={`url(#${gid})`} />}
      <path d={ln} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/* ───────── Ring (goal progress) ───────── */
export function Ring({ value, size = 64, thickness = 7, color = 'var(--color-primary)', children }: { value: number; size?: number; thickness?: number; color?: string; children?: ReactNode }) {
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c-subtle)" strokeWidth={thickness} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round" strokeDasharray={`${Math.min(1, value) * c} ${c}`} style={{ transition: 'stroke-dasharray .8s ease-out' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}
