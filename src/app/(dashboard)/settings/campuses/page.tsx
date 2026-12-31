import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import {
  saveCampusAction,
  setCampusActiveAction,
  setCampusModeAction,
  assignClassesAction,
  setCampusPolicyAction,
  setCampusTermAction,
  requestOverrideAction,
  decideOverrideAction,
  revokeOverrideAction,
  transferStudentAction,
  setCampusOfferingAction,
} from './actions'

export const dynamic = 'force-dynamic'

function Fields({ c, t }: { c?: any; t: (key: string) => string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input name="name" required placeholder={t('fieldCampusName')} defaultValue={c?.name ?? ''} className="input input-sm" />
      <input name="code" required maxLength={12} placeholder={t('fieldShortCode')} defaultValue={c?.code ?? ''} className="input input-sm" />
      <input name="city" placeholder={t('fieldCity')} defaultValue={c?.city ?? ''} className="input input-sm" />
      <input name="country" placeholder={t('fieldCountry')} defaultValue={c?.country ?? ''} className="input input-sm" />
      <input name="address" placeholder={t('fieldAddress')} defaultValue={c?.address ?? ''} className="input input-sm sm:col-span-2" />
      <input name="phone" placeholder={t('fieldPhone')} defaultValue={c?.phone ?? ''} className="input input-sm" />
      <input name="email" type="email" placeholder={t('fieldEmail')} defaultValue={c?.email ?? ''} className="input input-sm" />
      <input name="timezone" placeholder={t('fieldTimezone')} defaultValue={c?.timezone ?? 'Africa/Lagos'} className="input input-sm" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_main" defaultChecked={!!c?.is_main} /> {t('fieldMainCampus')}</label>
    </div>
  )
}

