import Link from 'next/link'
import { requirePersonal } from '@/lib/personal/ctx'
import { fmtNum } from '@/components/personal/ui'
import { trustLabel } from '@/components/personal/TrustBadge'
import AttentionBanner from '@/components/personal/AttentionBanner'

export const dynamic = 'force-dynamic'

export default async function OverviewPage() {
  const { c, name } = await requirePersonal('student')
  const { data } = await c.rpc('personal_student_summary')
  const sm = (data ?? {}) as Record<string, any>
  const sems = (sm.semesters ?? []) as any[]
  const tot = sm.totals ?? {}
  const trust = (sm.trust ?? {}) as Record<string, number>
  const cars = (sm.carryovers ?? []) as any[]
  const { data: gd } = await c.rpc('personal_student_guidance')
  const guide = (((gd as any)?.alerts) ?? []) as { type: string; severity: string; message: string }[]
  const { data: pgd } = await c.rpc('personal_pg_dashboard')
  const pgAlerts = ((((pgd as any)?.alerts) ?? []) as string[])
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Welcome, {name}</h1><p className="page-subtitle">Your personal academic record. Entering grades and seeing your GPA is free. You pay only when you generate a semester report.</p></div>
      <AttentionBanner c={c} kind="student" />
      {sems.length === 0 && (
        <div className="rounded border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800 flex flex-wrap items-center justify-between gap-2">
          <span>New here? The setup guide takes about three minutes and explains GPA and CGPA in plain words.</span>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/my-academics/setup" className="btn-primary btn-sm btn">Start the setup guide</Link>
            <Link href="/my-academics/ai-setup" className="btn-secondary btn-sm btn">Set up with AI</Link>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card p-4"><p className="text-xs text-ink-faint">CGPA</p><p className="text-3xl font-semibold text-ink">{tot.cgpa != null ? fmtNum(tot.cgpa) : '-'}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Credits earned</p><p className="text-2xl font-semibold text-ink">{fmtNum(tot.credits_earned ?? 0, 1)}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Semesters</p><p className="text-2xl font-semibold text-ink">{sems.length}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Carryovers</p><p className="text-2xl font-semibold text-ink">{cars.length}</p></div>
      </div>
      {sm.mixed_scales && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Your semesters use grading scales with different maximum points, so the CGPA mixes figures from different scales. Check your grading rules.</p>}
      {(guide.length > 0 || pgAlerts.length > 0) && (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold mb-1">Needs your attention</p>
          <ul className="list-disc list-inside">{guide.slice(0, 6).map((a, i) => <li key={i}>{a.message}</li>)}{pgAlerts.map((a, i) => <li key={`pg${i}`}>{a}</li>)}</ul>
          <p className="text-xs mt-2">{guide.length > 6 ? `${guide.length - 6} more on the catalogue page. ` : ''}Guidance is based on the records you entered, not an official decision. <Link href="/my-academics/catalogue" className="underline">Open the catalogue and guidance</Link></p>
        </div>
      )}
      {sems.length > 0 && (
        <div className="card p-5">
          <h2 className="font-semibold text-sm text-ink mb-3">Semester by semester</h2>
          <ul className="text-sm flex flex-col divide-y divide-surface-100">
            {sems.map(s => (
              <li key={s.term.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <Link href={`/my-academics/semesters/${s.term.id}`} className="hover:underline">{s.term.session} {s.term.name}</Link>
                <span className="text-xs text-ink-muted">GPA {s.gpa != null ? fmtNum(s.gpa) : '-'} &middot; CGPA {s.cgpa_to_date != null ? fmtNum(s.cgpa_to_date) : '-'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {cars.length > 0 && (
        <div className="card p-5"><h2 className="font-semibold text-sm text-ink mb-2">Carryovers to clear</h2>
          <ul className="text-sm text-ink-muted">{cars.map(x => <li key={x.code}>{x.code}{x.title ? `: ${x.title}` : ''} ({x.attempts} attempt{x.attempts > 1 ? 's' : ''})</li>)}</ul>
        </div>
      )}
      <p className="text-xs text-ink-faint">Postgraduate student? <Link href="/my-academics/research" className="text-brand-600 hover:underline">Open your research journey</Link>. Want to test hypothetical grades? <Link href="/my-academics/planner" className="text-brand-600 hover:underline">Try the planner</Link>.</p>
      {Object.keys(trust).length > 0 && (
        <p className="text-xs text-ink-faint">How your results are backed: {Object.entries(trust).map(([k, v]) => `${v} ${trustLabel(k).toLowerCase()}`).join(', ')}.</p>
      )}
    </div>
  )
}
