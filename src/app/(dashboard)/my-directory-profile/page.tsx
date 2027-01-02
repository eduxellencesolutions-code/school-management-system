'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm w-full'

export default function MyDirectoryProfilePage() {
  const tx = useTx('auto.dashboardMyDirectoryProfilePage')
  const db = useMemo(() => createClient() as any, [])
  const [d, setD] = useState<Row | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [subject, setSubject] = useState('')
  const [details, setDetails] = useState('')
  const load = useCallback(async () => {
    const { data, error: e } = await db.rpc('school_staff_my_profile')
    if (e) setError(e.message)
    else { setD(data as Row); setError(null) }
  }, [db])
  useEffect(() => { void load() }, [load])
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!d) return <p className="text-sm text-ink-muted">{tx('loading')}</p>
  const p: Row | null = d.profile
  return (
    <div className="flex flex-col gap-5 max-w-2xl">
      <div><h1 className="page-title mb-1">{tx('myDirectoryProfile')}</h1><p className="page-subtitle">{tx('seeHowYouAppearOn')}</p></div>
      {p ? (
        <div className="card p-4 flex flex-col gap-2 text-sm">
          <p><strong>{p.name}</strong> - {p.designation}</p>
          <p className="text-ink-muted">{tx('status')} {p.status}{tx('visibleTo')} {p.visibility === 'public' ? 'everyone' : p.visibility === 'stakeholders' ? 'the signed-in school community' : 'school staff only'}{tx('photograph')} {p.has_photo ? 'yes' : 'none'}.</p>
          <p className="text-ink-muted">{tx('shownContactEmail')} {p.email_visibility === 'private' ? 'not shown' : p.email_visibility}{tx('telephone')} {p.phone_visibility === 'private' ? 'not shown' : p.phone_visibility}.</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!p.restricted} onChange={async (e) => { const { error: er } = await db.rpc('school_staff_my_restrict', { p_restricted: e.target.checked }); if (er) toast.error(er.message); else { toast.success(e.target.checked ? tx('yourProfileIsHidden') : tx('yourProfileCanBeShown')); void load() } }} /> {tx('hideMyProfileFromThe')}</label>
        </div>
      ) : <p className="text-sm text-ink-muted">{tx('youDoNotHaveA')}</p>}
      <form className="card p-4 flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); const { error: er } = await db.rpc('school_staff_request_correction', { p_subject: subject, p_details: details }); if (er) toast.error(er.message); else { toast.success(tx('sentToTheSchool')); setSubject(''); setDetails(''); void load() } }}>
        <h2 className="font-semibold text-ink">{tx('askForACorrectionOr')}</h2>
        <input className={input} required placeholder={tx('whatShouldChange')} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} />
        <textarea className={input} rows={3} placeholder={tx('detailsOptional')} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
        <button type="submit" className="btn-primary btn self-start">{tx('sendRequest')}</button>
      </form>
      {(d.requests ?? []).length > 0 && <ul className="text-sm flex flex-col gap-1">{(d.requests as Row[]).map((r) => <li key={r.id}>{r.subject} - {r.status}{r.note ? ` (${r.note})` : ''}</li>)}</ul>}
    </div>
  )
}