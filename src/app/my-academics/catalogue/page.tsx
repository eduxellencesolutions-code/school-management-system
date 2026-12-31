import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import ImportPanel from '@/components/personal/ImportPanel'
import { saveCatalogueAction, deleteCatalogueAction, copyCoursesAction, addFromCatalogueAction } from '../catalogue-actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function CataloguePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsCataloguePage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: cat } = await c.from('personal_student_catalogue').select('*').order('code')
  const { data: terms } = await c.from('personal_student_terms').select('id, session_name, name').order('session_name')
  const { data: g } = await c.rpc('personal_student_guidance')
  const courses = (cat ?? []) as any[]
  const termList = (terms ?? []) as any[]
  const alerts = (((g as any)?.alerts) ?? []) as { type: string; severity: string; message: string }[]
  const B = '/my-academics/catalogue'
  const form = (k?: any) => (
    <form action={saveCatalogueAction} className="grid gap-2 md:grid-cols-6 items-end">
      <input type="hidden" name="back" value={B} />{k && <input type="hidden" name="id" value={k.id} />}
      <input name="code" required defaultValue={k?.code ?? ''} placeholder={tx('code')} className="input input-sm" />
      <input name="title" defaultValue={k?.title ?? ''} placeholder={tx('title')} className="input input-sm md:col-span-2" />
      <input name="credit_unit" required type="number" step="0.5" min="0.5" defaultValue={k?.credit_unit ?? 3} className="input input-sm" title={tx('creditUnits')} />
      <input name="level" defaultValue={k?.level ?? ''} placeholder={tx('level')} className="input input-sm" />
      <input name="semester_no" type="number" min="1" max="6" defaultValue={k?.semester_no ?? ''} placeholder={tx('semester')} className="input input-sm" />
      <select name="category" defaultValue={k?.category ?? 'compulsory'} className="input input-sm"><option value="compulsory">{tx('compulsory')}</option><option value="elective">{tx('elective')}</option><option value="other">{tx('other')}</option></select>
      <input name="prerequisites" defaultValue={(k?.prerequisites ?? []).join(', ')} placeholder={tx('prerequisitesEGMth101Phy101')} className="input input-sm md:col-span-3" />
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="required" defaultChecked={k?.is_required} /> {tx('requiredForMyDegree')}</label>
      <button type="submit" className="btn-primary btn-sm btn">{k ? tx('save') : tx('addCourse')}</button>
    </form>
  )
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div><h1 className="page-title">{tx('courseCatalogueAndGuidance')}</h1><p className="page-subtitle">{tx('yourOwnListOfThe')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title={`Guidance (${alerts.length})`} hint="Based on the records you entered. It is not an official institutional decision.">
        {alerts.length === 0 ? <p className="text-sm text-ink-faint">{tx('nothingNeedsAttentionRightNow')}</p> : (
          <ul className="flex flex-col gap-1 text-sm">{alerts.map((a, i) => <li key={i} className="flex items-start gap-2"><Pill tone={a.severity === 'warning' ? 'amber' : 'gray'}>{a.severity === 'warning' ? tx('check') : tx('note')}</Pill><span>{a.message}</span></li>)}</ul>
        )}
      </Section>

      <Section title={tx('yourCatalogue')} hint="Add courses one by one or import a spreadsheet. Separate prerequisites with commas.">
        <div className="flex flex-col gap-2">
          {courses.map(k => (
            <details key={k.id} className="border border-surface-200 rounded p-3">
              <summary className="cursor-pointer text-sm"><strong>{k.code}</strong> {k.title ?? ''} <span className="text-xs text-ink-faint">{k.credit_unit} {tx('unitS')} {k.category}{(k.prerequisites ?? []).length ? ` \u00b7 needs ${(k.prerequisites as string[]).join(', ')}` : ''}</span> {k.is_required && <Pill tone="blue">{tx('required')}</Pill>}</summary>
              <div className="mt-3 flex flex-col gap-2">{form(k)}<form action={deleteCatalogueAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={k.id} /><button type="submit" className="text-xs text-red-600 hover:underline">{tx('removeFromCatalogue')}</button></form></div>
            </details>
          ))}
          {courses.length === 0 && <p className="text-sm text-ink-faint">{tx('yourCatalogueIsEmpty')}</p>}
        </div>
        <div className="border-t border-surface-100 pt-3">{form()}</div>
      </Section>

      <Section title={tx('importCatalogueFromASpreadsheet')} hint="Choose an Excel or CSV file, or paste rows. Columns: code, title, credit units, level, semester, category, prerequisites, required (yes or no). Preview shows what would change without saving.">
        <ImportPanel kind="catalogue" placeholder={'code,title,credit_unit,level,semester,category,prerequisites,required\nMTH201,Calculus II,3,200,1,compulsory,MTH101,yes'} />
      </Section>

      <Section title={tx('fillASemesterQuickly')}>
        {termList.length === 0 ? <p className="text-sm text-ink-faint">{tx('addASemesterFirst')}</p> : (
          <div className="grid gap-4 md:grid-cols-2">
            <form action={addFromCatalogueAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} />
              <p className="text-xs font-medium text-ink-muted">{tx('addCatalogueCoursesToA')}</p>
              <select name="term_id" required className="input input-sm"><option value="">{tx('semester')}</option>{termList.map(t => <option key={t.id} value={t.id}>{t.session_name} {t.name}</option>)}</select>
              <div className="max-h-32 overflow-y-auto border border-surface-200 rounded p-2 flex flex-col gap-1">{courses.map(k => <label key={k.id} className="text-xs flex items-center gap-1"><input type="checkbox" name="codes" value={k.code} /> {k.code} {k.title ?? ''}</label>)}</div>
              <div><button type="submit" className="btn-secondary btn-sm btn">{tx('addSelected')}</button></div>
            </form>
            <form action={copyCoursesAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} />
              <p className="text-xs font-medium text-ink-muted">{tx('copyCoursesFromOneSemester')}</p>
              <select name="from_term" required className="input input-sm"><option value="">{tx('copyFrom')}</option>{termList.map(t => <option key={t.id} value={t.id}>{t.session_name} {t.name}</option>)}</select>
              <select name="to_term" required className="input input-sm"><option value="">{tx('copyInto')}</option>{termList.map(t => <option key={t.id} value={t.id}>{t.session_name} {t.name}</option>)}</select>
              <div><button type="submit" className="btn-secondary btn-sm btn">{tx('copyCourses')}</button></div>
            </form>
          </div>
        )}
      </Section>
    </div>
  )
}