import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { chooseScaleAction, makeDefaultScaleAction, setupTermAction, setupCourseAction } from '../setup-actions'
import { importStudentsAction } from '../actions'
import TemplateLink from '@/components/personal/TemplateLink'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const buildPRESETS = (tx: (key: any) => string): { key: string; title: string; lead: string; rows: string[]; note?: string }[] => ([
  { key: 'five_point', title: '5-point scale', lead: 'An A is worth 5 points. Used by most Nigerian universities.', rows: ['A 70-100 = 5', 'B 60-69 = 4', 'C 50-59 = 3', 'D 45-49 = 2', 'E 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'four_point', title: '4-point scale', lead: 'An A is worth 4 points. Common in polytechnics and colleges.', rows: ['A 70-100 = 4', 'AB 65-69 = 3.5', 'B 60-64 = 3', 'BC 55-59 = 2.5', 'C 50-54 = 2', 'CD 45-49 = 1.5', 'D 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'seven_point_8', title: '7-point scale (eight grades)', lead: 'An A is worth 7 points, with plus and minus grades.', rows: ['A 70-100 = 7', 'A- 65-69 = 6', 'B+ 60-64 = 5', 'B 55-59 = 4', 'C+ 50-54 = 3', 'C 45-49 = 2', 'D 40-44 = 1', 'F 0-39 = 0'], note: tx('lettersBelowBAreExamples') },
  { key: 'seven_point_6', title: '7-point scale (six grades)', lead: 'An A is worth 7 points, with plain letters A to F.', rows: ['A 70-100 = 7', 'B 60-69 = 6', 'C 50-59 = 5', 'D 45-49 = 4', 'E 40-44 = 3', 'F 0-39 = 0'] },
])

function suggestedSession(): string {
  const now = new Date()
  const y = now.getFullYear()
  return now.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerSetupPage')
  const PRESETS = buildPRESETS(tx)
  const t = await getTranslations('soloLecturerSetup')
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('created_at')
  const { data: terms } = await c.from('personal_terms').select('id, name, session_id').order('created_at', { ascending: false })
  const { data: sessions } = await c.from('personal_sessions').select('id, name')
  const { data: courses } = await c.from('personal_courses').select('id, code, title').order('created_at', { ascending: false })
  const scaleList = (scales ?? []) as any[]
  const termList = (terms ?? []) as any[]
  const courseList = (courses ?? []) as any[]
  const sessionName = new Map(((sessions ?? []) as any[]).map(x => [x.id, x.name]))
  const def = scaleList.find(x => x.is_default)
  const hasScale = scaleList.length > 0
  const hasTerm = termList.length > 0
  const hasCourse = courseList.length > 0
  const current = !hasScale ? 1 : !hasTerm ? 2 : !hasCourse ? 3 : 4

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
        <Link href="/solo-lecturer/ai-setup" className="btn-secondary btn-sm btn w-fit">{t('setupWithAI')}</Link>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title={`1. ${t('scaleTitle')} ${hasScale ? t('doneSuffix') : ''}`} hint={t('scaleHint')}>
        {hasScale && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{t('yourDefault')} <strong>{def?.name ?? 'none chosen'}</strong></span>
            {scaleList.length > 1 && (
              <form action={makeDefaultScaleAction} className="flex items-center gap-2">
                <select name="id" defaultValue={def?.id ?? ''} className="input input-sm">{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <button type="submit" className="btn-secondary btn-sm btn">{t('makeDefault')}</button>
              </form>
            )}
          </div>
        )}
        {(current === 1 || sp.scale === 'more') ? (
          <div className="grid gap-3 md:grid-cols-2">
            {PRESETS.map(p => (
              <div key={p.key} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div><p className="font-medium text-sm text-ink">{p.title}</p><p className="text-xs text-ink-muted">{p.lead}</p></div>
                <p className="text-[11px] text-ink-faint leading-relaxed">{p.rows.join('  |  ')}</p>
                {p.note && <p className="text-[11px] text-amber-700">{p.note}</p>}
                <form action={chooseScaleAction}><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-primary btn-sm btn">{t('useThisScale')}</button></form>
              </div>
            ))}
            <div className="border border-dashed border-surface-300 rounded p-3 flex flex-col gap-2">
              <p className="font-medium text-sm text-ink">{t('mineIsDifferent')}</p>
              <p className="text-xs text-ink-muted">{t('buildOwnNote')}</p>
              <Link href="/solo-lecturer/grading" className="btn-secondary btn-sm btn w-fit">{t('buildOwnScale')}</Link>
            </div>
          </div>
        ) : (
          <Link href="/solo-lecturer/setup?scale=more" className="text-xs text-brand-600 hover:underline">{t('addOrSwitchScale')}</Link>
        )}
        <p className="text-[11px] text-ink-faint">{t('examplesNote')}</p>
      </Section>

      <Section title={`2. ${t('sessionTitle')} ${hasTerm ? t('doneSuffix') : ''}`} hint={t('sessionHint')}>
        {hasTerm && <p className="text-sm text-ink-muted">{t('have')} {termList.slice(0, 3).map(tm => `${sessionName.get(tm.session_id) ?? ''} ${tm.name}`).join(', ')}{t('manageThemUnder')} <Link href="/solo-lecturer/sessions" className="text-brand-600 hover:underline">{t('sessions')}</Link>.</p>}
        {hasScale && (current === 2 || !hasTerm) && (
          <form action={setupTermAction} className="grid gap-2 md:grid-cols-3 items-end">
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('academicSession')}</label><input name="session_name" required defaultValue={suggestedSession()} className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('semestersInOneSession')}</label><select name="expected" required defaultValue="" className="input input-sm"><option value="" disabled>{t('choose')}</option>{[1, 2, 3, 4, 5, 6].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('termOrSemester')}</label><input name="term_name" required defaultValue="First semester" className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('semesterNumber')}</label><select name="semester_no" defaultValue="1" className="input input-sm"><option value="">{t('notApplicable')}</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('startDate')}</label><input name="term_start" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('endDate')}</label><input name="term_end" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">{t('create')}</button>
          </form>
        )}
        {!hasScale && <p className="text-xs text-ink-faint">{t('pickScaleFirst')}</p>}
      </Section>

      <Section title={`3. ${t('courseTitle')} ${hasCourse ? t('doneSuffix') : ''}`} hint={t('courseHint')}>
        {hasCourse && <p className="text-sm text-ink-muted">{t('latestCourse')} {courseList[0].code} {courseList[0].title}. <Link href={`/solo-lecturer/courses/${courseList[0].id}`} className="text-brand-600 hover:underline">{t('openIt')}</Link></p>}
        {hasTerm && (current === 3 || !hasCourse) && (
          <form action={setupCourseAction} className="grid gap-2 md:grid-cols-4 items-end">
            <select name="term_id" required defaultValue={termList[0]?.id ?? ''} className="input input-sm md:col-span-2">{termList.map(tm => <option key={tm.id} value={tm.id}>{sessionName.get(tm.session_id) ?? ''}: {tm.name}</option>)}</select>
            <input name="code" required placeholder={t('courseCodePh')} className="input input-sm" />
            <input name="title" required placeholder={t('courseTitlePh')} className="input input-sm md:col-span-2" />
            <input name="credit_unit" required type="number" step="0.5" min="0.5" defaultValue="3" className="input input-sm" title={t('creditUnits')} />
            <input name="level" placeholder={t('levelPh')} className="input input-sm" />
            <select name="pattern" defaultValue="30_70" className="input input-sm md:col-span-2">
              <option value="30_70">{t('ca30_70')}</option>
              <option value="40_60">{t('ca40_60')}</option>
              <option value="100">{t('ca100')}</option>
              <option value="none">{t('caNone')}</option>
            </select>
            <button type="submit" className="btn-primary btn-sm btn">{t('createCourse')}</button>
          </form>
        )}
        {!hasTerm && <p className="text-xs text-ink-faint">{t('sessionTermFirst')}</p>}
      </Section>

      <Section title={t('studentsTitle')} hint={t('studentsHint')}>
        {hasCourse ? (
          <>
            <TemplateLink fileName="students_template.csv" headers={['matric_no', 'name', 'programme', 'level', 'email']} />
          <form action={importStudentsAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value="/solo-lecturer/setup" />
              <input type="file" name="file" accept=".csv,.txt,text/csv" className="text-sm" />
              <textarea name="text" rows={3} placeholder={'matric,name\nU2026/001,Ada Okafor\nU2026/002,Bayo Adeyemi'} className="input font-mono text-xs" />
              <div><button type="submit" className="btn-secondary btn-sm btn">{t('addStudents')}</button></div>
            </form>
            <p className="text-sm text-ink-muted">{t('openCourseNote')} <Link href={`/solo-lecturer/courses/${courseList[0].id}`} className="text-brand-600 hover:underline">{t('goTo', { code: courseList[0].code })}</Link>.</p>
          </>
        ) : <p className="text-xs text-ink-faint">{t('addCourseFirst')}</p>}
      </Section>
      {current === 4 && <p className="text-xs text-green-700">{t('setupComplete')} <Pill tone="green">{t('ready')}</Pill></p>}
    </div>
  )
}