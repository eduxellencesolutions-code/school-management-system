import { getTranslations as getSeoTx } from 'next-intl/server'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadTeam } from '@/lib/site/team'
import { Avatar, ContactActions, TeamHeader } from '@/components/site/TeamCards'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
type P = Promise<{ id: string }>

export async function generateMetadata(): Promise<Metadata> {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('schoolTeamTitle'), robots: { index: false, follow: false } }
}

export default async function ProfilePage({ params }: { params: P }) {
  const tx = await getTx('auto.schoolTeamIdPage')
  const { id } = await params
  const supabase = await createClient()
  const { data: org } = await (supabase as any).rpc('school_staff_my_school')
  if (!org) redirect('/login')
  const t = await loadTeam({ profile: id, orgId: String(org) })
  if (t.state !== 'ok' || t.profiles.length === 0) notFound()
  const p = t.profiles[0]
  const b = t.branding
  return (
    <div className="min-h-screen bg-slate-50">
      <TeamHeader b={b} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Link href="/school-team" className="text-sm font-medium" style={{ color: b.primary }}>{tx('backToTheTeam')}</Link>
        <div className="mt-4 flex flex-col items-center gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-start">
          <Avatar c={p} size={160} color={b.primary} />
          <div className="flex flex-1 flex-col gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{p.name}</h1>
              <p className="font-medium" style={{ color: b.primary }}>{p.designation}</p>
              {(p.category || p.unit) && <p className="text-sm text-slate-500">{[p.category, p.unit].filter(Boolean).join(' | ')}</p>}
            </div>
            {p.summary && <p className="text-slate-700">{p.summary}</p>}
            {p.also && p.also.length > 0 && <p className="text-sm text-slate-600">{tx('also')} {p.also.join('; ')}</p>}
            {(p.qualifications || p.years_experience != null) && (
              <p className="text-sm text-slate-600">{p.qualifications}{p.qualifications && p.years_experience != null ? ' | ' : ''}{p.years_experience != null ? `${p.years_experience} years of experience` : ''}</p>
            )}
            {p.biography && <p className="whitespace-pre-line text-slate-700">{p.biography}</p>}
            {(p.location || p.office_hours) && <p className="text-sm text-slate-600">{[p.location, p.office_hours].filter(Boolean).join(' | ')}</p>}
            <ContactActions c={p} b={b} />
          </div>
        </div>
      </main>
    </div>
  )
}