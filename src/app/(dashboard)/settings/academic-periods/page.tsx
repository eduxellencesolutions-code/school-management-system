'use client'
// FILE: src/app/(dashboard)/settings/academic-periods/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-xs font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const buildKINDS = (tx: (key: any) => string): { key: string; label: string; help: string }[] => ([
  { key: 'examination', label: tx('examinationPeriod'), help: tx('whenExaminationsAreHeld') },
  { key: 'result_submission', label: tx('resultSubmission'), help: tx('lecturersSubmitScoresInThis') },
  { key: 'result_review', label: tx('resultReview'), help: tx('departmentsAndFacultiesReviewSubmitted') },
  { key: 'result_approval', label: tx('resultApproval'), help: tx('registryAndTheFinalApproving') },
  { key: 'graduation', label: tx('graduationPeriod'), help: tx('graduationClearanceAndAwardDecisions') },
])
const pad = (n: number) => String(n).padStart(2, '0')
const toLocal = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString() : '-')

export default function AcademicPeriodsPage() {
  const tx = useTx('auto.dashboardSettingsAcademicPeriodsPage')
  const KINDS = buildKINDS(tx)
  const [supabase] = useState(() => createClient())
  const [terms, setTerms] = useState<Row[] | null>(null)
  const [edit, setEdit] = useState<Record<string, { opens: string; closes: string; label: string }>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_academic_periods')
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setTerms(data?.terms ?? [])
    setEdit({})
  }, [supabase])
  useEffect(() => { load() }, [load])

  async function run(fn: string, args: Row, ok: string) {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: ok }); await load()
  }

  if (!terms) return <p className="text-sm text-ink-muted">{msg ? msg.text : tx('loading')}</p>

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{tx('academicPeriods')}</h1>
        <p className="page-subtitle">{tx('setExaminationResultAndGraduation')}</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      {terms.length === 0 && <p className="text-sm text-ink-muted">{tx('noTermsExistYetCreate')} <Link href="/settings/academic" className="underline">{tx('academicCalendar')}</Link> {tx('pageFirst')}</p>}

      {terms.map((t) => {
        const locked = ['closed', 'archived'].includes(t.status)
        return (
          <section key={t.id} className="card p-5 flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">{t.session_name ? `${t.session_name} - ` : ''}{t.name} <span className="text-xs font-normal text-ink-muted">{t.status}</span></h2>
              <p className="text-xs text-ink-muted">{t.start_date ?? '?'} {tx('to')} {t.end_date ?? '?'}{locked ? ' - read-only' : ''}</p>
            </div>

            <div className="text-xs text-ink-muted">
              <p className="font-medium text-ink">{tx('registrationAndAddDropWindows')}</p>
              {(t.registration ?? []).length === 0 ? <p>{tx('noneSetConfigureThemIn')} <Link href="/registration/settings" className="underline">{tx('registrationSettings')}</Link>.</p> :
                (t.registration as Row[]).map((w) => <p key={w.id}>{tx('opens')} {fmt(w.opens_at)}{tx('closes2')} {fmt(w.closes_at)}{w.add_drop_closes_at ? `, add/drop closes ${fmt(w.add_drop_closes_at)}` : ''}</p>)}
            </div>

            {KINDS.map((k) => {
              const existing = (t.periods as Row[]).find((p) => p.kind === k.key)
              const key = `${t.id}:${k.key}`
              const e = edit[key] ?? { opens: toLocal(existing?.opens_at), closes: toLocal(existing?.closes_at), label: existing?.label ?? '' }
              const set = (patch: Partial<typeof e>) => setEdit({ ...edit, [key]: { ...e, ...patch } })
              return (
                <div key={k.key} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end border-t border-surface-100 pt-3">
                  <div className="md:col-span-1"><p className="text-sm font-medium text-ink">{k.label}</p><p className="text-xs text-ink-muted">{k.help}</p></div>
                  <label className="text-xs text-ink-muted">{tx('opens')}<input type="datetime-local" className={field} disabled={locked} value={e.opens} onChange={(ev) => set({ opens: ev.target.value })} /></label>
                  <label className="text-xs text-ink-muted">{tx('closes')}<input type="datetime-local" className={field} disabled={locked} value={e.closes} onChange={(ev) => set({ closes: ev.target.value })} /></label>
                  <label className="text-xs text-ink-muted">{tx('labelOptional')}<input className={field} disabled={locked} value={e.label} onChange={(ev) => set({ label: ev.target.value })} /></label>
                  <div className="flex gap-2">
                    <button className={btn} disabled={busy || locked || !e.opens || !e.closes} onClick={() => run('upsert_academic_period', {
                      p_term_id: t.id, p_kind: k.key, p_label: e.label, p_opens_at: new Date(e.opens).toISOString(), p_closes_at: new Date(e.closes).toISOString() }, 'Period saved.')}>{tx('save')}</button>
                    {existing && <button className={ghost} disabled={busy || locked} onClick={() => run('remove_academic_period', { p_id: existing.id }, 'Period removed.')}>{tx('remove')}</button>}
                  </div>
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
