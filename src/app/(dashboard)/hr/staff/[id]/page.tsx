import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { requireOrgUser, orgLists, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Section, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'
import {
  saveProfileAction, recordEventAction, supersedeEventAction, openCaseAction, recordAppointmentAction, endAppointmentAction, cancelAppointmentAction,
} from '../../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const EVENT_TYPES = ['initial_appointment', 'promotion', 'grade_change', 'transfer', 'redesignation', 'confirmation', 'secondment', 'leave', 'resumption', 'reinstatement', 'exit']
const STATUSES = ['active', 'on_leave', 'seconded', 'suspended', 'retired', 'resigned', 'terminated', 'deceased']

export default async function StaffProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardHrStaffIdPage')
  const t = await getTranslations('hrStaffDetail')
  const { id } = await params
  const sp = await searchParams
  const { supabase } = await requireOrgUser()
  const { data: career, error } = await archiveRpc(supabase, 'staff_career_history', { p_user_id: id })
  if (isDenied(error) || !career) return <div className="flex flex-col gap-4 max-w-3xl"><Link href="/hr" className="text-sm text-ink-muted">{t('backToStaff')}</Link><NoAccess message={error?.message} /></div>

  const cur = career.current ?? {}
  const history: any[] = career.history ?? []
  const { data: est } = await archiveRpc(supabase, 'staff_establishment')
  const { data: appts } = await archiveRpc(supabase, 'staff_appointments', { p_user_id: id })
  const { data: cases } = await archiveRpc(supabase, 'staff_promotion_cases', { p_status: null, p_user_id: id })
  const { faculties, departments } = await orgLists(supabase)
  const c = supabase as unknown as { from: (t2: string) => any }
  const { data: aptypes } = await c.from('staff_appointment_types').select('id, name, level').eq('is_active', true).order('sort_order')

  const categories: any[] = est?.categories ?? []
  const grades: any[] = (est?.grades ?? []).filter((g: any) => g.is_active)
  const designations: any[] = (est?.designations ?? []).filter((d: any) => d.is_active)
  const units: any[] = (est?.units ?? []).filter((u: any) => u.is_active)
  const catName = new Map(categories.map((x: any) => [x.id, x.name]))
  const B = `/hr/staff/${id}`

  const checkGrade = pick(sp, 'check')
  const checkOn = pick(sp, 'on') || new Date().toISOString().slice(0, 10)
  const elig = checkGrade ? (await archiveRpc(supabase, 'staff_check_eligibility', { p_user_id: id, p_to_grade: checkGrade, p_effective: checkOn })) : null

  const gradeOptions = grades.map((g: any) => <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>)
  const desOptions = designations.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)
  const depOptions = departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)
  const facOptions = faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)
  const unitOptions = units.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <Link href="/hr" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {t('staff')}</Link>
      <div>
        <h1 className="page-title flex items-center gap-2">{cur.name} <Pill tone={statusTone(cur.status)}>{label(cur.status)}</Pill></h1>
        <p className="page-subtitle">{cur.email}{cur.staff_number ? ` \u00b7 ${t('staffNumberShort', { number: cur.staff_number })}` : ''}</p>
      </div>
      <HrNav current="staff" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />

      <Section title={t('currentAppointment')}>
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-y-2 text-sm">
          <div><dt className="text-xs text-ink-faint">{t('category')}</dt><dd>{cur.category ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('rankOrGrade')}</dt><dd>{cur.grade ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('designation')}</dt><dd>{cur.designation ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('faculty')}</dt><dd>{cur.faculty ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('department')}</dt><dd>{cur.department ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('unit')}</dt><dd>{cur.unit ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('inPositionSince')}</dt><dd>{fmt(cur.since)}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('employedSince')}</dt><dd>{fmt(cur.employment_date)}</dd></div>
          {cur.upcoming && <div><dt className="text-xs text-ink-faint">{t('upcoming')}</dt><dd className="text-blue-700">{cur.upcoming.grade ?? label(cur.upcoming.type)} {tx('from')} {fmt(cur.upcoming.effective_date)}</dd></div>}
        </dl>
        <form action={saveProfileAction} className="flex flex-wrap gap-2 items-end border-t border-surface-100 pt-3">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <input name="staff_number" defaultValue={cur.staff_number ?? ''} placeholder={t('staffNumberPh')} className="input input-sm" />
          <select name="category_id" defaultValue="" className="input input-sm"><option value="">{t('categoryUnchanged')}</option>{categories.filter((x: any) => x.is_active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input name="employment_date" type="date" defaultValue={cur.employment_date ?? ''} className="input input-sm" />
          <button type="submit" className="btn-secondary btn-sm btn">{t('saveProfile')}</button>
        </form>
      </Section>

      <Section title={t('careerHistory')} hint={t('careerHistoryHint')}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100">
              <th className="py-2 pr-3">{t('thEffective')}</th><th className="pr-3">{t('thEvent')}</th><th className="pr-3">{t('thRankOrGrade')}</th><th className="pr-3">{t('thDesignation')}</th><th className="pr-3">{t('thDepartmentOrUnit')}</th><th className="pr-3">{t('thStatus')}</th><th>{t('thApprovedBy')}</th>
            </tr></thead>
            <tbody>
              {history.map((h: any) => (
                <tr key={h.id} className={`border-b border-surface-50 align-top ${h.superseded ? 'opacity-50' : ''}`}>
                  <td className="py-2 pr-3 whitespace-nowrap">{fmt(h.effective_date)}{h.is_future ? <span className="block text-[10px] text-blue-700">{t('upcomingLower')}</span> : null}</td>
                  <td className="pr-3">{label(h.type)}{h.superseded ? <span className="block text-[10px] text-amber-700">{t('corrected')}</span> : null}</td>
                  <td className="pr-3">{h.previous_grade && h.previous_grade !== h.grade ? `${t('toGrade', { from: h.previous_grade })} ` : ''}{h.grade ?? '-'}</td>
                  <td className="pr-3">{h.designation ?? '-'}</td>
                  <td className="pr-3 text-xs">{[h.department, h.unit].filter(Boolean).join(' / ') || '-'}</td>
                  <td className="pr-3">{label(h.status)}</td>
                  <td className="text-xs text-ink-muted">{h.authority ?? ''}{h.reason ? ` \u00b7 ${h.reason}` : ''}{h.notes ? ` \u00b7 ${h.notes}` : ''}<span className="block text-ink-faint">{t('recordedBy', { by: h.recorded_by ?? '-' })}</span></td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-ink-faint">{t('noCareerRecords')}</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={t('recordCareerEvent')} hint={t('recordCareerEventHint')}>
        <form action={recordEventAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <select name="type" required className="input input-sm">{EVENT_TYPES.map(et => <option key={et} value={et}>{label(et)}</option>)}</select>
          <input name="effective" type="date" required className="input input-sm" title={t('effectiveDate')} />
          <select name="grade_id" className="input input-sm"><option value="">{t('rankUnchanged')}</option>{gradeOptions}</select>
          <select name="designation_id" className="input input-sm"><option value="">{t('designationUnchanged')}</option>{desOptions}</select>
          <select name="faculty_id" className="input input-sm"><option value="">{t('facultyUnchanged')}</option>{facOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">{t('departmentUnchanged')}</option>{depOptions}</select>
          <select name="unit_id" className="input input-sm"><option value="">{t('unitUnchanged')}</option>{unitOptions}</select>
          <select name="status" className="input input-sm"><option value="">{t('statusAutomatic')}</option>{STATUSES.map(st => <option key={st} value={st}>{label(st)}</option>)}</select>
          <input name="approval_date" type="date" className="input input-sm" title={t('approvalDate')} />
          <input name="authority" placeholder={t('approvingAuthority')} className="input input-sm md:col-span-2" />
          <input name="reason" placeholder={t('reason')} className="input input-sm" />
          <input name="notes" placeholder={t('notes')} className="input input-sm md:col-span-3" />
          <button type="submit" className="btn-primary btn-sm btn">{t('addRecord')}</button>
        </form>
      </Section>

      <Section title={t('correctRecord')} hint={t('correctRecordHint')}>
        <form action={supersedeEventAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="event_id" required className="input input-sm md:col-span-2"><option value="">{t('recordToCorrect')}</option>
            {history.filter((h: any) => !h.superseded).map((h: any) => <option key={h.id} value={h.id}>{fmt(h.effective_date)}: {label(h.type)}{h.grade ? ` (${h.grade})` : ''}</option>)}</select>
          <input name="effective" type="date" className="input input-sm" title={t('newEffectiveDate')} />
          <select name="grade_id" className="input input-sm"><option value="">{t('rankKeep')}</option>{gradeOptions}</select>
          <select name="designation_id" className="input input-sm"><option value="">{t('designationKeep')}</option>{desOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">{t('departmentKeep')}</option>{depOptions}</select>
          <input name="reason" required placeholder={t('whyCorrecting')} className="input input-sm md:col-span-2" />
          <button type="submit" className="btn-secondary btn-sm btn">{t('recordCorrection')}</button>
        </form>
      </Section>

      <Section title={t('promotion')} hint={t('promotionHint')}>
        <form method="get" className="flex flex-wrap gap-2 items-end">
          <select name="check" defaultValue={checkGrade} className="input input-sm"><option value="">{t('checkEligibilityFor')}</option>{gradeOptions}</select>
          <input name="on" type="date" defaultValue={checkOn} className="input input-sm" />
          <button type="submit" className="btn-secondary btn-sm btn">{t('check')}</button>
        </form>
        {elig && (elig.error ? <p className="text-sm text-red-600">{elig.error.message}</p> : (
          <div className="text-sm rounded border border-surface-200 p-3 flex flex-col gap-1">
            <p>{elig.data.from_grade} {t('and')} {elig.data.to_grade}: {elig.data.eligible_for_consideration ? <Pill tone="green">{t('eligibleForConsideration')}</Pill> : <Pill tone="amber">{t('notYetEligible')}</Pill>}</p>
            <p className="text-xs text-ink-muted">{t('yearsInCurrentGrade', { years: elig.data.years_in_grade })}{elig.data.rule_configured ? t('yearsMinimumRule', { min: elig.data.min_years }) : t('yearsNoRule')}</p>
            {(elig.data.required_documents ?? []).length > 0 && <p className="text-xs text-ink-muted">{t('documentsNeeded', { list: (elig.data.required_documents ?? []).join(', ') })}</p>}
            {(elig.data.requirements_to_confirm ?? []).length > 0 && <p className="text-xs text-ink-muted">{t('toConfirm', { list: (elig.data.requirements_to_confirm ?? []).join(', ') })}</p>}
            {elig.data.reason && <p className="text-xs text-amber-700">{elig.data.reason}</p>}
          </div>
        ))}
        <form action={openCaseAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value="/hr/promotions" /><input type="hidden" name="user_id" value={id} />
          <select name="to_grade" required defaultValue={checkGrade} className="input input-sm"><option value="">{t('promoteTo')}</option>{gradeOptions}</select>
          <input name="effective" type="date" required defaultValue={checkOn} className="input input-sm" title={t('proposedEffectiveDate')} />
          <input name="notes" placeholder={t('notes')} className="input input-sm" />
          <button type="submit" className="btn-primary btn-sm btn">{t('openPromotionCase')}</button>
        </form>
        <ul className="flex flex-col gap-1 text-sm">
          {((cases ?? []) as any[]).map(k => (
            <li key={k.id}>{t('caseLine', { from: k.from_grade, to: k.to_grade, date: fmt(k.effective_date) })} <Pill tone={statusTone(k.status)}>{label(k.status)}</Pill></li>
          ))}
        </ul>
        <Link href="/hr/promotions" className="text-xs text-brand-600 hover:underline">{t('openPromotionsBoard')}</Link>
      </Section>

      <Section title={t('appointmentsAndActing')} hint={t('appointmentsHint')}>
        <ul className="flex flex-col gap-2 text-sm">
          {((appts ?? []) as any[]).map(a => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{a.nature === 'acting' ? `${t('acting')} ` : ''}{a.type}{[a.faculty, a.department, a.unit].filter(Boolean).length ? `, ${[a.department, a.faculty, a.unit].filter(Boolean)[0]}` : ''} <span className="text-xs text-ink-faint">{fmt(a.start_date)} {t('and')} {a.end_date ? fmt(a.end_date) : t('openEnded')}</span> <Pill tone={statusTone(a.state)}>{label(a.state)}</Pill></span>
              {(a.state === 'active' || a.state === 'scheduled') && (
                <span className="flex gap-2">
                  <form action={endAppointmentAction} className="flex gap-1"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={a.id} /><input name="end" type="date" className="input input-sm" /><button className="btn-secondary btn-sm btn" type="submit">{t('end')}</button></form>
                  <form action={cancelAppointmentAction} className="flex gap-1"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={a.id} /><input name="reason" required placeholder={t('reason')} className="input input-sm" /><button className="btn-secondary btn-sm btn" type="submit">{t('cancel')}</button></form>
                </span>
              )}
            </li>
          ))}
          {((appts ?? []) as any[]).length === 0 && <li className="text-ink-faint">{t('noAppointments')}</li>}
        </ul>
        <form action={recordAppointmentAction} className="grid gap-2 md:grid-cols-4 items-end border-t border-surface-100 pt-3">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <select name="type_id" required className="input input-sm"><option value="">{t('post')}</option>{((aptypes ?? []) as any[]).map(at => <option key={at.id} value={at.id}>{at.name} ({label(at.level)})</option>)}</select>
          <select name="nature" className="input input-sm"><option value="substantive">{t('natureSubstantive')}</option><option value="acting">{t('natureActing')}</option><option value="temporary">{t('natureTemporary')}</option><option value="contract">{t('natureContract')}</option></select>
          <input name="start" type="date" required className="input input-sm" title={t('startDate')} />
          <input name="end" type="date" className="input input-sm" title={t('endDate')} />
          <select name="faculty_id" className="input input-sm"><option value="">{t('faculty')}</option>{facOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">{t('department')}</option>{depOptions}</select>
          <select name="unit_id" className="input input-sm"><option value="">{t('unit')}</option>{unitOptions}</select>
          <input name="authority" placeholder={t('appointingAuthority')} className="input input-sm" />
          <input name="notes" placeholder={t('notes')} className="input input-sm md:col-span-3" />
          <button type="submit" className="btn-primary btn-sm btn">{t('recordAppointment')}</button>
        </form>
      </Section>
    </div>
  )
}