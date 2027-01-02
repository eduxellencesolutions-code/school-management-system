import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'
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
let DATE_LOCALE = 'en-NG'
const when = (v: unknown): string => (v ? new Date(String(v)).toLocaleString(DATE_LOCALE) : '')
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

export function LecturerReportDocument({ report, labels }: { report: any; labels?: Partial<PdfLabels> }) {
  const PL = { ...PDF_EN, ...(labels ?? {}) }
  DATE_LOCALE = PL.dateLocale || 'en-NG'
  const snap = report.snapshot
  const l = snap.header?.lecturer ?? {}
  const reference = `${PL.version} ${snap.version_no} | ${PL.generated} ${when(snap.generated_at)} | ${PL.engine} ${snap.engine_version}${report.hash ? ` | ${PL.ref} ${String(report.hash).slice(0, 10)}` : ''}`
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
      <Text>{PL.lecturerDisclaimer}</Text>
    </View>
  )

  if (snap.kind === 'term_summary') {
    const o = snap.overall ?? {}
    return (
      <Document title={PL.termSummaryTitle} subject={PL.termSummarySubject}>
        <Page size="A4" style={s.page}>
          {head('TERM RESULT SUMMARY')}
          <View style={s.stats}><Stat label={PL.courses.toUpperCase()} value={o.courses} /><Stat label={PL.studentsCol.toUpperCase()} value={o.students} /><Stat label={PL.gradedResults.toUpperCase()} value={o.graded_results} /><Stat label={PL.passRate.toUpperCase()} value={o.pass_rate != null ? `${o.pass_rate}%` : null} /></View>
          <View style={{ marginTop: 8 }}>
            <View style={s.th} wrap={false}>
              <Text style={[s.thText, { width: '34%' }]}>{PL.course}</Text><Text style={[s.thText, { width: '8%' }]}>{PL.units}</Text><Text style={[s.thText, { width: '10%' }]}>{PL.studentsCol}</Text>
              <Text style={[s.thText, { width: '12%' }]}>{PL.mean}</Text><Text style={[s.thText, { width: '12%' }]}>{PL.highest}</Text><Text style={[s.thText, { width: '12%' }]}>{PL.lowest}</Text><Text style={[s.thText, { width: '12%' }]}>{PL.passRate}</Text>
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
          <Text style={[s.thText, { width: fixed.sn }]}>{PL.sn}</Text><Text style={[s.thText, { width: fixed.matric }]}>{PL.matric}</Text><Text style={[s.thText, { width: fixed.name }]}>{PL.name}</Text>
          {comps.map(c => <Text key={c.name} style={[s.thText, { width: `${compW}%` }]}>{c.name} /{num(c.max_score, 0)}</Text>)}
          <Text style={[s.thText, { width: fixed.total }]}>{PL.total}</Text><Text style={[s.thText, { width: fixed.grade }]}>{PL.grade}</Text><Text style={[s.thText, { width: fixed.pts }]}>{PL.points}</Text><Text style={[s.thText, { width: fixed.out }]}>{PL.outcome}</Text>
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
          <Stat label={PL.studentsCol.toUpperCase()} value={st.count} /><Stat label={PL.graded.toUpperCase()} value={st.graded} /><Stat label={PL.incomplete.toUpperCase()} value={st.incomplete} /><Stat label={PL.passRate.toUpperCase()} value={st.pass_rate != null ? `${st.pass_rate}%` : null} />
          <Stat label={PL.mean.toUpperCase()} value={st.mean != null ? num(st.mean) : null} /><Stat label={PL.median.toUpperCase()} value={st.median != null ? num(st.median) : null} /><Stat label={PL.highest.toUpperCase()} value={st.highest != null ? num(st.highest) : null} /><Stat label={PL.lowest.toUpperCase()} value={st.lowest != null ? num(st.lowest) : null} />
        </View>
        {dist.length > 0 && <Text style={s.note}>Grade distribution: {dist.map(([k, n]) => `${k} ${n}`).join('   ')}</Text>}
        {disclaimer}
        <Footer reference={reference} />
      </Page>
    </Document>
  )
}

