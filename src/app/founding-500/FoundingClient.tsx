'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

function sessionId() {
  try {
    let s = sessionStorage.getItem('f500s')
    if (!s) { s = crypto.randomUUID(); sessionStorage.setItem('f500s', s) }
    return s
  } catch { return 'anonymous-session' }
}

export function track(event: string) {
  if (typeof window === 'undefined' || navigator.doNotTrack === '1') return
  const p = new URLSearchParams(window.location.search)
  void createClient().rpc('track_founding_event', {
    p_event: event, p_session: sessionId(),
    p_source: p.get('utm_source'), p_medium: p.get('utm_medium'), p_campaign: p.get('utm_campaign'),
  })
}

export function Tracker() {
  useEffect(() => { track('page_view') }, [])
  return null
}

export function TrackedLink({ href, event, className, children, external = false }: { href: string; event: string; className?: string; children: React.ReactNode; external?: boolean }) {
  const [url, setUrl] = useState(href)
  useEffect(() => {
    if (external || !window.location.search) return
    setUrl(href + (href.includes('?') ? '&' : '?') + window.location.search.slice(1))
  }, [href, external])
  return (
    <a href={url} className={className} onClick={() => track(event)} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  )
}

export function DemoVideo({ src, poster, captions }: { src: string; poster?: string; captions?: string }) {
  const tx = useTx('auto.founding500FoundingClient')
  const [started, setStarted] = useState(false)
  const counted = useRef(false)
  const yt = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/.exec(src)
  const vimeo = /vimeo\.com\/(\d+)/.exec(src)
  const once = () => { if (!counted.current) { counted.current = true; track('video_play') } }

  if (yt || vimeo) {
    const embed = yt
      ? `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0&cc_load_policy=1`
      : `https://player.vimeo.com/video/${vimeo![1]}?autoplay=1`
    if (!started) {
      return (
        <button type="button" aria-label={tx('playTheProductDemonstrationVideo')} onClick={() => { once(); setStarted(true) }}
          className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900 text-white">
          {poster ? <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" loading="lazy" /> : null}
          <span className="relative rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-900">{tx('watchTheDemo')}</span>
        </button>
      )
    }
    return <iframe src={embed} title={tx('eduxellenceProductDemonstration')} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="aspect-video w-full rounded-xl" />
  }
  return (
    <video controls preload="none" poster={poster || undefined} onPlay={once} className="aspect-video w-full rounded-xl bg-black">
      <source src={src} />
      {captions ? <track kind="captions" src={captions} srcLang="en" label={tx('english')} default /> : null}
    </video>
  )
}
