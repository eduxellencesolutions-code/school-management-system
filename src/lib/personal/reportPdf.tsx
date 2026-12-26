import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer'

const blue = '#1C6EF2'
const ink = '#0D1117'
const muted = '#5A6472'
const line = '#D8D4CC'
const soft = '#F3F5FA'

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 54, paddingHorizontal: 32, fontFamily: 'Helvetica', fontSize: 9, color: ink },
  header: { borderBottomWidth: 2, borderBottomColor: blue, paddingBottom: 6, marginBottom: 8 },
  inst: { fontSize: 13, fontFamily: 'Helvetica-Bold' },
  small: { fontSize: 8, color: muted, marginTop: 2 },
  title: { fontSize: 11, fontFamily: 'Helvetica-Bold', backgroundColor: soft, paddingVertical: 4, paddingHorizontal: 6, marginBottom: 8 },
  lead: { fontSize: 9, marginBottom: 6 },
  th: { flexDirection: 'row', backgroundColor: blue, paddingVertical: 3, paddingHorizontal: 3 },
  thText: { color: '#FFFFFF', fontSize: 7.5, fontFamily: 'Helvetica-Bold' },
  tr: { flexDirection: 'row', paddingVertical: 2.5, paddingHorizontal: 3, borderBottomWidth: 0.5, borderBottomColor: line },
  cell: { fontSize: 8.5 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  stat: { width: '25%', borderWidth: 1, borderColor: line, padding: 4 },
  statLabel: { fontSize: 6.5, color: muted, fontFamily: 'Helvetica-Bold' },
  statValue: { fontSize: 10, fontFamily: 'Helvetica-Bold' },
  note: { fontSize: 7.5, color: muted, marginTop: 4 },
  warn: { fontSize: 8, color: '#92400E', marginTop: 4 },
  disclaimer: { fontSize: 7.5, marginTop: 8, padding: 5, borderWidth: 1, borderColor: line },
  footer: { position: 'absolute', bottom: 20, left: 32, right: 32, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: muted },
})

const num = (n: unknown, d = 2): string => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '-' : Number(n).toFixed(d))
const when = (v: unknown): string => (v ? new Date(String(v)).toLocaleString('en-NG') : '')
const TRUST: Record<string, string> = { self_recorded: 'Self-recorded', evidence_attached: 'Evidence attached', lecturer_released: 'Lecturer-released', institution_verified: 'Institution-verified' }

function Stat({ label, value }: { label: string; value: unknown }) {
  return <View style={s.stat}><Text style={s.statLabel}>{label}</Text><Text style={s.statValue}>{value === null || value === undefined || value === '' ? '-' : String(value)}</Text></View>
}

