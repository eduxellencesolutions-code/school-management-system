import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { PRESETS, REPEAT_RULES, suggestedSession } from '@/lib/personal/presets'
import { chooseScaleAction, makeDefaultScaleAction, setPolicyAction, saveTermAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function StudentSetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations('myAcademicsSetup')
  const sp = await searchParams
  const { c, profile } = await requirePersonal('student')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('created_at')
  const { data: terms } = await c.from('personal_student_terms').select('id, session_name, name').order('created_at', { ascending: false })
  const scaleList = (scales ?? []) as any[]
  const termList = (terms ?? []) as any[]
  const def = scaleList.find(x => x.is_default)
  const hasScale = scaleList.length > 0
  const hasTerm = termList.length > 0
  const rule = String(profile?.attempt_rule ?? 'all_attempts')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
        <Link href="/my-academics/ai-setup" className="btn-secondary btn-sm btn w-fit">{t('setupWithAI')}</Link>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <div className="card p-5 text-sm text-ink-muted flex flex-col gap-1">
        <p className="font-semibold text-ink">{t('whatAreGpaCgpa')}</p>
        <p><strong>{t('gpaLabel')}</strong> {t('gpaHelp')}</p>
        <p><strong>{t('cgpaLabel')}</strong> {t('cgpaHelp')}</p>
      </div>

      <Section title={`1. ${t('scaleTitle')} ${hasScale ? t('doneSuffix') : ''}`} hint={t('scaleHint')}>
        {hasScale && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{t('yourDefaultScale')} <strong>{def?.name ?? 'none chosen'}</strong></span>
            {scaleList.length > 1 && (
              <form action={makeDefaultScaleAction} className="flex items-center gap-2">
                <input type="hidden" name="back" value="/my-academics/setup" />
                <select name="id" defaultValue={def?.id ?? ''} className="input input-sm">{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <button type="submit" className="btn-secondary btn-sm btn">{t('makeDefault')}</button>
              </form>
            )}
          </div>
        )}
        {(!hasScale || pickParam(sp, 'scale') === 'more') ? (
          <div className="grid gap-3 md:grid-cols-2">
            {PRESETS.map(p => (
              <div key={p.key} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div><p className="font-medium text-sm text-ink">{p.title}</p><p className="text-xs text-ink-muted">{p.lead}</p></div>
                <p className="text-[11px] text-ink-faint leading-relaxed">{p.rows.join('  |  ')}</p>
                {p.note && <p className="text-[11px] text-amber-700">{p.note}</p>}
                <form action={chooseScaleAction}><input type="hidden" name="back" value="/my-academics/setup" /><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-primary btn-sm btn">{t('useThisScale')}</button></form>
              </div>
            ))}
            <div className="border border-dashed border-surface-300 rounded p-3 flex flex-col gap-2">
              <p className="font-medium text-sm text-ink">{t('mineIsDifferent')}</p>
              <p className="text-xs text-ink-muted">{t('buildOwnNote')}</p>
              <Link href="/my-academics/grading" className="btn-secondary btn-sm btn w-fit">{t('buildOwnScale')}</Link>
            </div>
          </div>
        ) : <Link href="/my-academics/setup?scale=more" className="text-xs text-brand-600 hover:underline">{t('addOrSwitchScale')}</Link>}
        <p className="text-[11px] text-ink-faint">{t('scaleChangeNote')}</p>
      </Section>

      <Section title={t('repeatTitle')} hint={t('repeatHint')}>
        <form action={setPolicyAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value="/my-academics/setup" />
          {REPEAT_RULES.map(r => (
            <label key={r.value} className="flex items-start gap-2 text-sm"><input type="radio" name="rule" value={r.value} defaultChecked={rule === r.value} className="mt-1" /><span><strong>{r.title}.</strong> <span className="text-ink-muted">{r.text}</span></span></label>
          ))}
          <div><button type="submit" className="btn-secondary btn-sm btn">{t('saveRule')}</button></div>
        </form>
      </Section>

      <Section title={`3. ${t('semestersTitle')} ${hasTerm ? t('doneSuffix') : ''}`} hint={t('semestersHint')}>
        {hasTerm && <p className="text-sm text-ink-muted">{t('have')} {termList.slice(0, 3).map(tm => `${tm.session_name} ${tm.name}`).join(', ')}{t('manageThemUnder')} <Link href="/my-academics/semesters" className="text-brand-600 hover:underline">{t('semesters')}</Link>.</p>}
        {hasScale ? (
          <form action={saveTermAction} className="grid gap-2 md:grid-cols-4 items-end">
            <input type="hidden" name="back" value="/my-academics/setup" /><input type="hidden" name="go" value="semester" />
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('session')}</label><input name="session" required defaultValue={suggestedSession()} className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('semester')}</label><input name="name" required defaultValue="First semester" className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('semesterNumber')}</label><select name="semester_no" defaultValue="1" className="input input-sm"><option value="">{t('notApplicable')}</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('level')}</label><input name="level" placeholder={t('levelPh')} className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('startDate')}</label><input name="start_date" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('endDate')}</label><input name="end_date" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">{t('addAndOpen')}</button>
          </form>
        ) : <p className="text-xs text-ink-faint">{t('chooseScaleFirst')}</p>}
      </Section>

      <Section title={t('coursesTitle')} hint={t('coursesHint')}>
        <ul className="text-sm text-ink-muted list-disc list-inside flex flex-col gap-1">
          <li>{t('ifYouKnowYour')} <strong>{t('score')}</strong>{t('scoreAfter')}</li>
          <li>{t('ifYouOnlyKnow')} <strong>{t('letterGrade')}</strong>{t('letterGradeAfter')}</li>
          <li>{t('specialNote')}</li>
          <li>{t('autosaveNote')}</li>
        </ul>
        {hasTerm ? <Link href={`/my-academics/semesters/${termList[0].id}`} className="btn-primary btn-sm btn w-fit">{t('openSemester', { name: `${termList[0].session_name} ${termList[0].name}` })}</Link> : <p className="text-xs text-ink-faint">{t('addSemesterFirst')}</p>}
        {hasTerm && <Pill tone="green">{t('almostDone')}</Pill>}
      </Section>
    </div>
  )
}