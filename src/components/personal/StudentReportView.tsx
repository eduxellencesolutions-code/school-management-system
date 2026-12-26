import { fmtNum } from '@/components/personal/ui'
import TrustBadge from '@/components/personal/TrustBadge'

function Stat({ label, value }: { label: string; value: unknown }) {
  return <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{label}</p><p className="text-sm font-semibold text-ink">{value == null || value === '' ? '-' : String(value)}</p></div>
}

export default function StudentReportView({ report }: { report: any }) {
  const snap = report.snapshot
  const stu = snap.header?.student ?? {}
  const courses = (snap.courses ?? []) as any[]
  return (
    <div className="bg-white p-6 rounded border border-surface-200 print:border-0 print:p-0">
      <div className="border-b border-surface-200 pb-3 mb-4">
        <p className="text-xs text-ink-faint">{[stu.institution, stu.faculty, stu.department].filter(Boolean).join(' \u00b7 ')}</p>
        <h1 className="text-xl font-semibold text-ink">Semester academic summary</h1>
        <p className="text-sm text-ink-muted">{stu.name}{stu.programme ? ` \u00b7 ${stu.programme}` : ''}{snap.header?.level ? ` \u00b7 Level ${snap.header.level}` : ''}</p>
        <p className="text-sm text-ink-muted">Session {snap.header?.session} &middot; {snap.header?.semester} &middot; Grading: {snap.scale?.name ?? '-'}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200">
            <th className="py-1.5 pr-3">Code</th><th className="pr-3">Title</th><th className="pr-3">Units</th><th className="pr-3">Score</th><th className="pr-3">Grade</th><th className="pr-3">Points</th><th>Source</th>
          </tr></thead>
          <tbody>
            {courses.map((c, i) => (
              <tr key={i} className="border-b border-surface-100">
                <td className="py-1.5 pr-3">{c.code}{c.attempt_no > 1 ? <span className="text-[10px] text-amber-700"> (attempt {c.attempt_no})</span> : null}</td>
                <td className="pr-3">{c.title ?? ''}</td><td className="pr-3">{fmtNum(c.credit_unit)}</td><td className="pr-3">{c.score != null ? fmtNum(c.score) : '-'}</td>
                <td className="pr-3 font-medium">{c.grade_letter ?? (c.outcome ?? '-')}</td><td className="pr-3">{c.grade_points != null ? fmtNum(c.grade_points) : '-'}</td>
                <td><TrustBadge source={c.source} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
        <Stat label="Semester GPA" value={snap.semester?.gpa != null ? fmtNum(snap.semester.gpa) : null} />
        <Stat label="Credits this semester" value={snap.semester?.credits != null ? fmtNum(snap.semester.credits) : null} />
        <Stat label="CGPA to date" value={snap.cumulative?.cgpa != null ? fmtNum(snap.cumulative.cgpa) : null} />
        <Stat label="Credits earned to date" value={snap.cumulative?.credits_earned != null ? fmtNum(snap.cumulative.credits_earned) : null} />
      </div>
      {(snap.carryovers ?? []).length > 0 && (
        <p className="mt-3 text-sm text-amber-800">Outstanding carryovers: {(snap.carryovers as any[]).map(c => c.code).join(', ')}</p>
      )}
      {snap.mixed_scales && <p className="mt-2 text-xs text-amber-800">Your semesters use grading scales with different maximum points, so the CGPA combines figures from different scales. Read it with care.</p>}
      <div className="mt-6 border-t border-surface-200 pt-3 text-[11px] text-ink-faint flex flex-col gap-1">
        <p>This is a personal academic summary prepared by the student using Eduxellence Results. Entries marked self-recorded are not verified, and this is not an official transcript or an institutional result.</p>
        <p>CGPA rule: {String(snap.cumulative?.attempt_rule ?? 'all_attempts').replace(/_/g, ' ')}. Version {snap.version_no}, generated {snap.generated_at ? new Date(snap.generated_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : ''}. Calculation engine {snap.engine_version}. Reference {String(report.hash ?? '').slice(0, 10)}.</p>
      </div>
    </div>
  )
}