function Footer({ reference }: { reference: string }) {
  return (
    <View fixed style={s.footer}>
      <Text>{reference}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
}

export function LecturerReportDocument({ report }: { report: any }) {
  const snap = report.snapshot
  const l = snap.header?.lecturer ?? {}
  const reference = `Version ${snap.version_no} | Generated ${when(snap.generated_at)} | Engine ${snap.engine_version}${report.hash ? ` | Ref ${String(report.hash).slice(0, 10)}` : ''}`
  const head = (title: string) => (
    <>
      <View style={s.header}>
        <Text style={s.inst}>{l.institution ?? 'Independent lecturer report'}</Text>
        <Text style={s.small}>{[l.faculty, l.department].filter(Boolean).join(' | ')}</Text>
        <Text style={s.small}>Session {snap.header?.session} | {snap.header?.term} | Lecturer: {[l.title, l.name].filter(Boolean).join(' ')}{l.designation ? `, ${l.designation}` : ''}</Text>
      </View>
      <Text style={s.title}>{title} - LECTURER-PREPARED</Text>
    </>
  )
  const disclaimer = (
    <View style={s.disclaimer} wrap={false}>
      <Text>Prepared by the lecturer using Eduxellence Results. This is an independent lecturer workspace and not an officially authorised institutional result-processing account. Results are not official until approved through the institution.</Text>
    </View>
  )

  if (snap.kind === 'term_summary') {
    const o = snap.overall ?? {}
    return (
      <Document title="Term result summary" subject="Lecturer-prepared term summary">
        <Page size="A4" style={s.page}>
          {head('TERM RESULT SUMMARY')}
          <View style={s.stats}><Stat label="COURSES" value={o.courses} /><Stat label="STUDENTS" value={o.students} /><Stat label="GRADED RESULTS" value={o.graded_results} /><Stat label="PASS RATE" value={o.pass_rate != null ? `${o.pass_rate}%` : null} /></View>
          <View style={{ marginTop: 8 }}>
            <View style={s.th} wrap={false}>
              <Text style={[s.thText, { width: '34%' }]}>Course</Text><Text style={[s.thText, { width: '8%' }]}>Units</Text><Text style={[s.thText, { width: '10%' }]}>Students</Text>
              <Text style={[s.thText, { width: '12%' }]}>Mean</Text><Text style={[s.thText, { width: '12%' }]}>Highest</Text><Text style={[s.thText, { width: '12%' }]}>Lowest</Text><Text style={[s.thText, { width: '12%' }]}>Pass rate</Text>
            </View>
            {(snap.courses as any[]).map((c, i) => (
              <View key={i} style={s.tr} wrap={false}>
                <Text style={[s.cell, { width: '34%' }]}>{c.code}: {c.title}</Text><Text style={[s.cell, { width: '8%' }]}>{num(c.credit_unit, 0)}</Text><Text style={[s.cell, { width: '10%' }]}>{c.stats?.count ?? '-'}</Text>
                <Text style={[s.cell, { width: '12%' }]}>{num(c.stats?.mean)}</Text><Text style={[s.cell, { width: '12%' }]}>{num(c.stats?.highest)}</Text><Text style={[s.cell, { width: '12%' }]}>{num(c.stats?.lowest)}</Text>
                <Text style={[s.cell, { width: '12%' }]}>{c.stats?.pass_rate != null ? `${c.stats.pass_rate}%` : '-'}</Text>
              </View>
            ))}
          </View>
          {disclaimer}
          <Footer reference={reference} />
        </Page>
      </Document>
    )
  }

  const course = snap.course ?? {}
  const comps = (snap.components ?? []) as any[]
  const st = snap.stats ?? {}
  const compW = comps.length > 0 ? Math.max(4, Math.floor(40 / comps.length)) : 0
  const fixed = { sn: '4%', matric: '12%', name: '22%', total: '7%', grade: '6%', pts: '6%', out: '8%' }
  const dist = Object.entries((st.distribution ?? {}) as Record<string, number>)
  return (
    <Document title={`${course.code ?? 'Course'} result sheet`} subject="Lecturer-prepared course result sheet">
      <Page size="A4" orientation="landscape" style={s.page}>
        {head('COURSE RESULT SHEET')}
        <Text style={s.lead}>{course.code}: {course.title} | {num(course.credit_unit, 0)} credit unit(s){course.level ? ` | Level ${course.level}` : ''}{course.programme ? ` | ${course.programme}` : ''} | Grading: {snap.scale?.name ?? '-'}</Text>
        <View style={s.th} fixed>
          <Text style={[s.thText, { width: fixed.sn }]}>S/N</Text><Text style={[s.thText, { width: fixed.matric }]}>Matric</Text><Text style={[s.thText, { width: fixed.name }]}>Name</Text>
          {comps.map(c => <Text key={c.name} style={[s.thText, { width: `${compW}%` }]}>{c.name} /{num(c.max_score, 0)}</Text>)}
          <Text style={[s.thText, { width: fixed.total }]}>Total</Text><Text style={[s.thText, { width: fixed.grade }]}>Grade</Text><Text style={[s.thText, { width: fixed.pts }]}>Points</Text><Text style={[s.thText, { width: fixed.out }]}>Outcome</Text>
        </View>
        {(snap.rows as any[]).map((r, i) => (
          <View key={i} style={s.tr} wrap={false}>
            <Text style={[s.cell, { width: fixed.sn }]}>{i + 1}</Text><Text style={[s.cell, { width: fixed.matric }]}>{r.matric}</Text><Text style={[s.cell, { width: fixed.name }]}>{r.name}</Text>
            {comps.map(c => <Text key={c.name} style={[s.cell, { width: `${compW}%` }]}>{r.scores?.[c.name] ?? '-'}</Text>)}
            <Text style={[s.cell, { width: fixed.total }]}>{r.total != null ? num(r.total) : '-'}</Text><Text style={[s.cell, { width: fixed.grade }]}>{r.letter ?? '-'}</Text>
            <Text style={[s.cell, { width: fixed.pts }]}>{r.points != null ? num(r.points, 1) : '-'}</Text><Text style={[s.cell, { width: fixed.out }]}>{r.outcome ?? '-'}</Text>
          </View>
        ))}
        <View style={s.stats} wrap={false}>
          <Stat label="STUDENTS" value={st.count} /><Stat label="GRADED" value={st.graded} /><Stat label="INCOMPLETE" value={st.incomplete} /><Stat label="PASS RATE" value={st.pass_rate != null ? `${st.pass_rate}%` : null} />
          <Stat label="MEAN" value={st.mean != null ? num(st.mean) : null} /><Stat label="MEDIAN" value={st.median != null ? num(st.median) : null} /><Stat label="HIGHEST" value={st.highest != null ? num(st.highest) : null} /><Stat label="LOWEST" value={st.lowest != null ? num(st.lowest) : null} />
        </View>
        {dist.length > 0 && <Text style={s.note}>Grade distribution: {dist.map(([k, n]) => `${k} ${n}`).join('   ')}</Text>}
        {disclaimer}
        <Footer reference={reference} />
      </Page>
    </Document>
  )
}

export function StudentReportDocument({ report }: { report: any }) {
  const snap = report.snapshot
  const stu = snap.header?.student ?? {}
  const courses = (snap.courses ?? []) as any[]
  const reference = `Version ${snap.version_no} | Generated ${when(snap.generated_at)} | Engine ${snap.engine_version}${report.hash ? ` | Ref ${String(report.hash).slice(0, 10)}` : ''}`
  const w = { code: '12%', title: '28%', units: '8%', score: '9%', grade: '9%', pts: '8%', src: '26%' }
  return (
    <Document title="Semester academic summary" subject="Personal academic summary, not an official transcript">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.inst}>{stu.institution ?? 'Personal academic record'}</Text>
          <Text style={s.small}>{[stu.faculty, stu.department].filter(Boolean).join(' | ')}</Text>
          <Text style={s.small}>{stu.name}{stu.programme ? ` | ${stu.programme}` : ''}{snap.header?.level ? ` | Level ${snap.header.level}` : ''}</Text>
          <Text style={s.small}>Session {snap.header?.session} | {snap.header?.semester} | Grading: {snap.scale?.name ?? '-'}</Text>
        </View>
        <Text style={s.title}>SEMESTER ACADEMIC SUMMARY - PERSONAL RECORD, NOT AN OFFICIAL TRANSCRIPT</Text>
        {snap.preview ? <Text style={s.warn}>PREVIEW ONLY: showing {courses.length} of {snap.preview_total} courses. Unlock this semester to get the full report and the CSV.</Text> : null}
        <View style={s.th} fixed>
          <Text style={[s.thText, { width: w.code }]}>Code</Text><Text style={[s.thText, { width: w.title }]}>Course title</Text><Text style={[s.thText, { width: w.units }]}>Units</Text>
          <Text style={[s.thText, { width: w.score }]}>Score</Text><Text style={[s.thText, { width: w.grade }]}>Grade</Text><Text style={[s.thText, { width: w.pts }]}>Points</Text><Text style={[s.thText, { width: w.src }]}>Source</Text>
        </View>
        {courses.map((c, i) => (
          <View key={i} style={s.tr} wrap={false}>
            <Text style={[s.cell, { width: w.code }]}>{c.code}{c.attempt_no > 1 ? ` (${c.attempt_no})` : ''}</Text><Text style={[s.cell, { width: w.title }]}>{c.title ?? ''}</Text>
            <Text style={[s.cell, { width: w.units }]}>{num(c.credit_unit, 0)}</Text><Text style={[s.cell, { width: w.score }]}>{c.score != null ? num(c.score, 1) : '-'}</Text>
            <Text style={[s.cell, { width: w.grade }]}>{c.grade_letter ?? c.outcome ?? '-'}</Text><Text style={[s.cell, { width: w.pts }]}>{c.grade_points != null ? num(c.grade_points, 1) : '-'}</Text>
            <Text style={[s.cell, { width: w.src }]}>{TRUST[c.source] ?? c.source}</Text>
          </View>
        ))}
        <View style={s.stats} wrap={false}>
          <Stat label="SEMESTER GPA" value={snap.semester?.gpa != null ? num(snap.semester.gpa) : null} /><Stat label="CREDITS THIS SEMESTER" value={snap.semester?.credits != null ? num(snap.semester.credits, 1) : null} />
          <Stat label="CGPA TO DATE" value={snap.cumulative?.cgpa != null ? num(snap.cumulative.cgpa) : null} /><Stat label="CREDITS EARNED TO DATE" value={snap.cumulative?.credits_earned != null ? num(snap.cumulative.credits_earned, 1) : null} />
        </View>
        {(snap.carryovers ?? []).length > 0 && <Text style={s.warn}>Outstanding carryovers: {(snap.carryovers as any[]).map(c => c.code).join(', ')}</Text>}
        {snap.mixed_scales && <Text style={s.warn}>The student's semesters use grading scales with different maximum points, so the CGPA combines figures from different scales.</Text>}
        <Text style={s.note}>CGPA rule: {String(snap.cumulative?.attempt_rule ?? 'all_attempts').replace(/_/g, ' ')}. Entries marked self-recorded have not been verified.</Text>
        <View style={s.disclaimer} wrap={false}>
          <Text>This is a personal academic summary prepared by the student using Eduxellence Results. It is not an official transcript, carries no signature or seal, and must not be treated as proof of results for admission, employment or verification.</Text>
        </View>
        <Footer reference={reference} />
      </Page>
    </Document>
  )
}