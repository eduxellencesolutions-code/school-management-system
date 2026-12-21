import { fmtNum } from '@/components/personal/ui'

function Stat({ label, value }: { label: string; value: unknown }) {
  return <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{label}</p><p className="text-sm font-semibold text-ink">{value == null || value === '' ? '-' : String(value)}</p></div>
}

function Header({ snap, title }: { snap: any; title: string }) {
  const l = snap.header?.lecturer ?? {}
  return (
    <div className="border-b border-surface-200 pb-3 mb-4">
      <p className="text-xs text-ink-faint">{[l.institution, l.faculty, l.department].filter(Boolean).join(' \u00b7 ')}</p>
      <h1 className="text-xl font-semibold text-ink">{title}</h1>
      <p className="text-sm text-ink-muted">Session {snap.header?.session} &middot; {snap.header?.term}</p>
      <p className="text-sm text-ink-muted">Lecturer: {[l.title, l.name].filter(Boolean).join(' ')}{l.designation ? `, ${l.designation}` : ''}</p>
    </div>
  )
}

function Footer({ snap, hash }: { snap: any; hash?: string }) {
  return (
    <div className="mt-6 border-t border-surface-200 pt-3 text-[11px] text-ink-faint flex flex-col gap-1">
      <p>Prepared by the lecturer using Eduxellence Results. This is an independent lecturer workspace; it is not an officially authorised institutional result-processing account, and results are not official until approved through your institution.</p>
      <p>Version {snap.version_no}, generated {snap.generated_at ? new Date(snap.generated_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : ''}. Calculation engine {snap.engine_version}.{hash ? ` Reference ${hash.slice(0, 10)}.` : ''}</p>
    </div>
  )
}

export default function ReportView({ report }: { report: any }) {
  const snap = report.snapshot
  if (snap.kind === 'term_summary') {
    const o = snap.overall ?? {}
    return (
      <div className="bg-white p-6 rounded border border-surface-200 print:border-0 print:p-0">
        <Header snap={snap} title="Term result summary" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
          <Stat label="Courses" value={o.courses} /><Stat label="Students" value={o.students} /><Stat label="Graded results" value={o.graded_results} /><Stat label="Pass rate" value={o.pass_rate != null ? `${o.pass_rate}%` : null} />
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="py-1.5 pr-3">Course</th><th className="pr-3">Units</th><th className="pr-3">Students</th><th className="pr-3">Mean</th><th className="pr-3">Highest</th><th className="pr-3">Lowest</th><th>Pass rate</th></tr></thead>
          <tbody>
            {(snap.courses as any[]).map((c, i) => (
              <tr key={i} className="border-b border-surface-100">
                <td className="py-1.5 pr-3">{c.code}: {c.title}</td><td className="pr-3">{fmtNum(c.credit_unit)}</td><td className="pr-3">{c.stats?.count}</td>
                <td className="pr-3">{fmtNum(c.stats?.mean)}</td><td className="pr-3">{fmtNum(c.stats?.highest)}</td><td className="pr-3">{fmtNum(c.stats?.lowest)}</td><td>{c.stats?.pass_rate != null ? `${c.stats.pass_rate}%` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Footer snap={snap} hash={report.hash} />
      </div>
    )
  }
  const course = snap.course ?? {}
  const comps = (snap.components ?? []) as any[]
  const st = snap.stats ?? {}
  const dist = Object.entries((st.distribution ?? {}) as Record<string, number>)
  const maxN = Math.max(1, ...dist.map(([, n]) => Number(n)))
  return (
    <div className="bg-white p-6 rounded border border-surface-200 print:border-0 print:p-0">
      <Header snap={snap} title="Course result sheet" />
      <p className="text-sm text-ink mb-3"><strong>{course.code}: {course.title}</strong> &middot; {fmtNum(course.credit_unit)} credit unit(s){course.level ? ` \u00b7 Level ${course.level}` : ''}{course.programme ? ` \u00b7 ${course.programme}` : ''} &middot; Grading: {snap.scale?.name}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200">
            <th className="py-1.5 pr-2">S/N</th><th className="pr-3">Matric</th><th className="pr-3">Name</th>
            {comps.map(c => <th key={c.name} className="pr-3">{c.name}<span className="block text-[10px] font-normal text-ink-faint">/{fmtNum(c.max_score)}</span></th>)}
            <th className="pr-3">Total</th><th className="pr-3">Grade</th><th className="pr-3">Points</th><th>Outcome</th>
          </tr></thead>
          <tbody>
            {(snap.rows as any[]).map((r, i) => (
              <tr key={i} className="border-b border-surface-100">
                <td className="py-1.5 pr-2">{i + 1}</td><td className="pr-3 whitespace-nowrap">{r.matric}</td><td className="pr-3 whitespace-nowrap">{r.name}</td>
                {comps.map(c => <td key={c.name} className="pr-3">{r.scores?.[c.name] ?? '-'}</td>)}
                <td className="pr-3">{r.total != null ? fmtNum(r.total) : '-'}</td><td className="pr-3 font-medium">{r.letter ?? '-'}</td><td className="pr-3">{r.points != null ? fmtNum(r.points) : '-'}</td><td className="capitalize">{r.outcome ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
        <Stat label="Students" value={st.count} /><Stat label="Graded" value={st.graded} /><Stat label="Incomplete" value={st.incomplete} /><Stat label="Pass rate" value={st.pass_rate != null ? `${st.pass_rate}%` : null} />
        <Stat label="Mean" value={st.mean != null ? fmtNum(st.mean) : null} /><Stat label="Median" value={st.median != null ? fmtNum(st.median) : null} /><Stat label="Highest" value={st.highest != null ? fmtNum(st.highest) : null} /><Stat label="Lowest" value={st.lowest != null ? fmtNum(st.lowest) : null} />
      </div>
      {dist.length > 0 && (
        <div className="mt-4">
          <p className="text-xs text-ink-faint mb-1">Grade distribution</p>
          <ul className="flex flex-col gap-1 text-xs">
            {dist.map(([letter, n]) => (
              <li key={letter} className="flex items-center gap-2"><span className="w-8 font-medium">{letter}</span><span className="h-3 bg-brand-500 rounded" style={{ width: `${(Number(n) / maxN) * 60}%`, minWidth: '4px' }} /><span>{n}</span></li>
            ))}
          </ul>
        </div>
      )}
      <Footer snap={snap} hash={report.hash} />
    </div>
  )
}