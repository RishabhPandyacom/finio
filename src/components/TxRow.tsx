import { formatDate } from '../lib/dates'
import type { Category, Transaction } from '../lib/types'
import { useFmt } from '../hooks/useData'
import { CatDot } from './Icon'
import { cx } from './ui'

export function TxRow({ tx, cat, account, onClick, right, selected }: { tx: Transaction; cat?: Category; account?: string; onClick?: () => void; right?: React.ReactNode; selected?: boolean }) {
  const { m } = useFmt()
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('flex w-full items-center gap-3 px-5 py-2.5 text-left', onClick && 'transition hover:bg-primary/5', selected && 'bg-primary/8')}>
      <CatDot icon={cat?.icon ?? 'CircleDashed'} color={cat?.color ?? '#6c7a89'} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-[480]">{tx.merchant}</span>
        <span className="block truncate text-[12.5px] text-faint">{formatDate(tx.date)} · {cat?.name ?? 'Other'}{account ? ` · ${account}` : ''}</span>
      </span>
      {right}
      <span className={cx('num shrink-0 text-[14.5px] font-[520]', tx.amount > 0 && 'text-pos')}>{m(tx.amount, { sign: true })}</span>
    </Tag>
  )
}
