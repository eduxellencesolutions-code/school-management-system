import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowLeft, Plus, Calendar, Star } from 'lucide-react'
import { createSession, createTerm, deleteSession, deleteTerm, setCurrentTerm, setExpectedPeriods } from './actions'
import CloseSessionButton from '@/components/settings/CloseSessionButton'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function AcademicPeriodsPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const tx = await getTx('auto.dashboardSettingsAcademicPage')
  const sp = await searchParams
  const t = await getTranslations('acad')
  const tn = await getTranslations('setNav')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id, role').eq('id', user.id).single()

  const orgId = profile?.organization_id
  const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'
  const isAssigned = !!orgId && !isAdmin
  if (isAssigned) redirect('/settings')

  const { data: sessions } = orgId
    ? await (supabase as any).from('academic_sessions').select('id, name, expected_periods, campus_id').eq('organization_id', orgId).order('name', { ascending: false })
    : await (supabase as any).from('academic_sessions').select('id, name, expected_periods, campus_id').eq('instructor_id', user.id).order('name', { ascending: false })

  const sessionIds = (sessions ?? []).map((s: any) => s.id)
  const { data: terms } = sessionIds.length > 0
    ? await supabase.from('terms').select('id, name, session_id, start_date, end_date').in('session_id', sessionIds).order('name')
    : { data: [] }

  const { data: orgRow } = orgId ? await supabase.from('organizations').select('type').eq('id', orgId).maybeSingle() : { data: null }
  const isUni = (orgRow as any)?.type === 'university'
  const { data: setupProf } = isUni && orgId ? await (supabase as any).from('institution_setup_profile').select('calendar_type').eq('organization_id', orgId).maybeSingle() : { data: null }
  const cal = (setupProf as any)?.calendar_type as string | undefined
  const termPh = !isUni ? t('termPh') : cal === 'trimester' ? 'e.g. First Trimester' : cal === 'modular' ? 'e.g. Module 1' : cal === 'term' ? 'e.g. First Term' : 'e.g. First Semester'
  const campusList: any[] = orgId ? ((await (supabase as any).from('campuses').select('id, name').eq('organization_id', orgId).eq('is_active', true).is('archived_at', null).order('name')).data ?? []) : []
  const { data: modeRow } = orgId ? await (supabase as any).from('organizations').select('campus_mode').eq('id', orgId).maybeSingle() : { data: null }
  const { data: calPol } = orgId ? await (supabase as any).from('campus_policies').select('policy_value').eq('organization_id', orgId).eq('policy_key', 'calendar').maybeSingle() : { data: null }
  const campusCalendars = modeRow?.campus_mode === 'multi' && calPol?.policy_value === 'campus'
  const currentTermId = orgId
    ? (await supabase.from('organizations').select('current_term_id').eq('id', orgId).single()).data?.current_term_id
    : (await supabase.from('users').select('current_term_id').eq('id', user.id).single()).data?.current_term_id

  const termsBySession: Record<string, { id: string; name: string; session_id: string; start_date: string | null; end_date: string | null }[]> = {}
  for (const tm of terms ?? []) {
    if (!termsBySession[tm.session_id]) termsBySession[tm.session_id] = []
    termsBySession[tm.session_id]!.push(tm)
  }
  const allTerms = (terms ?? []).map(tm => ({ ...tm, sessionName: sessions?.find((s: any) => s.id === tm.session_id)?.name }))

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings" className="text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tn('settings')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{t('crumb')}</span>
      </div>

      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{orgId ? t('subOrg') : t('subSolo')}</p>
        {sp.err && <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
        {!orgId && (<Link href="/archive" className="text-xs text-brand-600 hover:underline">{tx('openAcademicRecordsArchive')}</Link>)}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3 flex items-center gap-2"><Star size={14} className="text-brand-500" /> {t('currentTerm')}</h2>
        <form action={setCurrentTerm} className="flex gap-2 items-end">
          <select name="term_id" defaultValue={currentTermId ?? ''} className="input max-w-xs">
            <option value="">{t('none')}</option>
            {allTerms.map(tm => <option key={tm.id} value={tm.id}>{tm.sessionName} {'\u2014'} {tm.name}</option>)}
          </select>
          <input name="reason" placeholder={tx('reasonExceptionalCorrectionOnly')} className="input max-w-xs" />
          <button type="submit" className="btn-primary btn-sm btn">{t('setCurrent')}</button>
        </form>
        {orgId && <p className="text-xs text-amber-600 mt-2">{t('warnOrg')}</p>}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">{t('addSession')}</h2>
        <form action={createSession} className="flex gap-2">
          <select name="expected_periods" required defaultValue="" className="input max-w-[12rem]" aria-label={tx('periodsInThisSession')}>
            <option value="" disabled>{isUni ? tx('semestersInSession') : tx('termsInSession')}</option>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {isUni ? (n === 1 ? 'semester' : 'semesters') : (n === 1 ? 'term' : 'terms')}</option>)}
          </select>
          {campusCalendars && (
            <select name="campus_id" defaultValue="" className="input max-w-[12rem]" aria-label={tx('campus')}>
              <option value="">{tx('wholeInstitution')}</option>
              {campusList.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <input name="name" required placeholder={t('sessionPh')} className="input max-w-xs" />
          <button type="submit" className="btn-primary btn-sm btn"><Plus size={13} /> {t('addSessionBtn')}</button>
        </form>
      </div>

      <div className="flex flex-col gap-3">
        {(sessions ?? []).map((session: any) => (
          <div key={session.id} className="card overflow-hidden">
            <div className="card-header flex items-center justify-between">
              <h3 className="font-semibold text-sm text-ink flex items-center gap-2"><Calendar size={14} className="text-ink-muted" /> {session.name}{session.campus_id && <span className="badge text-[10px] ml-2">{campusList.find((c: any) => c.id === session.campus_id)?.name ?? tx('campus')}</span>}</h3>
              <div className="flex items-center gap-3">
                <form action={setExpectedPeriods} className="flex items-center gap-1">
                  <input type="hidden" name="session_id" value={session.id} />
                  <select name="expected_periods" defaultValue={String((session as any).expected_periods ?? '')} className="input input-sm" aria-label={tx('periodsInThisSession')}>
                    <option value="" disabled>{tx('setPeriods')}</option>
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <button type="submit" className="text-xs text-brand-600 hover:underline">{tx('save')}</button>
                </form>
                {orgId ? <CloseSessionButton sessionId={session.id} /> : <Link href={`/archive/session/${session.id}/close`} className="text-xs text-brand-600 hover:underline">{tx('closeSession')}</Link>}
                {orgId && (<form action={deleteSession}>
                  <input type="hidden" name="id" value={session.id} />
                  <button type="submit" className="text-xs text-red-600 hover:underline">{t('archiveSession')}</button>
                </form>)}
              </div>
            </div>
            <div className="px-5 py-3 flex flex-col gap-2">
              {(termsBySession[session.id] ?? []).map(term => (
                <div key={term.id} className="flex items-center justify-between text-sm">
                  <span className="text-ink flex items-center gap-2">
                    {term.name}
                    <span className={'text-xs ' + (term.start_date && term.end_date ? 'text-ink-faint' : 'text-amber-700')}>
                      {term.start_date && term.end_date ? `${term.start_date} to ${term.end_date}` : tx('datesMissing')}
                    </span>
                    {term.id === currentTermId && <span className="badge badge-green text-[10px]">{t('current')}</span>}
                  </span>
                  <div className="flex items-center gap-3">
                    {orgId
                      ? (term.id === currentTermId ? <Link href="/term-closure" className="text-xs text-brand-600 hover:underline">{tx('closeTermGuided')}</Link> : null)
                      : <Link href={`/archive/term/${term.id}/close`} className="text-xs text-brand-600 hover:underline">{tx('closeAndArchive')}</Link>}
                    {orgId && (<form action={deleteTerm}>
                      <input type="hidden" name="id" value={term.id} />
                      <button type="submit" className="text-xs text-red-600 hover:underline">{t('archive')}</button>
                    </form>)}
                  </div>
                </div>
              ))}
              <form action={createTerm} className="flex flex-col gap-2 mt-1 pt-2 border-t border-surface-100">
                <input type="hidden" name="session_id" value={session.id} />
                <div className="flex gap-2"><input name="name" required placeholder={termPh} className="input input-sm flex-1" /></div>
                <div className="flex gap-2 items-end">
                  <div className="flex flex-col gap-1 flex-1">
                    <label className="text-xs text-ink-faint">{t('start')}</label>
                    <input type="date" name="start_date" required className="input input-sm" />
                  </div>
                  <div className="flex flex-col gap-1 flex-1">
                    <label className="text-xs text-ink-faint">{t('end')}</label>
                    <input type="date" name="end_date" required className="input input-sm" />
                  </div>
                  <button type="submit" className="btn-secondary btn-sm btn">{t('addTerm')}</button>
                </div>
                <p className="text-xs text-ink-faint">{t('endHelp')}</p>
              </form>
            </div>
          </div>
        ))}
        {(sessions ?? []).length === 0 && <p className="text-sm text-ink-faint text-center py-8">{t('noSessions')}</p>}
      </div>
    </div>
  )
}
