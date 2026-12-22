import { useEffect } from 'react'

/** Fades `.reveal` elements in as they scroll into view. */
export function useReveal(): void {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal')
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -4% 0px', threshold: 0 })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])
}
