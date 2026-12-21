import { getTranslations } from 'next-intl/server'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Section, Pill, HrNav, label } from '@/components/hr/ui'
import {
  seedStructureAction, seedAppointmentTypesAction, upsertCategoryAction, upsertGradeAction, upsertDesignationAction,
  upsertUnitAction, upsertRuleAction, setStepsAction, upsertAppointmentTypeAction,
} from '../actions'

export const dynamic = 'force-dynamic'

const CATEGORY_KINDS = ['academic', 'non_academic', 'technical', 'administrative', 'professional', 'research', 'clinical', 'other']

function Deactivate({ action, fields, back, labelText }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; back: string; labelText: string }) {
  return (
    <form action={action} className="inline">
      <input type="hidden" name="back" value={back} />
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="active" value="false" />
      <button type="submit" className="text-xs text-red-600 hover:underline">{labelText}</button>
    </form>
  )
}

export default async function EstablishmentPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const t = await getTranslations('hr')
  const { supabase } = await requireOrgUser()
  const { data: est, error } = await archiveRpc(supabase, 'staff_establishment')
  if (isDenied(error)) return <NoAccess />
  const c = supabase as unknown as { from: (t: string) => any }
  const { data: steps } = await c.from('staff_approval_steps').select('sequence, name, permission_key').eq('is_active', true).order('sequence')
  const { data: aptypes } = await c.from('staff_appointment_types').select('id, name, level, syncs_to, sort_order, is_active').order('sort_order')
  const { data: perms } = await c.from('permissions').select('key, label').order('key')

  const categories: any[] = est?.categories ?? []
  const grades: any[] = est?.grades ?? []
  const designations: any[] = est?.designations ?? []
  const units: any[] = est?.units ?? []
  const rules: any[] = est?.rules ?? []
  const catName = new Map(categories.map((x: any) => [x.id, x.name]))
  const B = '/hr/establishment'
  const stepsText = ((steps ?? []) as any[]).map(s => `${s.name} | ${s.permission_key}`).join('\n')
  const permsList = ((perms ?? []) as any[])
    .filter(p => String(p.key).startsWith('staff.') || String(p.key).startsWith('academic.'))
    .map(p => p.key)
    .join(', ')

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div>
        <h1 className="page-title">{t('establishment.title')}</h1>
        <p className="page-subtitle">{t('establishment.subtitle')}</p>
      </div>
      <HrNav current="establishment" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />

      <Section title={t('establishment.quickStart')} hint={t('establishment.quickStartHint')}>
        <div className="flex flex-wrap gap-2">
          <form action={seedStructureAction}>
            <input type="hidden" name="back" value={B} />
            <button type="submit" className="btn-secondary btn-sm btn">{t('establishment.seedAcademic')}</button>
          </form>
          <form action={seedAppointmentTypesAction}>
            <input type="hidden" name="back" value={B} />
            <button type="submit" className="btn-secondary btn-sm btn">{t('establishment.seedPosts')}</button>
          </form>
        </div>
      </Section>

      <Section title={t('establishment.categories')} hint={t('establishment.categoriesHint')}>
        <ul className="flex flex-col gap-1 text-sm">
          {categories.map((x: any) => (
            <li key={x.id} className="flex items-center justify-between">
              <span>
                {x.name} <span className="text-xs text-ink-faint">{label(x.kind)}</span>{' '}
                {!x.is_active && <Pill>{t('common.inactive')}</Pill>}
              </span>
              {x.is_active && (
                <Deactivate action={upsertCategoryAction} back={B} labelText={t('common.deactivate')}
                  fields={{ id: x.id, name: x.name, kind: x.kind, sort: String(x.sort_order) }} />
              )}
            </li>
          ))}
        </ul>
        <form action={upsertCategoryAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder={t('establishment.categoryName')} className="input input-sm" />
          <select name="kind" className="input input-sm">
            {CATEGORY_KINDS.map(k => <option key={k} value={k}>{label(k)}</option>)}
          </select>
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.addCategory')}</button>
        </form>
      </Section>

      <Section title={t('establishment.grades')} hint={t('establishment.gradesHint')}>
        {categories.map((cat: any) => (
          <div key={cat.id}>
            <p className="text-xs font-medium text-ink-muted mb-1">{cat.name}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {grades.filter((g: any) => g.category_id === cat.id).map((g: any) => (
                <li key={g.id} className="flex items-center justify-between">
                  <span>
                    {g.sequence}. {g.name}{' '}
                    <span className="text-xs text-ink-faint">
                      {label(g.kind)}{g.steps ? `, ${g.steps} ${t('establishment.steps').toLowerCase()}` : ''}
                    </span>{' '}
                    {!g.is_active && <Pill>{t('common.inactive')}</Pill>}
                  </span>
                  {g.is_active && (
                    <Deactivate action={upsertGradeAction} back={B} labelText={t('common.deactivate')}
                      fields={{ id: g.id, category_id: g.category_id, name: g.name, kind: g.kind, sequence: String(g.sequence), steps: g.steps ? String(g.steps) : '' }} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <form action={upsertGradeAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="category_id" required className="input input-sm">
            <option value="">{t('establishment.categories')}</option>
            {categories.filter((x: any) => x.is_active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <input name="name" required placeholder={t('establishment.gradeName')} className="input input-sm" />
          <select name="kind" className="input input-sm">
            <option value="academic_rank">{t('establishment.academicRank')}</option>
            <option value="grade">{t('establishment.grade')}</option>
            <option value="cadre">{t('establishment.cadre')}</option>
          </select>
          <input name="sequence" type="number" placeholder={t('establishment.order')} className="input input-sm w-20" />
          <input name="steps" type="number" placeholder={t('establishment.steps')} className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.addGrade')}</button>
        </form>
      </Section>

      <Section title={t('establishment.designations')}>
        <ul className="flex flex-col gap-1 text-sm">
          {designations.map((d: any) => (
            <li key={d.id} className="flex items-center justify-between">
              <span>
                {d.name}{' '}
                {d.category_id ? <span className="text-xs text-ink-faint">{String(catName.get(d.category_id) ?? '')}</span> : null}{' '}
                {!d.is_active && <Pill>{t('common.inactive')}</Pill>}
              </span>
              {d.is_active && (
                <Deactivate action={upsertDesignationAction} back={B} labelText={t('common.deactivate')}
                  fields={{ id: d.id, name: d.name, category_id: d.category_id ?? '' }} />
              )}
            </li>
          ))}
        </ul>
        <form action={upsertDesignationAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder={t('establishment.designationPlaceholder')} className="input input-sm" />
          <select name="category_id" className="input input-sm">
            <option value="">{t('establishment.anyCategory')}</option>
            {categories.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.addDesignation')}</button>
        </form>
      </Section>

      <Section title={t('establishment.units')} hint={t('establishment.unitsHint')}>
        <ul className="flex flex-col gap-1 text-sm">
          {units.map((u: any) => (
            <li key={u.id} className="flex items-center justify-between">
              <span>
                {u.name} <span className="text-xs text-ink-faint">{label(u.kind)}</span>{' '}
                {!u.is_active && <Pill>{t('common.inactive')}</Pill>}
              </span>
              {u.is_active && (
                <Deactivate action={upsertUnitAction} back={B} labelText={t('common.deactivate')}
                  fields={{ id: u.id, name: u.name, kind: u.kind, sort: String(u.sort_order) }} />
              )}
            </li>
          ))}
        </ul>
        <form action={upsertUnitAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder={t('establishment.unitName')} className="input input-sm" />
          <input name="kind" placeholder={t('establishment.unitKind')} className="input input-sm" />
          <input name="sort" type="number" placeholder={t('establishment.order')} className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.addUnit')}</button>
        </form>
      </Section>

      <Section title={t('establishment.rules')} hint={t('establishment.rulesHint')}>
        <ul className="flex flex-col gap-1 text-sm">
          {rules.map((r: any) => (
            <li key={r.id}>
              {r.from} → {r.to}: {t('establishment.minYearsSuffix').replace('année(s)', '').replace('año(s)', '').replace('year(s)', '')}{' '}
              {r.min_years} {t('establishment.minYearsSuffix').replace(/^.*?(\S+)$/, '$1')}
              {(r.required_documents ?? []).length > 0 ? `${t('establishment.documentsPrefix')}${(r.required_documents ?? []).join(', ')}` : ''}
              {(r.requirements ?? []).length > 0 ? `${t('establishment.requirementsPrefix')}${(r.requirements ?? []).join(', ')}` : ''}
            </li>
          ))}
          {rules.length === 0 && <li className="text-ink-faint">{t('establishment.noRules')}</li>}
        </ul>
        <form action={upsertRuleAction} className="grid gap-2 md:grid-cols-3 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="from_grade" required className="input input-sm">
            <option value="">{t('establishment.fromGrade')}</option>
            {grades.filter((g: any) => g.is_active).map((g: any) => (
              <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>
            ))}
          </select>
          <select name="to_grade" required className="input input-sm">
            <option value="">{t('establishment.toGrade')}</option>
            {grades.filter((g: any) => g.is_active).map((g: any) => (
              <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>
            ))}
          </select>
          <input name="min_years" type="number" step="0.5" min="0" placeholder={t('establishment.minYears')} className="input input-sm" />
          <input name="documents" placeholder={t('establishment.documentsPlaceholder')} className="input input-sm md:col-span-2" />
          <input name="requirements" placeholder={t('establishment.requirementsPlaceholder')} className="input input-sm md:col-span-3" />
          <input name="notes" placeholder={t('establishment.notesPlaceholder')} className="input input-sm md:col-span-2" />
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.saveRule')}</button>
        </form>
      </Section>

      <Section title={t('establishment.approvalSteps')} hint={t('establishment.approvalStepsHint')}>
        <form action={setStepsAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value={B} />
          <textarea name="steps" rows={4} defaultValue={stepsText} className="input" placeholder={t('establishment.stepsPlaceholder')} />
          <p className="text-xs text-ink-faint">{t('establishment.availablePermissions', { keys: permsList })}</p>
          <div><button type="submit" className="btn-primary btn-sm btn">{t('establishment.saveSteps')}</button></div>
        </form>
      </Section>

      <Section title={t('establishment.posts')} hint={t('establishment.postsHint')}>
        <ul className="flex flex-col gap-1 text-sm">
          {((aptypes ?? []) as any[]).map(pt => (
            <li key={pt.id}>
              {pt.name}{' '}
              <span className="text-xs text-ink-faint">
                {label(pt.level)}{t('establishment.levelSuffix')}
                {pt.syncs_to ? t('establishment.syncsTo', { field: pt.syncs_to === 'dean' ? t('establishment.facultyDean') : t('establishment.headOfDepartment') }) : ''}
              </span>{' '}
              {!pt.is_active && <Pill>{t('common.inactive')}</Pill>}
            </li>
          ))}
        </ul>
        <form action={upsertAppointmentTypeAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder={t('establishment.postName')} className="input input-sm" />
          <select name="level" className="input input-sm">
            <option value="institution">{t('establishment.institution')}</option>
            <option value="faculty">{t('establishment.faculty')}</option>
            <option value="department">{t('establishment.departmentLevel')}</option>
            <option value="unit">{t('establishment.unitLevel')}</option>
          </select>
          <select name="syncs_to" className="input input-sm">
            <option value="">{t('establishment.noLinkedField')}</option>
            <option value="dean">{t('establishment.facultyDean')}</option>
            <option value="hod">{t('establishment.headOfDepartment')}</option>
          </select>
          <input name="sort" type="number" placeholder={t('establishment.order')} className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">{t('establishment.addPost')}</button>
        </form>
      </Section>
    </div>
  )
}