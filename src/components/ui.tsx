import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'

const cx = (...a: (string | false | null | undefined)[]): string => a.filter(Boolean).join(' ')
export { cx }

/* ───────── Button ───────── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'
const V: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:brightness-110 active:brightness-95 shadow-[0_1px_2px_rgba(82,102,235,.4),inset_0_1px_0_rgba(255,255,255,.18)]',
  secondary: 'bg-primary/10 text-text hover:bg-primary/15 dark:bg-white/10 dark:hover:bg-white/15',
  ghost: 'text-muted hover:bg-primary/8 hover:text-text dark:hover:bg-white/8',
  danger: 'bg-neg/10 text-neg hover:bg-neg/15',
}
const S: Record<Size, string> = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-[14.5px] gap-2', lg: 'h-12 px-6 text-[15.5px] gap-2' }

export function Button({ variant = 'secondary', size = 'md', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button {...p} className={cx('inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-pill font-[500] transition disabled:opacity-45', V[variant], S[size], className)} />
}

export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button {...p} aria-label={label} title={label} className={cx('grid size-8 place-items-center rounded-full text-muted transition hover:bg-primary/8 hover:text-text dark:hover:bg-white/8', className)}>
      {children}
    </button>
  )
}

/* ───────── Surfaces ───────── */
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx('rounded-lg border border-line bg-card shadow-card', className)} />
}

export function CardHead({ title, hint, right }: { title: ReactNode; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 pt-5">
      <div>
        <h3 className="text-[15px] font-[560] tracking-[-0.005em]">{title}</h3>
        {hint && <p className="mt-0.5 text-[13px] text-faint">{hint}</p>}
      </div>
      {right}
    </div>
  )
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'pos' | 'warn' | 'neg' | 'primary'; children: ReactNode; className?: string }) {
  const t = { neutral: 'bg-subtle text-muted', pos: 'bg-pos/12 text-pos', warn: 'bg-warn/14 text-warn', neg: 'bg-neg/12 text-neg', primary: 'bg-primary/12 text-primary' }[tone]
  return <span className={cx('inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11.5px] font-[520]', t, className)}>{children}</span>
}

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded-[5px] border border-line-strong bg-subtle px-1.5 py-px font-sans text-[11px] font-[500] text-muted">{children}</kbd>
)

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('text-eyebrow font-[520] uppercase tracking-[0.08em] text-faint', className)}>{children}</p>
}

/* ───────── Inputs ───────── */
const field = 'w-full rounded-md border border-line-strong bg-card px-3 text-[14.5px] text-text outline-none transition placeholder:text-faint focus:border-primary focus:ring-4 focus:ring-primary/15'
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input id={useFieldId()} {...p} className={cx(field, 'h-10', className)} />
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea id={useFieldId()} {...p} className={cx(field, 'py-2', className)} />
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select id={useFieldId()} {...p} className={cx(field, 'h-10 appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8', className)} style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2370707d' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")` }} />

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div className="block">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-[500] text-muted">{label}</label>
      <FieldCtx.Provider value={id}>{children}</FieldCtx.Provider>
      {hint && <p className="mt-1 text-[12px] text-faint">{hint}</p>}
    </div>
  )
}
const FieldCtx = createContext<string | undefined>(undefined)
export const useFieldId = (): string | undefined => useContext(FieldCtx)

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-10 shrink-0 rounded-full transition', checked ? 'bg-primary' : 'bg-line-strong')}>
      <span className={cx('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-4')} />
    </button>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={cx('inline-flex rounded-pill bg-subtle p-1', className)}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cx('h-7 rounded-pill px-3 text-[13px] font-[500] transition', value === o.value ? 'bg-card text-text shadow-sm' : 'text-muted hover:text-text')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ProgressBar({ value, color = 'var(--color-primary)', marker, className }: { value: number; color?: string; marker?: number; className?: string }) {
  return (
    <div className={cx('relative h-2 overflow-hidden rounded-full bg-subtle', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, background: color }} />
      {marker !== undefined && <div className="absolute top-0 h-full w-0.5 bg-text/55" style={{ left: `${Math.min(100, marker * 100)}%` }} />}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-4 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">{icon}</div>}
      <h3 className="text-[17px] font-[540]">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-[14px] text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/* ───────── Dialog ───────── */
export function Dialog({ open, onClose, title, children, width = 480, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
        if (!f.length) return
        const first = f[0]!, last = f[f.length - 1]!
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus(), 30)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey, true); clearTimeout(t); document.body.style.overflow = ''; prev?.focus?.() }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-night/45 backdrop-blur-[3px]" onClick={onClose} style={{ animation: 'rise .2s ease-out both' }} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width, animation: 'rise .25s cubic-bezier(.2,.7,.2,1) both' }}
        className="relative flex max-h-[90vh] w-full flex-col rounded-xl border border-line bg-card shadow-float">
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-[19px] font-[540] tracking-[-0.01em]">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X size={17} /></IconButton>
        </div>
        <div className="scroll-thin overflow-y-auto px-6 pb-2 pt-2">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-6 pb-5 pt-4">{footer}</div>}
        {!footer && <div className="pb-4" />}
      </div>
    </div>,
    document.body,
  )
}

/* ───────── Toasts ───────── */
interface ToastItem { id: number; text: string; action?: { label: string; run: () => void }; tone?: 'ok' | 'error' }
type Listener = (t: ToastItem[]) => void
let toasts: ToastItem[] = []
const listeners = new Set<Listener>()
let seq = 0
export function toast(text: string, o: { action?: ToastItem['action']; tone?: ToastItem['tone']; ms?: number } = {}): void {
  const t: ToastItem = { id: ++seq, text, action: o.action, tone: o.tone }
  toasts = [...toasts, t]
  listeners.forEach((l) => l(toasts))
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); listeners.forEach((l) => l(toasts)) }, o.ms ?? (o.action ? 7000 : 3600))
}

export function Toaster() {
  const [list, setList] = useState<ToastItem[]>([])
  useEffect(() => { listeners.add(setList); return () => { listeners.delete(setList) } }, [])
  const dismiss = useCallback((id: number) => { toasts = toasts.filter((x) => x.id !== id); listeners.forEach((l) => l(toasts)) }, [])
  return createPortal(
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} style={{ animation: 'rise .3s cubic-bezier(.2,.7,.2,1) both' }}
          className={cx('pointer-events-auto flex items-center gap-3 rounded-pill bg-night py-2.5 pl-5 pr-3 text-[14px] text-on-dark shadow-float', t.tone === 'error' && 'ring-1 ring-neg')}>
          <span>{t.text}</span>
          {t.action && <button className="rounded-pill bg-white/12 px-3 py-1 text-[13px] font-[520] hover:bg-white/20" onClick={() => { t.action!.run(); dismiss(t.id) }}>{t.action.label}</button>}
        </div>
      ))}
    </div>,
    document.body,
  )
}
