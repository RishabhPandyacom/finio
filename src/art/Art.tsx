import { useId, useMemo, type CSSProperties } from 'react'
import { coinSvg, noteSvg, stackSvg } from './banknote'

type P = { className?: string; style?: CSSProperties }
const clean = (id: string): string => id.replace(/[^a-zA-Z0-9]/g, '')

export function CashStack({ className, style }: P) {
  const id = clean(useId())
  const html = useMemo(() => stackSvg(`s${id}`), [id])
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />
}

export function Note({ className, style }: P) {
  const id = clean(useId())
  const html = useMemo(() => noteSvg(`n${id}`), [id])
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />
}

export function Coin({ className, style }: P) {
  const id = clean(useId())
  const html = useMemo(() => coinSvg(`c${id}`), [id])
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />
}
