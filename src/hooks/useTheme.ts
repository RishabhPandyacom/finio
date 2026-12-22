import { useEffect } from 'react'
import { useStore } from '../store/useStore'

export function applyTheme(t: 'light' | 'dark' | 'system'): void {
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  try { localStorage.setItem('finio-theme', t) } catch { /* private mode */ }
}

export function useTheme(): void {
  const theme = useStore((s) => s.settings.theme)
  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = (): void => applyTheme('system')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [theme])
}
