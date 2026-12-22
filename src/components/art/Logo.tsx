/** The Finio seal: a deep-ink disc, a gold hairline ring and a serif F, like the mark on a reserve note. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="32" fill="#14173a" />
      <circle cx="32" cy="32" r="28.2" fill="none" stroke="#d9b45c" strokeWidth="1.3" />
      <circle cx="32" cy="32" r="25.4" fill="none" stroke="#d9b45c" strokeWidth="0.5" opacity=".55" />
      <path d="M21 17h22v7h-2.5v-3H32v8h6.5v-3H41v9h-2.5v-3H32v13h4.5v2.5h-14V45H27V21h-3.5v3H21z" fill="#e8c978" />
    </svg>
  )
}

export function Logo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="text-[19px] font-[560] tracking-[-0.02em]">Finio</span>
    </span>
  )
}
