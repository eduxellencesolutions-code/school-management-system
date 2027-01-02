import { getTranslations } from 'next-intl/server'
import { savePersonalProfileAction } from '@/app/personal/actions'

const INSTITUTION_TYPES = [
  ['university', 'university'], ['polytechnic', 'polytechnic'], ['college_of_education', 'college_of_education'],
  ['monotechnic', 'monotechnic'], ['institute', 'institute'], ['other', 'other'],
] as const
const EMPLOYMENT = [
  ['full_time', 'full_time'], ['part_time', 'part_time'], ['adjunct', 'adjunct'], ['visiting', 'visiting'], ['contract', 'contract'], ['independent', 'independent'],
] as const
const LEVELS = [
  ['undergraduate', 'undergraduate'], ['pgd', 'pgd'], ['masters', 'masters'], ['mphil', 'mphil'], ['phd', 'phd'], ['other', 'other'],
] as const

export default async function ProfileForm({ kind, profile, back }: { kind: 'solo_lecturer' | 'student'; profile: Record<string, any> | null; back: string }) {
  const t = await getTranslations('profileForm')
  const p = profile ?? {}

  const textField = (name: string, label: string, ph?: string) => (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-ink-faint">{label}</label>
      <input name={name} defaultValue={p[name] ?? ''} placeholder={ph} className="input input-sm" />
    </div>
  )
  const selectField = (name: string, label: string, options: readonly (readonly [string, string])[], group: 'institutionTypes' | 'employment' | 'levels') => (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-ink-faint">{label}</label>
      <select name={name} defaultValue={p[name] ?? ''} className="input input-sm">
        <option value="">{t('notStated')}</option>
        {options.map(([v, k]) => <option key={v} value={v}>{t(`${group}.${k}` as any)}</option>)}
      </select>
    </div>
  )

  return (
    <form action={savePersonalProfileAction} className="card p-5 grid gap-3 md:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value={kind} />
      {kind === 'solo_lecturer' && textField('title', t('fields.title'), t('fields.titlePh'))}
      {textField('institution_name', kind === 'student' ? t('fields.institution_name') : t('fields.institution_nameOptional'))}
      {selectField('institution_type', t('fields.institution_type'), INSTITUTION_TYPES, 'institutionTypes')}
      {textField('faculty', t('fields.faculty'))}
      {textField('department', t('fields.department'))}
      {kind === 'solo_lecturer' && textField('designation', t('fields.designation'), t('fields.designationPh'))}
      {kind === 'solo_lecturer' && selectField('employment_type', t('fields.employment_type'), EMPLOYMENT, 'employment')}
      {kind === 'student' && textField('programme', t('fields.programme'), t('fields.programmePh'))}
      {kind === 'student' && selectField('level_of_study', t('fields.level_of_study'), LEVELS, 'levels')}
      {textField('phone', t('fields.phone'))}
      <div className="md:col-span-2 text-xs text-ink-faint">
        {t('statusLine', { country: p.country_code ?? t('countryNotSet'), status: p.verification_status ?? t('verificationUnverified') })}
        {kind === 'solo_lecturer' ? ` ${t('soloDisclaimer')}` : ''}
      </div>
      <div className="md:col-span-2"><button type="submit" className="btn-primary btn-sm btn">{t('save')}</button></div>
    </form>
  )
}