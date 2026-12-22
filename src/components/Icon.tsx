import { ArrowLeftRight, Bike, Briefcase, Car, CircleDashed, Clapperboard, Gift, GraduationCap, HandCoins, HeartPulse, House, Laptop, PiggyBank, Plane, Receipt, Repeat, ShieldCheck, ShoppingBag, ShoppingBasket, Sparkles, Target, UtensilsCrossed, Zap, type LucideIcon } from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  ArrowLeftRight, Bike, Briefcase, Car, CircleDashed, Clapperboard, Gift, GraduationCap, HandCoins, HeartPulse, House, Laptop, PiggyBank, Plane, Receipt, Repeat, ShieldCheck, ShoppingBag, ShoppingBasket, Sparkles, Target, UtensilsCrossed, Zap,
}
export const GOAL_ICONS = ['ShieldCheck', 'Plane', 'House', 'Car', 'Laptop', 'GraduationCap', 'Gift', 'PiggyBank', 'Bike', 'Target'] as const

export function Icon({ name, size = 16, className, strokeWidth = 1.8 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const C = MAP[name] ?? CircleDashed
  return <C size={size} className={className} strokeWidth={strokeWidth} aria-hidden />
}

/** A category chip: tinted rounded square with its icon. */
export function CatDot({ icon, color, size = 32 }: { icon: string; color: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[10px]" style={{ width: size, height: size, background: `${color}22`, color }}>
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </span>
  )
}