export function StudentReportDocument({ report, labels }: { report: any; labels?: Partial<PdfLabels> }) {
  const PL = { ...PDF_EN, ...(labels ?? {}) }
  DATE_LOCALE = PL.dateLocale || 'en-NG'
  const snap = report.snapshot
  const stu = snap.header?.student ?? {}
  const courses = (snap.courses ?? []) as any[]
  const reference = `${PL.version} ${snap.version_no} | ${PL.generated} ${when(snap.generated_at)} | ${PL.engine} ${snap.engine_version}${report.hash ? ` | ${PL.ref} ${String(report.hash).slice(0, 10)}` : ''}`
  const w = { code: '12%', title: '28%', units: '8%', score: '9%', grade: '9%', pts: '8%', src: '26%' }
  return (
    <Document title={PL.semesterSummaryDocTitle} subject={PL.personalSummarySubject}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.inst}>{stu.institution ?? PL.personalRecord}</Text>
          <Text style={s.small}>{[stu.faculty, stu.department].filter(Boolean).join(' | ')}</Text>
          <Text style={s.small}>{stu.name}{stu.programme ? ` | ${stu.programme}` : ''}{snap.header?.level ? ` | Level ${snap.header.level}` : ''}</Text>
          <Text style={s.small}>Session {snap.header?.session} | {snap.header?.semester} | Grading: {snap.scale?.name ?? '-'}</Text>
        </View>
        <Text style={s.title}>{PL.personalSummaryTitle.toUpperCase()}</Text>
        {snap.preview ? <Text style={s.warn}>PREVIEW ONLY: showing {courses.length} of {snap.preview_total} courses. Unlock this semester to get the full report and the CSV.</Text> : null}
        <View style={s.th} fixed>
          <Text style={[s.thText, { width: w.code }]}>{PL.code}</Text><Text style={[s.thText, { width: w.title }]}>{PL.courseTitle}</Text><Text style={[s.thText, { width: w.units }]}>{PL.units}</Text>
          <Text style={[s.thText, { width: w.score }]}>{PL.score}</Text><Text style={[s.thText, { width: w.grade }]}>{PL.grade}</Text><Text style={[s.thText, { width: w.pts }]}>{PL.points}</Text><Text style={[s.thText, { width: w.src }]}>{PL.source}</Text>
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
          <Stat label={PL.semesterGpa.toUpperCase()} value={snap.semester?.gpa != null ? num(snap.semester.gpa) : null} /><Stat label={PL.creditsThisSemester.toUpperCase()} value={snap.semester?.credits != null ? num(snap.semester.credits, 1) : null} />
          <Stat label={PL.cgpaToDate.toUpperCase()} value={snap.cumulative?.cgpa != null ? num(snap.cumulative.cgpa) : null} /><Stat label={PL.creditsEarnedToDate.toUpperCase()} value={snap.cumulative?.credits_earned != null ? num(snap.cumulative.credits_earned, 1) : null} />
        </View>
        {(snap.carryovers ?? []).length > 0 && <Text style={s.warn}>Outstanding carryovers: {(snap.carryovers as any[]).map(c => c.code).join(', ')}</Text>}
        {snap.mixed_scales && <Text style={s.warn}>{PL.mixedScales}</Text>}
        <Text style={s.note}>CGPA rule: {String(snap.cumulative?.attempt_rule ?? 'all_attempts').replace(/_/g, ' ')}. Entries marked self-recorded have not been verified.</Text>
        <View style={s.disclaimer} wrap={false}>
          <Text>{PL.studentDisclaimer}</Text>
        </View>
        <Footer reference={reference} />
      </Page>
    </Document>
  )
}