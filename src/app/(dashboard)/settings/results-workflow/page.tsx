'use client'
// Results workflow settings for K12 schools. The rules themselves are enforced in the database; this page only calls it.
import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const CAPS = ['approver', 'publisher', 'oversight'] as const
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'

export default function ResultsWorkflowSettingsPage() {
  const t = useTranslations('resultsWorkflowSettings')
  const supabase = useMemo(() => createClient() as any, [])
  const [loading, setLoading] = useState(true)
  const [me, setMe] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [settings, setSettings] = useState<Row | null>(null)
  const [people, setPeople] = useState<Row[]>([])
  const [designations, setDesignations] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [separate, setSeparate] = useState(false)
  const [days, setDays] = useState(30)
  const [auto, setAuto] = useState(false)
  const [userId, setUserId] = useState('')
  const [cap, setCap] = useState<string>('approver')
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser()
    const uid = auth?.user?.id
    if (!uid) { setLoading(false); return }
    setMe(uid)
    const { data: prof } = await supabase.from('users').select('organization_id, role').eq('id', uid).single()
    setIsAdmin(prof?.role === 'admin' || prof?.role === 'school_admin')
    if (!prof?.organization_id) { setLoading(false); return }
    const [s, d, u] = await Promise.all([
      supabase.from('result_workflow_settings').select('*').eq('organization_id', prof.organization_id).maybeSingle(),
      supabase.from('result_role_designations').select('id, user_id, capacity, note, assigned_at').eq('organization_id', prof.organization_id).is('revoked_at', null),
      supabase.from('users').select('id, name, role').eq('organization_id', prof.organization_id).order('name'),
    ])
    const row = (s.data as Row | null) ?? null
    setSettings(row)
    setSeparate(!!row?.require_separate_publisher)
    setDays(Number(row?.code_expiry_days ?? 30))
    setAuto(!!row?.auto_notify_parents)
    setDesignations((d.data as Row[]) ?? [])
    setPeople((u.data as Row[]) ?? [])
    setLoading(false)
  }, [supabase])
  useEffect(() => { void load() }, [load])

  async function call(fn: string, args: Record<string, unknown>, okKey = 'saved') {
    setBusy(true)
    const { data, error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { toast.error(error.message); return false }
    if (data && data.ok === false) { toast.error(t('failed')); return false }
    toast.success(t(okKey))
    await load()
    return true
  }

  if (loading) return <p className="text-sm text-ink-muted">{t('loading')}</p>
  if (!isAdmin) return <p className="text-sm text-ink-muted">{t('notAdmin')}</p>

  const enabled = !!settings?.v2_enabled
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? id
  const hasApprover = people.some((p) => p.role === 'principal') || designations.some((d) => d.capacity === 'approver')

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      <section className="card p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-ink">{t('statusTitle')}</h2>
          <span className={`text-xs px-2 py-0.5 rounded-full ${enabled ? 'bg-green-100 text-green-800' : 'bg-surface-100 text-ink-muted'}`}>{enabled ? t('on') : t('off')}</span>
        </div>
        <p className="text-sm text-ink-muted">{enabled ? t('enabledNote') : t('disabledNote')}</p>
        <label className="text-sm text-ink flex items-center gap-2">
          <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} /> {t('separate')}
        </label>
        {!hasApprover && <p className="text-sm text-amber-700">{t('noApproverWarn')}</p>}
        <div className="flex gap-2 flex-wrap">
          {!enabled ? (
            <button className="btn-primary btn-sm btn" disabled={busy}
              onClick={() => void call('rw_enable_for_school', { p_enable: true, p_require_separate_publisher: separate })}>{t('enable')}</button>
          ) : (
            <>
              <button className="btn-secondary btn-sm btn" disabled={busy}
                onClick={() => void call('rw_enable_for_school', { p_enable: true, p_require_separate_publisher: separate })}>{t('save')}</button>
              <button className="btn-sm btn text-red-600" disabled={busy}
                onClick={() => { if (window.confirm(t('confirmDisable'))) void call('rw_enable_for_school', { p_enable: false, p_require_separate_publisher: separate }) }}>{t('disable')}</button>
            </>
          )}
        </div>
      </section>

      {enabled && (
        <>
          <section className="card p-5 flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-ink">{t('designationsTitle')}</h2>
            <p className="text-xs text-ink-muted">{t('designationsHelp')}</p>
            {designations.length === 0 && <p className="text-sm text-ink-muted">{t('none')}</p>}
            <ul className="flex flex-col gap-1">
              {designations.map((d) => (
                <li key={d.id} className="text-sm flex items-center justify-between gap-2">
                  <span>{nameOf(d.user_id)} · <span className="text-ink-muted">{t(`cap.${d.capacity}`)}</span>{d.note ? ` · ${d.note}` : ''}</span>
                  <button className="text-red-600 hover:underline text-xs" disabled={busy}
                    onClick={() => void call('rw_revoke_designation', { p_user: d.user_id, p_capacity: d.capacity }, 'revoked')}>{t('revoke')}</button>
                </li>
              ))}
            </ul>
            <div className="grid gap-2 md:grid-cols-4 items-end">
              <select className={field} value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">{t('choose')}</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
              </select>
              <select className={field} value={cap} onChange={(e) => setCap(e.target.value)}>
                {CAPS.map((c) => <option key={c} value={c}>{t(`cap.${c}`)}</option>)}
              </select>
              <input className={field} placeholder={t('note')} value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn-primary btn-sm btn" disabled={busy || !userId}
                onClick={async () => { if (await call('rw_designate', { p_user: userId, p_capacity: cap, p_note: note || null }, 'designated')) { setNote(''); setUserId('') } }}>{t('add')}</button>
            </div>
            {me && !designations.some((d) => d.user_id === me && d.capacity === 'approver') && (
              <div>
                <button className="btn-secondary btn-sm btn" disabled={busy}
                  onClick={() => void call('rw_designate', { p_user: me, p_capacity: 'approver', p_note: t('selfNote') }, 'designated')}>{t('makeMeApprover')}</button>
                <p className="text-xs text-ink-muted mt-1">{t('selfHelp')}</p>
              </div>
            )}
          </section>

          <section className="card p-5 flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-ink">{t('parentsTitle')}</h2>
            <label className="text-xs font-medium text-ink-muted max-w-xs">{t('codeDays')}
              <input type="number" min={1} max={365} className={field} value={days} onChange={(e) => setDays(Number(e.target.value))} />
            </label>
            <label className="text-sm text-ink flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              <span>{t('autoNotify')}<span className="block text-xs text-ink-muted">{t('autoNotifyHelp')}</span></span>
            </label>
            <div>
              <button className="btn-primary btn-sm btn" disabled={busy}
                onClick={() => void call('rw_update_settings', { p_code_expiry_days: days, p_auto_notify: auto })}>{t('save')}</button>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
