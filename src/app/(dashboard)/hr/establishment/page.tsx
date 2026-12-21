import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Section, Pill, HrNav, label } from '@/components/hr/ui'
import {
  seedStructureAction, seedAppointmentTypesAction, upsertCategoryAction, upsertGradeAction, upsertDesignationAction,
  upsertUnitAction, upsertRuleAction, setStepsAction, upsertAppointmentTypeAction,
} from '../actions'

export const dynamic = 'force-dynamic'

const CATEGORY_KINDS = ['academic', 'non_academic', 'technical', 'administrative', 'professional', 'research', 'clinical', 'other']

function Deactivate({ action, fields, back }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; back: string }) {
  return (
    <form action={action} className="inline">
      <input type="hidden" name="back" value={back} />
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="active" value="false" />
      <button type="submit" className="text-xs text-red-600 hover:underline">Deactivate</button>
    </form>
  )
}

export default async function EstablishmentPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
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

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div>
        <h1 className="page-title">Staff establishment and career structure</h1>
        <p className="page-subtitle">Define your own categories, ranks, grades, designations, units, promotion rules and approval steps. Nothing here is fixed.</p>
      </div>
      <HrNav current="establishment" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />

      <Section title="Quick start" hint="Optional. Adds a common academic ladder (Graduate Assistant to Professor) and a non-academic category that you can edit freely.">
        <div className="flex flex-wrap gap-2">
          <form action={seedStructureAction}><input type="hidden" name="back" value={B} /><button type="submit" className="btn-secondary btn-sm btn">Start from the common academic ladder</button></form>
          <form action={seedAppointmentTypesAction}><input type="hidden" name="back" value={B} /><button type="submit" className="btn-secondary btn-sm btn">Add common leadership posts</button></form>
        </div>
      </Section>

      <Section title="Staff categories" hint="For example academic, administrative, technical, professional, research or clinical.">
        <ul className="flex flex-col gap-1 text-sm">
          {categories.map((x: any) => (
            <li key={x.id} className="flex items-center justify-between">
              <span>{x.name} <span className="text-xs text-ink-faint">{label(x.kind)}</span> {!x.is_active && <Pill>Inactive</Pill>}</span>
              {x.is_active && <Deactivate action={upsertCategoryAction} back={B} fields={{ id: x.id, name: x.name, kind: x.kind, sort: String(x.sort_order) }} />}
            </li>
          ))}
        </ul>
        <form action={upsertCategoryAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder="Category name" className="input input-sm" />
          <select name="kind" className="input input-sm">{CATEGORY_KINDS.map(k => <option key={k} value={k}>{label(k)}</option>)}</select>
          <button type="submit" className="btn-primary btn-sm btn">Add category</button>
        </form>
      </Section>

      <Section title="Ranks, grades and cadres" hint="Order each category from lowest to highest. A higher order number is a higher grade.">
        {categories.map((cat: any) => (
          <div key={cat.id}>
            <p className="text-xs font-medium text-ink-muted mb-1">{cat.name}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {grades.filter((g: any) => g.category_id === cat.id).map((g: any) => (
                <li key={g.id} className="flex items-center justify-between">
                  <span>{g.sequence}. {g.name} <span className="text-xs text-ink-faint">{label(g.kind)}{g.steps ? `, ${g.steps} steps` : ''}</span> {!g.is_active && <Pill>Inactive</Pill>}</span>
                  {g.is_active && <Deactivate action={upsertGradeAction} back={B} fields={{ id: g.id, category_id: g.category_id, name: g.name, kind: g.kind, sequence: String(g.sequence), steps: g.steps ? String(g.steps) : '' }} />}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <form action={upsertGradeAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="category_id" required className="input input-sm"><option value="">Category</option>{categories.filter((x: any) => x.is_active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input name="name" required placeholder="Rank or grade name" className="input input-sm" />
          <select name="kind" className="input input-sm"><option value="academic_rank">Academic rank</option><option value="grade">Grade</option><option value="cadre">Cadre</option></select>
          <input name="sequence" type="number" placeholder="Order" className="input input-sm w-20" />
          <input name="steps" type="number" placeholder="Steps" className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">Add</button>
        </form>
      </Section>

      <Section title="Designations and job titles">
        <ul className="flex flex-col gap-1 text-sm">
          {designations.map((d: any) => (
            <li key={d.id} className="flex items-center justify-between">
              <span>{d.name} {d.category_id ? <span className="text-xs text-ink-faint">{String(catName.get(d.category_id) ?? '')}</span> : null} {!d.is_active && <Pill>Inactive</Pill>}</span>
              {d.is_active && <Deactivate action={upsertDesignationAction} back={B} fields={{ id: d.id, name: d.name, category_id: d.category_id ?? '' }} />}
            </li>
          ))}
        </ul>
        <form action={upsertDesignationAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder="e.g. Librarian, Accountant, Systems Analyst" className="input input-sm" />
          <select name="category_id" className="input input-sm"><option value="">Any category</option>{categories.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <button type="submit" className="btn-primary btn-sm btn">Add designation</button>
        </form>
      </Section>

      <Section title="Units and offices" hint="Non-academic groupings such as Registry, Bursary, Library, Student Affairs, ICT or Health Services. Also used to group the student directory.">
        <ul className="flex flex-col gap-1 text-sm">
          {units.map((u: any) => (
            <li key={u.id} className="flex items-center justify-between">
              <span>{u.name} <span className="text-xs text-ink-faint">{label(u.kind)}</span> {!u.is_active && <Pill>Inactive</Pill>}</span>
              {u.is_active && <Deactivate action={upsertUnitAction} back={B} fields={{ id: u.id, name: u.name, kind: u.kind, sort: String(u.sort_order) }} />}
            </li>
          ))}
        </ul>
        <form action={upsertUnitAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder="Unit name" className="input input-sm" />
          <input name="kind" placeholder="Kind (e.g. library)" className="input input-sm" />
          <input name="sort" type="number" placeholder="Order" className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">Add unit</button>
        </form>
      </Section>

      <Section title="Progression rules" hint="Optional guidance for HR. A rule never promotes anyone: it shows eligibility, and the approval steps decide.">
        <ul className="flex flex-col gap-1 text-sm">
          {rules.map((r: any) => (
            <li key={r.id}>{r.from} to {r.to}: at least {r.min_years} year(s) in grade
              {(r.required_documents ?? []).length > 0 ? `, documents: ${(r.required_documents ?? []).join(', ')}` : ''}
              {(r.requirements ?? []).length > 0 ? `, to confirm: ${(r.requirements ?? []).join(', ')}` : ''}</li>
          ))}
          {rules.length === 0 && <li className="text-ink-faint">No rules yet.</li>}
        </ul>
        <form action={upsertRuleAction} className="grid gap-2 md:grid-cols-3 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="from_grade" required className="input input-sm"><option value="">From grade</option>{grades.filter((g: any) => g.is_active).map((g: any) => <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>)}</select>
          <select name="to_grade" required className="input input-sm"><option value="">To grade</option>{grades.filter((g: any) => g.is_active).map((g: any) => <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>)}</select>
          <input name="min_years" type="number" step="0.5" min="0" placeholder="Minimum years in grade" className="input input-sm" />
          <input name="documents" placeholder="Required documents (comma separated)" className="input input-sm md:col-span-2" />
          <input name="requirements" placeholder="Requirements to confirm (comma separated)" className="input input-sm md:col-span-3" />
          <input name="notes" placeholder="Notes" className="input input-sm md:col-span-2" />
          <button type="submit" className="btn-primary btn-sm btn">Save rule</button>
        </form>
      </Section>

      <Section title="Promotion approval steps" hint="One step per line as: Step name | permission key. For example: Faculty review | staff.promotion.recommend. If you leave this empty, a single Final approval step is used.">
        <form action={setStepsAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value={B} />
          <textarea name="steps" rows={4} defaultValue={stepsText} className="input" placeholder={'HR review | staff.career.manage\nAppointments and Promotions Committee | staff.promotion.approve'} />
          <p className="text-xs text-ink-faint">Available permission keys: {((perms ?? []) as any[]).filter(p => String(p.key).startsWith('staff.') || String(p.key).startsWith('academic.')).map(p => p.key).join(', ')}</p>
          <div><button type="submit" className="btn-primary btn-sm btn">Save steps</button></div>
        </form>
      </Section>

      <Section title="Leadership and administrative posts" hint="Posts such as Vice-Chancellor, Registrar, Dean or Head of Department. A post is separate from a person's rank.">
        <ul className="flex flex-col gap-1 text-sm">
          {((aptypes ?? []) as any[]).map(t => (
            <li key={t.id}>{t.name} <span className="text-xs text-ink-faint">{label(t.level)} level{t.syncs_to ? `, keeps the ${t.syncs_to === 'dean' ? 'Dean' : 'Head of Department'} field up to date` : ''}</span> {!t.is_active && <Pill>Inactive</Pill>}</li>
          ))}
        </ul>
        <form action={upsertAppointmentTypeAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder="Post name" className="input input-sm" />
          <select name="level" className="input input-sm"><option value="institution">Institution</option><option value="faculty">Faculty</option><option value="department">Department</option><option value="unit">Unit</option></select>
          <select name="syncs_to" className="input input-sm"><option value="">No linked field</option><option value="dean">Faculty Dean</option><option value="hod">Head of Department</option></select>
          <input name="sort" type="number" placeholder="Order" className="input input-sm w-20" />
          <button type="submit" className="btn-primary btn-sm btn">Add post</button>
        </form>
      </Section>
    </div>
  )
}