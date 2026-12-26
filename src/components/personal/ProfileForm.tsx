import { savePersonalProfileAction } from '@/app/personal/actions'

const INSTITUTION_TYPES = [
  ['university', 'University'], ['polytechnic', 'Polytechnic'], ['college_of_education', 'College of Education'],
  ['monotechnic', 'Monotechnic'], ['institute', 'Institute'], ['other', 'Other'],
]
const EMPLOYMENT = [
  ['full_time', 'Full-time'], ['part_time', 'Part-time'], ['adjunct', 'Adjunct'], ['visiting', 'Visiting'], ['contract', 'Contract'], ['independent', 'Independent or private tutor at tertiary level'],
]
const LEVELS = [['undergraduate', 'Undergraduate'], ['pgd', 'Postgraduate diploma'], ['masters', "Master's"], ['mphil', 'MPhil'], ['phd', 'PhD'], ['other', 'Other']]

export default function ProfileForm({ kind, profile, back }: { kind: 'solo_lecturer' | 'student'; profile: Record<string, any> | null; back: string }) {
  const p = profile ?? {}
  const text = (name: string, label: string, ph?: string) => (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-ink-faint">{label}</label>
      <input name={name} defaultValue={p[name] ?? ''} placeholder={ph} className="input input-sm" />
    </div>
  )
  const select = (name: string, label: string, options: string[][]) => (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-ink-faint">{label}</label>
      <select name={name} defaultValue={p[name] ?? ''} className="input input-sm">
        <option value="">Not stated</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
  return (
    <form action={savePersonalProfileAction} className="card p-5 grid gap-3 md:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value={kind} />
      {kind === 'solo_lecturer' && text('title', 'Academic title', 'e.g. Dr, Prof, Mr')}
      {text('institution_name', kind === 'student' ? 'Institution' : 'Institution (optional)')}
      {select('institution_type', 'Institution type', INSTITUTION_TYPES)}
      {text('faculty', 'Faculty or school')}
      {text('department', 'Department')}
      {kind === 'solo_lecturer' && text('designation', 'Academic designation or rank', 'e.g. Lecturer I, Senior Lecturer')}
      {kind === 'solo_lecturer' && select('employment_type', 'Employment type', EMPLOYMENT)}
      {kind === 'student' && text('programme', 'Programme', 'e.g. BSc Computer Science')}
      {kind === 'student' && select('level_of_study', 'Level of study', LEVELS)}
      {text('phone', 'Phone')}
      <div className="md:col-span-2 text-xs text-ink-faint">
        Country: {p.country_code ?? 'not set'}. Your billing country sets your payment currency. Status: {p.verification_status ?? 'unverified'}.
        {kind === 'solo_lecturer' ? ' This is an independent personal workspace. It is not an officially authorised institutional result-processing account.' : ''}
      </div>
      <div className="md:col-span-2"><button type="submit" className="btn-primary btn-sm btn">Save</button></div>
    </form>
  )
}