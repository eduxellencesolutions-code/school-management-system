'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export interface Countdown {
  state: string
  reason?: string
  term_id?: string
  term_name?: string
  session_name?: string
  start_date?: string
  end_date?: string
  timezone?: string
  server_now?: string
  target_at?: string
  seconds_remaining?: number
  days_remaining?: number
  can_edit?: boolean
  recently_changed?: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')

export function CountdownDisplay({ data, compact = false }: { data: Countdown; compact?: boolean }) {
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    if (!data.target_at || !['upcoming', 'active', 'approaching_end'].includes(data.state)) return
    const target = Date.parse(data.target_at)
    const offset = data.server_now ? Date.parse(data.server_now) - Date.now() : 0
    const tick = () => setLeft(Math.max(0, Math.floor((target - (Date.now() + offset)) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [data.target_at, data.server_now, data.state])

  const box = compact ? 'px-2 py-1 text-lg' : 'px-4 py-3 text-3xl sm:text-4xl'
  const tone = data.state === 'approaching_end' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'

  if (data.state === 'not_configured') {
    return (
      <div className={`rounded-xl border ${tone} p-4`}>
        <p className="text-sm font-semibold text-slate-900">Your academic term dates are not set</p>
        <p className="mt-1 text-sm text-slate-600">
          {data.can_edit ? 'Set your current term and its end date to start your countdown.' : 'Ask your school administrator to set the term dates.'}
        </p>
        {data.can_edit && <Link href={data.term_id ? '/term-overview' : '/settings/academic'} className="mt-3 inline-block text-sm font-medium underline">Set up the academic calendar</Link>}
      </div>
    )
  }
  if (data.state === 'closed') {
    return (
      <div className={`rounded-xl border ${tone} p-4`}>
        <p className="text-sm font-semibold text-slate-900">TERM CLOSED</p>
        <p className="mt-1 text-sm text-slate-600">{data.term_name} has been closed. Its records stay available in your academic history.</p>
        <Link href="/term-closure" className="mt-3 inline-block text-sm font-medium underline">Continue to next-term setup</Link>
      </div>
    )
  }
  if (data.state === 'ended' || (left === 0)) {
    return (
      <div className={`rounded-xl border ${tone} p-4`}>
        <p className="text-sm font-semibold text-slate-900">TERM ENDED</p>
        <p className="mt-1 text-sm text-slate-600">{data.term_name} has ended. Begin term closure and archiving. Nothing is closed or archived until you confirm.</p>
        <Link href="/term-closure" className="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">START TERM CLOSURE WIZARD</Link>
      </div>
    )
  }

  const s = left ?? data.seconds_remaining ?? 0
  const parts = [
    { v: Math.floor(s / 86400), l: 'DAYS' }, { v: Math.floor((s % 86400) / 3600), l: 'HOURS' },
    { v: Math.floor((s % 3600) / 60), l: 'MINUTES' }, { v: s % 60, l: 'SECONDS' },
  ]
  return (
    <div className={`rounded-xl border ${tone} p-4`}>
      <p className="text-xs font-semibold tracking-wide text-slate-600">TIME REMAINING UNTIL THE END OF YOUR TERM</p>
      <div role="timer" aria-label={`${parts[0].v} days ${parts[1].v} hours remaining until the end of ${data.term_name ?? 'your term'}`} className="mt-2 flex flex-wrap items-center gap-2">
        {parts.map((p, i) => (
          <div key={p.l} className="flex items-center gap-2">
            <div className={`rounded-lg bg-slate-900 text-center font-bold tabular-nums text-white ${box}`}>
              {left === null ? '--' : pad(p.v)}
              <div className="text-[10px] font-medium tracking-wide text-slate-300">{p.l}</div>
            </div>
            {i < 3 && <span className="text-xl font-bold text-slate-400" aria-hidden="true">:</span>}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-600">
        {data.term_name}{data.session_name ? `, ${data.session_name}` : ''} ends on {data.end_date} ({data.timezone})
        {data.recently_changed ? ' - the end date was recently changed' : ''}
      </p>
      {data.state === 'approaching_end' && (
        <p className="mt-2 text-sm text-amber-900">Your {data.term_name} ends in {data.days_remaining} day(s). Begin preparing for term closure. <Link href="/term-closure" className="font-medium underline">Open the closure checklist</Link></p>
      )}
      {data.state === 'upcoming' && <p className="mt-2 text-xs text-slate-600">This term has not started yet.</p>}
    </div>
  )
}

export default function TermCountdown({ compact = false }: { compact?: boolean }) {
  const supabase = createClient()
  const [data, setData] = useState<Countdown | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: d, error: e } = await createClient().rpc('get_term_countdown')
    if (e) setError(e.message)
    else { setError(null); setData(d as Countdown) }
  }, [])

  useEffect(() => {
    void load()
    const onVisible = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load, supabase])

  if (error) return null
  if (!data) return <div className="h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden="true" />
  return <CountdownDisplay data={data} compact={compact} />
}
