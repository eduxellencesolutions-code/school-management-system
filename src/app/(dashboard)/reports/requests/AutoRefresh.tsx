'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function AutoRefresh({ active, everyMs = 15000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const tick = () => { if (document.visibilityState === 'visible') router.refresh() }
    const id = setInterval(tick, everyMs)
    window.addEventListener('focus', tick)
    return () => { clearInterval(id); window.removeEventListener('focus', tick) }
  }, [active, everyMs, router])
  return null
}