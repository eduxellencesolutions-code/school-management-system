'use client'
// FILE: src/app/(dashboard)/settings/portals-communication/page.tsx
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const buildLABELS = (tx: (key: any) => string): Record<string, string> => ({
  'tertiary.student_portal': tx('studentPortal'),
  'tertiary.course_registration': tx('courseRegistrationInTheStudent'),
  'tertiary.published_results': tx('publishedResults'),
  'tertiary.result_pdf': tx('resultPdfs'),
  'tertiary.academic_history': tx('academicHistory'),
  'tertiary.attendance': tx('attendance'),
  'tertiary.parent_portal': tx('parentPortal'),
  'tertiary.parent_view_results': tx('parentsCanViewResults'),
})

export default function PortalsCommunicationPage() {
  const tx = useTx('auto.dashboardSettingsPortalsCommunicationPage')
  const LABELS = buildLABELS(tx)
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_portal_comm_overview').then(({ data, error }) => { if (error) setErr(error.message); else setD(data as Row) })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">{tx('loading')}</p>
  const wallet: Row | null = d.wallet
  const balanceKey = wallet ? Object.keys(wallet).find((k) => /balance/i.test(k)) : undefined
  const autos: Row[] = d.automations ?? []

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{tx('portalsAndCommunication')}</h1>
        <p className="page-subtitle">{tx('whatYourPlanIncludesFor')}</p>
      </div>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">{tx('portalCapabilities')}</h2>
        <p className="text-sm text-ink-muted">{tx('theseComeFromYourPlan')} <Link href="/parents" className="underline">{tx('parents')}</Link> {tx('pageNothingIsSwitchedOn')}</p>
        <ul className="flex flex-col gap-2">
          {(d.capabilities as Row[]).map((c) => (
            <li key={c.key} className="flex items-start gap-3 text-sm">
              <span className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${c.enabled ? 'bg-green-50 text-green-700' : 'bg-blue-50 text-blue-700'}`}>{c.enabled ? tx('included') : tx('notInYourPlan')}</span>
              <span className="text-ink">{LABELS[c.key] ?? c.key}
                {!c.enabled && <span className="text-xs text-ink-muted"> {c.lowest_tier ? `- available from ${c.lowest_tier}` : '- not offered on any plan'}</span>}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/settings/billing/wizard" className="text-xs font-medium underline">{tx('comparePlans')}</Link>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">{tx('communication')}</h2>
        <p className="text-sm text-ink-muted">{tx('inAppNotificationsAreIncluded')}{d.consent_records} {tx('consentRecordSOnFile')}</p>
        <p className="text-sm text-ink">{tx('wallet')} {wallet ? (balanceKey ? <strong>{String(wallet[balanceKey])}</strong> : 'set up') : 'no wallet yet'}</p>
        <div className="flex flex-wrap gap-4 text-xs font-medium">
          <Link href="/settings/wallet" className="underline">{tx('walletAndTopUps')}</Link>
          <Link href="/messaging" className="underline">{tx('messaging')}</Link>
          <Link href="/announcements" className="underline">{tx('announcements')}</Link>
          <Link href="/settings/notifications" className="underline">{tx('yourNotificationPreferences')}</Link>
        </div>
        {autos.length > 0 && (
          <div className="text-sm">
            <p className="font-medium text-ink mb-1">{tx('automaticMessages')}</p>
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
