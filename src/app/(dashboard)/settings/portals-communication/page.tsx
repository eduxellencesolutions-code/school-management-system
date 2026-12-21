'use client'
// FILE: src/app/(dashboard)/settings/portals-communication/page.tsx
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const LABELS: Record<string, string> = {
  'tertiary.student_portal': 'Student portal',
  'tertiary.course_registration': 'Course registration in the student portal',
  'tertiary.published_results': 'Published results',
  'tertiary.result_pdf': 'Result PDFs',
  'tertiary.academic_history': 'Academic history',
  'tertiary.attendance': 'Attendance',
  'tertiary.parent_portal': 'Parent portal',
  'tertiary.parent_view_results': 'Parents can view results',
}

export default function PortalsCommunicationPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_portal_comm_overview').then(({ data, error }) => { if (error) setErr(error.message); else setD(data as Row) })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">Loading...</p>
  const wallet: Row | null = d.wallet
  const balanceKey = wallet ? Object.keys(wallet).find((k) => /balance/i.test(k)) : undefined
  const autos: Row[] = d.automations ?? []

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Portals and communication</h1>
        <p className="page-subtitle">What your plan includes for students and parents, and how messages are sent and paid for.</p>
      </div>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Portal capabilities</h2>
        <p className="text-sm text-ink-muted">These come from your plan. Parents get access only through the links you create on the <Link href="/parents" className="underline">Parents</Link> page; nothing is switched on automatically.</p>
        <ul className="flex flex-col gap-2">
          {(d.capabilities as Row[]).map((c) => (
            <li key={c.key} className="flex items-start gap-3 text-sm">
              <span className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${c.enabled ? 'bg-green-50 text-green-700' : 'bg-blue-50 text-blue-700'}`}>{c.enabled ? 'Included' : 'Not in your plan'}</span>
              <span className="text-ink">{LABELS[c.key] ?? c.key}
                {!c.enabled && <span className="text-xs text-ink-muted"> {c.lowest_tier ? `- available from ${c.lowest_tier}` : '- not offered on any plan'}</span>}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/settings/billing/wizard" className="text-xs font-medium underline">Compare plans</Link>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Communication</h2>
        <p className="text-sm text-ink-muted">In-app notifications are included. SMS and other provider messages carry provider charges and are paid from your wallet, so they are not unlimited or free. Messages respect each contact&apos;s consent and preferences ({d.consent_records} consent record(s) on file).</p>
        <p className="text-sm text-ink">Wallet: {wallet ? (balanceKey ? <strong>{String(wallet[balanceKey])}</strong> : 'set up') : 'no wallet yet'}</p>
        <div className="flex flex-wrap gap-4 text-xs font-medium">
          <Link href="/settings/wallet" className="underline">Wallet and top-ups</Link>
          <Link href="/messaging" className="underline">Messaging</Link>
          <Link href="/announcements" className="underline">Announcements</Link>
          <Link href="/settings/notifications" className="underline">Your notification preferences</Link>
        </div>
        {autos.length > 0 && (
          <div className="text-sm">
            <p className="font-medium text-ink mb-1">Automatic messages</p>
            {autos.map((a, i) => {
              const label = String(a.event_type ?? a.event ?? a.type ?? a.name ?? a.key ?? `Automation ${i + 1}`)
              const flags = Object.entries(a).filter(([k, v]) => typeof v === 'boolean' && k !== 'id')
              return <p key={a.id ?? i} className="text-ink-muted">{label.replace(/_/g, ' ')}: {flags.map(([k, v]) => `${k.replace(/_/g, ' ')} ${v ? 'on' : 'off'}`).join(', ') || 'configured'}</p>
            })}
          </div>
        )}
      </section>
    </div>
  )
}
