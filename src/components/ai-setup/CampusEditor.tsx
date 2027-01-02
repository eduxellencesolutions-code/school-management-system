'use client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>

const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn2 = 'rounded border border-surface-200 text-sm px-3 py-1.5 disabled:opacity-60'
const s = (v: any) => (v === undefined || v === null ? '' : String(v))
const o = (v: any) => { const t = String(v ?? '').trim(); return t === '' ? undefined : t }

export const POLICY_ROWS: { key: string; label: string; shared: string; campus: string }[] = [
  { key: 'calendar', label: 'Academic calendar', shared: 'One calendar for all campuses', campus: 'Each campus has its own calendar' },
  { key: 'grading', label: 'Grading and assessment', shared: 'Same for all campuses', campus: 'Each campus decides' },
  { key: 'curriculum', label: 'Subjects, programmes and curricula', shared: 'Shared by all campuses', campus: 'Different at each campus' },
  { key: 'admissions', label: 'Admissions and enrolment', shared: 'Managed centrally', campus: 'Managed by each campus' },
  { key: 'fees', label: 'Fees', shared: 'Managed centrally', campus: 'Set by each campus' },
]

export function campusToDraft(p: Row): Row {
  return {
    mode: p.mode === 'multi' ? 'multi' : 'single',
    campuses: (p.campuses ?? []).map((c: Row) => ({ name: s(c.name), code: s(c.code), city: s(c.city), country: s(c.country), address: s(c.address), phone: s(c.phone), email: s(c.email), is_main: !!c.is_main })),
    policies: Object.fromEntries(POLICY_ROWS.map((r) => [r.key, s(p.policies?.[r.key])])),
    transfers: p.transfers === true ? 'yes' : p.transfers === false ? 'no' : '',
  }
}

export function campusPrep(d: Row): Row {
  const multi = d.mode === 'multi'
  const policies: Row = {}
  if (multi) for (const r of POLICY_ROWS) if (d.policies?.[r.key]) policies[r.key] = d.policies[r.key]
  return {
    mode: d.mode,
    campuses: (d.campuses ?? [])
      .filter((c: Row) => String(c.name).trim())
      .slice(0, multi ? 30 : 1)
      .map((c: Row) => ({ name: String(c.name).trim(), code: o(c.code)?.toUpperCase(), city: o(c.city), country: o(c.country), address: o(c.address), phone: o(c.phone), email: o(c.email), is_main: c.is_main ? true : undefined })),
    policies,
    transfers: multi ? (d.transfers === 'yes' ? true : d.transfers === 'no' ? false : undefined) : undefined,
  }
}

export function CampusSummary({ c }: { c?: Row }) {
  const tx = useTx('auto.componentsAiSetupCampusEditor')
  if (!c?.mode) return null
  const items: Row[] = c.items ?? []
  return (
    <div>
      <p><span className="font-medium">{tx('campuses')}</span> {c.mode === 'multi' ? 'multiple campuses' : 'one campus'}</p>
      {items.map((i, k) => (
        <p key={k} className="text-xs text-ink-muted">{i.name}{i.code ? ` (${i.code})` : ''}{i.city ? `, ${i.city}` : ''}{i.is_main ? ' - main' : ''}</p>
      ))}
    </div>
  )
}

export default function CampusEditor({ d, lock, onChange }: { d: Row; lock: boolean; onChange: (v: Row) => void }) {
  const tx = useTx('auto.componentsAiSetupCampusEditor')
  const multi = d.mode === 'multi'
  const set = (patch: Row) => onChange({ ...d, ...patch })
  const upd = (i: number, patch: Row) => set({ campuses: d.campuses.map((c: Row, j: number) => (j === i ? { ...c, ...patch } : c)) })
  const setMain = (i: number) => set({ campuses: d.campuses.map((c: Row, j: number) => ({ ...c, is_main: j === i })) })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="radio" disabled={lock} checked={!multi} onChange={() => set({ mode: 'single' })} /> {tx('oneCampus')}</label>
        <label className="flex items-center gap-2"><input type="radio" disabled={lock} checked={multi} onChange={() => set({ mode: 'multi', campuses: d.campuses.length >= 2 ? d.campuses : [...d.campuses, ...Array.from({ length: 2 - d.campuses.length }, () => ({ name: '', code: '', city: '', country: '', address: '', phone: '', email: '', is_main: false }))] })} /> {tx('multipleCampuses')}</label>
      </div>
      {multi && (
        <>
          {d.campuses.map((c: Row, i: number) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
              <label className="text-xs text-ink-muted md:col-span-2">{tx('campusName')}<input className={field} disabled={lock} value={c.name} onChange={(e) => upd(i, { name: e.target.value })} /></label>
              <label className="text-xs text-ink-muted">{tx('shortCode')}<input className={field} disabled={lock} maxLength={12} value={c.code} onChange={(e) => upd(i, { code: e.target.value })} /></label>
              <label className="text-xs text-ink-muted">{tx('townOrCity')}<input className={field} disabled={lock} value={c.city} onChange={(e) => upd(i, { city: e.target.value })} /></label>
              <label className="flex items-center gap-2 text-xs text-ink-muted"><input type="radio" name="campus-main" disabled={lock} checked={!!c.is_main} onChange={() => setMain(i)} /> {tx('mainCampus')}</label>
              <button type="button" className={btn2} disabled={lock || d.campuses.length <= 2} onClick={() => set({ campuses: d.campuses.filter((_: Row, j: number) => j !== i) })}>{tx('remove')}</button>
            </div>
          ))}
          <div><button type="button" className={btn2} disabled={lock || d.campuses.length >= 30} onClick={() => set({ campuses: [...d.campuses, { name: '', code: '', city: '', country: '', address: '', phone: '', email: '', is_main: false }] })}>{tx('addCampus')}</button></div>
          <p className="text-xs text-ink-muted">{tx('addressesPhoneNumbersAndEmails')}</p>
          <div className="grid md:grid-cols-2 gap-2">
            {POLICY_ROWS.map((r) => (
              <label key={r.key} className="text-xs text-ink-muted">{tx(`policyLabel_${r.key}`)}
                <select className={field} disabled={lock} value={d.policies?.[r.key] ?? ''} onChange={(e) => set({ policies: { ...d.policies, [r.key]: e.target.value } })}>
                  <option value="">{tx('notDecidedYet')}</option>
                  <option value="shared">{tx(`policyShared_${r.key}`)}</option>
                  <option value="campus">{tx(`policyCampus_${r.key}`)}</option>
                </select>
              </label>
            ))}
            <label className="text-xs text-ink-muted">{tx('studentTransfersBetweenCampuses')}
              <select className={field} disabled={lock} value={d.transfers} onChange={(e) => set({ transfers: e.target.value })}>
                <option value="">{tx('notDecidedYet')}</option>
                <option value="yes">{tx('allowed')}</option>
                <option value="no">{tx('notAllowed')}</option>
              </select>
            </label>
          </div>
        </>
      )}
    </div>
  )
}