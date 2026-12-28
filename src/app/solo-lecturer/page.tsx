import Link from 'next/link'
import { requirePersonal } from '@/lib/personal/ctx'
import { fmtNum } from '@/components/personal/ui'
import AttentionBanner from '@/components/personal/AttentionBanner'

export const dynamic = 'force-dynamic'

export default async function OverviewPage() {
  const { c, name } = await requirePersonal('solo_lecturer')
  const { data: o } = await c.rpc('personal_lecturer_overview')
  const ov = (o ?? {}) as Record<string, any>
  const steps: [string, boolean, string, string][] = [
    ['Choose or create a grading scale', Number(ov.scales) > 0, '/solo-lecturer/grading', 'Grading rules'],
    ['Create an academic session and a term', Number(ov.terms) > 0, '/solo-lecturer/sessions', 'Sessions'],
    ['Add a course', Number(ov.courses) > 0, '/solo-lecturer/courses', 'Courses'],
    ['Add your students', Number(ov.students) > 0, '/solo-lecturer/students', 'Students'],
    ['Enrol students and set up assessment components', Number(ov.enrolments) > 0, '/solo-lecturer/courses', 'Courses'],
    ['Enter scores and finalise a course', Number(ov.finalised_courses) > 0, '/solo-lecturer/courses', 'Courses'],
  ]
  const cards: [string, unknown][] = [
    ['Courses', ov.courses], ['Open courses', ov.open_courses], ['Finalised courses', ov.finalised_courses],
    ['Active students', ov.students], ['Enrolments', ov.enrolments], ['Scores still to enter', ov.pending_scores],
  ]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">Welcome, {name}</h1>
        <p className="page-subtitle">Set up, enter scores and preview grades for free. You pay only when you generate result reports.</p>
      </div>
      <AttentionBanner c={c} kind="solo_lecturer" />
      {(Number(ov.scales) === 0 || Number(ov.terms) === 0 || Number(ov.courses) === 0) && (
        <div className="rounded border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800 flex flex-wrap items-center justify-between gap-2">
          <span>New here? The setup guide takes about three minutes: pick your grading scale, create your term, add your first course.</span>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/solo-lecturer/setup" className="btn-primary btn-sm btn">Start the setup guide</Link>
            <Link href="/solo-lecturer/ai-setup" className="btn-secondary btn-sm btn">Set up with AI</Link>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {cards.map(([label, v]) => (
          <div key={label} className="card p-4"><p className="text-xs text-ink-faint">{label}</p><p className="text-2xl font-semibold text-ink">{fmtNum(v, 0)}</p></div>
        ))}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">Getting started</h2>
        <ol className="flex flex-col gap-2 text-sm">
          {steps.map(([text, done, href, label]) => (
            <li key={text} className="flex items-center justify-between gap-3">
              <span className={done ? 'text-ink-faint line-through' : 'text-ink'}>{text}</span>
              {done ? <span className="text-xs text-green-700">Done</span> : <Link href={href} className="text-xs text-brand-600 hover:underline">{label}</Link>}
            </li>
          ))}
        </ol>
      </div>
      {Array.isArray(ov.recent_events) && ov.recent_events.length > 0 && (
        <div className="card p-5">
          <h2 className="font-semibold text-sm text-ink mb-3">Recent activity</h2>
          <ul className="text-sm text-ink-muted flex flex-col gap-1">
            {ov.recent_events.map((e: any, i: number) => (
              <li key={i}>{new Date(e.at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}: {e.course} {e.event}{e.reason ? ` (${e.reason})` : ''}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