export default async function CampusesPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const t = await getTranslations('campusesPage')
  const sp = await searchParams
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!me?.organization_id || me.role !== 'admin') redirect('/settings')
  const orgId = me.organization_id as string

  const [{ data: org }, { data: rows }, unL, unG, { data: unassigned }] = await Promise.all([
    supabase.from('organizations').select('name, campus_mode, type').eq('id', orgId).maybeSingle(),
    supabase.from('campuses').select('id, name, code, city, country, address, phone, email, timezone, is_main, is_active, current_term_id').eq('organization_id', orgId).is('archived_at', null).order('is_main', { ascending: false }).order('name'),
    supabase.from('learners').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
    supabase.from('groups').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
    supabase.from('groups').select('id, name, arm').eq('organization_id', orgId).eq('is_active', true).is('campus_id', null).order('name'),
  ])
  const campuses: any[] = rows ?? []
  const counts = new Map<string, { students: number; classes: number }>()
  await Promise.all(campuses.map(async (c: any) => {
    const [l, g] = await Promise.all([
      supabase.from('learners').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
      supabase.from('groups').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
    ])
    counts.set(c.id, { students: l.count ?? 0, classes: g.count ?? 0 })
  }))
  const multi = org?.campus_mode === 'multi'
  const isUni = org?.type === 'university'
  const active = campuses.filter((c) => c.is_active).length

  const [{ data: pol }, { data: campusTerms }, { data: ovr }] = await Promise.all([
    supabase.from('campus_policies').select('policy_key, policy_value').eq('organization_id', orgId),
    supabase.from('terms').select('id, name, campus_id, session:academic_sessions(name)').eq('organization_id', orgId).not('campus_id', 'is', null).order('start_date', { ascending: false }),
    supabase.from('campus_setting_overrides').select('id, campus_id, setting_key, campus_value, institutional_value, reason, effective_from, status, decision_note').eq('organization_id', orgId).order('requested_at', { ascending: false }).limit(50),
  ])
  const policy = new Map<string, string>(((pol ?? []) as any[]).map((p) => [p.policy_key, p.policy_value]))
  const campusCalendars = multi && (policy.get('calendar') ?? 'shared') === 'campus'
  const campusName = new Map<string, string>(campuses.map((c) => [c.id, c.name]))
  const sessionOf = (tm: any) => (Array.isArray(tm.session) ? tm.session[0]?.name : tm.session?.name) ?? ''
  const POLICY_KEYS: [string, string][] = [['calendar', 'policyCalendar'], ['grading', 'policyGrading'], ['curriculum', 'policyCurriculum'], ['admissions', 'policyAdmissions'], ['fees', 'policyFees']]
  const SETTING_KEYS: [string, string][] = [['grading', 'settingGradingScale'], ['assessment', 'settingAssessmentTemplate'], ['promotion', 'settingPromotionRules'], ['result_publication', 'settingResultPublication'], ['curriculum', 'settingCurriculum'], ['admissions', 'settingAdmissions'], ['fees', 'settingFees']]
  const settingLabel = (k: string) => {
    const entry = SETTING_KEYS.find(([kk]) => kk === k)
    return entry ? t(entry[1] as any) : k
  }
  const overrideStatusLabel = (s: string) => {
    const map: Record<string, string> = { pending: t('overrideStatusPending'), approved: t('overrideStatusApproved'), rejected: t('overrideStatusRejected'), revoked: t('overrideStatusRevoked') }
    return map[s] ?? s
  }
  const showVal = (v: any) => String(v?.value ?? (v ? JSON.stringify(v) : '-'))

  const [{ data: classOptions }, { data: transfers }] = await Promise.all([
    supabase.from('groups').select('id, name, arm, campus_id').eq('organization_id', orgId).eq('is_active', true).not('campus_id', 'is', null).order('name'),
    supabase.from('campus_transfers').select('id, from_campus, to_campus, reason, transferred_at, learner:learners(first_name, last_name, admission_number)').eq('organization_id', orgId).order('transferred_at', { ascending: false }).limit(15),
  ])

  const none: any = { data: [] }
  const [{ data: facs }, { data: deps }, { data: progs }, { data: cf }, { data: cd }, { data: cp }] = await Promise.all(isUni ? [
    supabase.from('faculties').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('departments').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('programmes').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('campus_faculties').select('campus_id, faculty_id').eq('organization_id', orgId),
    supabase.from('campus_departments').select('campus_id, department_id').eq('organization_id', orgId),
    supabase.from('campus_programmes').select('campus_id, programme_id').eq('organization_id', orgId),
  ] : [none, none, none, none, none, none])

  const offeringGroups: [string, string, string, any[] | null, any[] | null, string][] = [
    ['faculties', t('faculties'), 'saveFaculties', facs, cf, 'faculty_id'],
    ['departments', t('departments'), 'saveDepartments', deps, cd, 'department_id'],
    ['programmes', t('programmes'), 'saveProgrammes', progs, cp, 'programme_id'],
  ]

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings" className="text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {t('settings')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{t('campuses')}</span>
      </div>
      <div>
        <h1 className="page-title">{t('campuses')}</h1>
        <p className="page-subtitle">{multi ? t('subtitleMulti') : t('subtitleSingle')}</p>
        {sp.err && <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
        {sp.ok && <p className="mt-2 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</p>}
      </div>

      <div className="card p-5 flex flex-col gap-2">
        <h2 className="font-semibold text-sm text-ink">{t('operatingMode')}</h2>
        <p className="text-sm text-ink-muted">{multi ? t('modeMultiHint') : t('modeSingleHint')}</p>
        <form action={setCampusModeAction}>
          <input type="hidden" name="mode" value={multi ? 'single' : 'multi'} />
          <button type="submit" className="btn-secondary btn-sm btn" disabled={!multi && active < 2}>{multi ? t('btnReturnSingle') : t('btnSwitchMulti')}</button>
        </form>
      </div>

      <div className="flex flex-col gap-3">
        {campuses.map((c) => {
          const n = counts.get(c.id) ?? { students: 0, classes: 0 }
          return (
            <div key={c.id} className="card p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{c.name} <span className="text-ink-faint font-normal">({c.code ?? t('noCode')})</span>{c.is_main && <span className="badge badge-green text-[10px] ml-2">{t('badgeMain')}</span>}{!c.is_active && <span className="badge text-[10px] ml-2">{t('badgeInactive')}</span>}</h3>
                <form action={setCampusActiveAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={c.is_active ? 'false' : 'true'} />
                  <button type="submit" className="text-xs text-brand-600 hover:underline">{c.is_active ? t('deactivate') : t('reactivate')}</button>
                </form>
              </div>
              <p className="text-xs text-ink-muted">{[c.city, c.country].filter(Boolean).join(', ') || t('noLocation')} | {t('studentsCount', { n: n.students })}, {t('classesCount', { n: n.classes })}</p>
              {campusCalendars && (() => {
                const terms = ((campusTerms ?? []) as any[]).filter((tm) => tm.campus_id === c.id)
                const cur = terms.find((tm) => tm.id === c.current_term_id)
                return terms.length === 0 ? (
                  <p className="text-xs text-amber-700">{t('noCampusCalendar')}</p>
                ) : (
                  <form action={setCampusTermAction} className="flex flex-wrap items-end gap-2 border-t border-surface-100 pt-2">
                    <input type="hidden" name="campus_id" value={c.id} />
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-ink-faint">{cur ? t('currentTermSet', { session: sessionOf(cur), name: cur.name }) : t('currentTermNotSet')}</label>
                      <select name="term_id" defaultValue={c.current_term_id ?? ''} className="input input-sm">
                        <option value="">{t('termNone')}</option>
                        {terms.map((tm) => <option key={tm.id} value={tm.id}>{sessionOf(tm)} {tm.name}</option>)}
                      </select>
                    </div>
                    <input name="reason" placeholder={t('reasonWhileOpen')} className="input input-sm flex-1 min-w-[14rem]" />
                    <button type="submit" className="btn-secondary btn-sm btn">{t('btnSetCurrentTerm')}</button>
                  </form>
                )
              })()}
              <details>
                <summary className="cursor-pointer text-xs text-brand-600">{t('editDetails')}</summary>
                <form action={saveCampusAction} className="mt-2 flex flex-col gap-2">
                  <Fields c={c} t={t} />
                  <div><button type="submit" className="btn-primary btn-sm btn">{t('saveChanges')}</button></div>
                </form>
              </details>
            </div>
          )
        })}
        {campuses.length === 0 && <p className="text-sm text-ink-faint text-center py-6">{t('noCampuses')}</p>}
      </div>

      {multi && ((unL.count ?? 0) > 0 || (unG.count ?? 0) > 0) && (
        <p className="text-xs text-amber-700">{t('unassignedWarning', { students: unL.count ?? 0, classes: unG.count ?? 0 })}</p>
      )}

      {campuses.length > 0 && (unassigned ?? []).length > 0 && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('assignClasses')}</h2>
          <form action={assignClassesAction} className="flex flex-col gap-2">
            <select name="campus_id" required className="input input-sm max-w-xs" defaultValue="">
              <option value="" disabled>{t('chooseCampus')}</option>
              {campuses.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="grid sm:grid-cols-3 gap-1 text-sm">
              {(unassigned ?? []).map((g: any) => (
                <label key={g.id} className="flex items-center gap-2"><input type="checkbox" name="group_id" value={g.id} /> {g.name}{g.arm ? ` ${g.arm}` : ''}</label>
              ))}
            </div>
            <input name="reason" placeholder={t('noteOptional')} className="input input-sm max-w-md" />
            <div><button type="submit" className="btn-primary btn-sm btn">{t('assignSelectedClasses')}</button></div>
          </form>
          <p className="text-xs text-ink-muted">{t('assignClassesHint')}</p>
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('whatEachDecides')}</h2>
          <p className="text-xs text-ink-muted">{t('whatEachDecidesHint')}</p>
          {POLICY_KEYS.map(([k, key]) => (
            <form key={k} action={setCampusPolicyAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="key" value={k} />
              <span className="text-sm w-48">{t(key as any)}</span>
              <select name="value" defaultValue={policy.get(k) ?? 'shared'} className="input input-sm max-w-[12rem]">
                <option value="shared">{t('policyShared')}</option>
                <option value="campus">{t('policyCampus')}</option>
              </select>
              <button type="submit" className="btn-secondary btn-sm btn">{t('save')}</button>
            </form>
          ))}
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('campusOverrides')}</h2>
          {((ovr ?? []) as any[]).length === 0 && <p className="text-xs text-ink-faint">{t('noOverrides')}</p>}
          {((ovr ?? []) as any[]).map((o) => (
            <div key={o.id} className="rounded border border-surface-200 p-3 text-sm flex flex-col gap-1">
              <p><strong>{campusName.get(o.campus_id) ?? t('campuses')}</strong>: {t('overrideLine', { campus: '', setting: settingLabel(o.setting_key), date: o.effective_from }).replace(/^: /, '')} <span className="badge text-[10px] ml-1">{overrideStatusLabel(o.status)}</span></p>
              <p className="text-xs text-ink-muted">{t('overrideDetail', { inst: showVal(o.institutional_value), campus: showVal(o.campus_value), reason: o.reason })}{o.decision_note ? t('overrideNote', { note: o.decision_note }) : ''}</p>
              {o.status === 'pending' && (
                <div className="flex gap-2">
                  <form action={decideOverrideAction}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="approve" value="true" /><button type="submit" className="btn-primary btn-sm btn">{t('approve')}</button></form>
                  <form action={decideOverrideAction} className="flex gap-2"><input type="hidden" name="id" value={o.id} /><input type="hidden" name="approve" value="false" /><input name="note" placeholder={t('rejectReasonPlaceholder')} className="input input-sm" /><button type="submit" className="btn-secondary btn-sm btn">{t('reject')}</button></form>
                </div>
              )}
              {o.status === 'approved' && (
                <form action={revokeOverrideAction} className="flex gap-2"><input type="hidden" name="id" value={o.id} /><input name="reason" required placeholder={t('revokeReasonPlaceholder')} className="input input-sm" /><button type="submit" className="btn-secondary btn-sm btn">{t('revoke')}</button></form>
              )}
            </div>
          ))}
          <form action={requestOverrideAction} className="grid gap-2 sm:grid-cols-2 border-t border-surface-100 pt-3">
            <select name="campus_id" required defaultValue="" className="input input-sm"><option value="" disabled>{t('campuses')}</option>{campuses.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select name="setting_key" required defaultValue="" className="input input-sm"><option value="" disabled>{t('whatChanges')}</option>{SETTING_KEYS.map(([k, key]) => <option key={k} value={k}>{t(key as any)}</option>)}</select>
            <input name="original" placeholder={t('institutionSettingToday')} className="input input-sm" />
            <input name="value" placeholder={t('campusSetting')} className="input input-sm" />
            <input name="min_average" type="number" min="0" max="100" placeholder={t('promotionMinAverage')} className="input input-sm" />
            <input name="max_failed_subjects" type="number" min="0" placeholder={t('promotionMaxFailedSubjects')} className="input input-sm" />
            <input name="min_attendance" type="number" min="0" max="100" placeholder={t('promotionMinAttendance')} className="input input-sm" />
            <input name="reason" required placeholder={t('reason')} className="input input-sm sm:col-span-2" />
            <input name="effective_from" type="date" required className="input input-sm max-w-[12rem]" />
            <div className="sm:col-span-2"><button type="submit" className="btn-primary btn-sm btn">{t('recordOverride')}</button></div>
          </form>
          <p className="text-xs text-ink-muted">{t('overrideAutoApprovedHint')}</p>
        </div>
      )}

      {multi && isUni && campuses.some((c) => c.is_active) && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('whatEachOffers')}</h2>
          <p className="text-xs text-ink-muted">{t('whatEachOffersHint')}</p>
          {campuses.filter((c) => c.is_active).map((c) => (
            <details key={c.id} className="rounded border border-surface-200 p-3">
              <summary className="cursor-pointer text-sm font-medium">{c.name}</summary>
              {offeringGroups.map(([kind, label, saveKey, items, links, col]) => (
                <form key={kind} action={setCampusOfferingAction} className="mt-3 flex flex-col gap-1">
                  <input type="hidden" name="campus_id" value={c.id} /><input type="hidden" name="kind" value={kind} />
                  <p className="text-xs font-semibold">{label}</p>
                  <div className="grid sm:grid-cols-2 gap-1 text-sm">
                    {(items ?? []).map((it: any) => (
                      <label key={it.id} className="flex items-center gap-2"><input type="checkbox" name="item" value={it.id} defaultChecked={(links ?? []).some((l: any) => l.campus_id === c.id && l[col] === it.id)} /> {it.name}</label>
                    ))}
                  </div>
                  <div><button type="submit" className="btn-secondary btn-sm btn">{t(saveKey as any)}</button></div>
                </form>
              ))}
            </details>
          ))}
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('transferStudent')}</h2>
          <form action={transferStudentAction} className="grid gap-2 sm:grid-cols-2">
            <input name="admission" required placeholder={t('fieldAdmission')} className="input input-sm" />
            <select name="to_group" required defaultValue="" className="input input-sm">
              <option value="" disabled>{t('classOrCohort')}</option>
              {((classOptions ?? []) as any[]).map((g) => <option key={g.id} value={g.id}>{campusName.get(g.campus_id) ?? ''}: {g.name}{g.arm ? ` ${g.arm}` : ''}</option>)}
            </select>
            <input name="reason" placeholder={t('transferReasonPlaceholder')} className="input input-sm sm:col-span-2" />
            <div className="sm:col-span-2"><button type="submit" className="btn-primary btn-sm btn">{t('btnTransferStudent')}</button></div>
          </form>
          {((transfers ?? []) as any[]).length > 0 && (
            <ul className="text-xs text-ink-muted flex flex-col gap-1 border-t border-surface-100 pt-2">
              {((transfers ?? []) as any[]).map((tr) => {
                const l = Array.isArray(tr.learner) ? tr.learner[0] : tr.learner
                return <li key={tr.id}>{t('transferLine', {
                  date: new Date(tr.transferred_at).toLocaleDateString('en-NG', { dateStyle: 'medium' }),
                  who: l ? `${l.first_name} ${l.last_name} (${l.admission_number ?? t('noNumber')})` : t('studentFallback'),
                  from: campusName.get(tr.from_campus) ?? t('noCampus'),
                  to: campusName.get(tr.to_campus) ?? t('noCampus')
                })}{tr.reason ? ` - ${tr.reason}` : ''}</li>
              })}
            </ul>
          )}
        </div>
      )}

      <div className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{t('addCampus')}</h2>
        <form action={saveCampusAction} className="flex flex-col gap-2">
          <Fields t={t} />
          <div><button type="submit" className="btn-primary btn-sm btn">{t('btnAddCampus')}</button></div>
        </form>
      </div>
    </div>
  )
}