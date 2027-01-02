'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface Course { id: string; code: string; title: string; is_active: boolean }
interface Offering { id: string; code: string | null; name: string; course_id: string | null; offering_kind: string; group_name: string }
interface Equiv { id: string; from_course_id: string; to_course_id: string; relation: string; reason: string; revoked_at: string | null }
interface RawGroup { name: string; type: string }
interface RawOffering { id: string; code: string | null; name: string; course_id: string | null; offering_kind: string; group: RawGroup | RawGroup[] | null }
interface ReasonTarget { action: 'retire' | 'revoke'; id: string; label: string }

const RELATIONS = ['same', 'replaced_by', 'merged_into', 'split_into', 'substitute_for']
const KINDS = ['regular', 'resit', 'reassessment', 'repeat']

export default function CourseCataloguePage() {
  const t = useTranslations('tcat')
  const supabase = useMemo(() => createClient(), [])
  const [courses, setCourses] = useState<Course[]>([])
  const [offerings, setOfferings] = useState<Offering[]>([])
  const [equivs, setEquivs] = useState<Equiv[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [links, setLinks] = useState<Record<string, { course: string; kind: string }>>({})
  const [eq, setEq] = useState({ from: '', to: '', relation: 'same', reason: '' })
  const [reason, setReason] = useState<ReasonTarget | null>(null)
  const [reasonText, setReasonText] = useState('')

  const rel = (r: string) => (t.has(`relation.${r}`) ? t(`relation.${r}`) : r.replace(/_/g, ' '))
  const kindName = (k: string) => (t.has(`kind.${k}`) ? t(`kind.${k}`) : k)
  const word = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [c, o, e] = await Promise.all([
      supabase.from('tertiary_courses').select('id, code, title, is_active').order('code'),
      supabase.from('subjects').select('id, code, name, course_id, offering_kind, group:groups(name, type)').order('code').limit(500),
      supabase.from('tertiary_course_equivalencies').select('id, from_course_id, to_course_id, relation, reason, revoked_at').order('approved_at', { ascending: false }),
    ])
    const first = c.error || o.error || e.error
    if (first) setError(first.message)
    setCourses((c.data ?? []) as Course[])
    setOfferings(
      ((o.data ?? []) as unknown as RawOffering[])
        .map(x => {
          const g = Array.isArray(x.group) ? x.group[0] : x.group
          return { id: x.id, code: x.code, name: x.name, course_id: x.course_id, offering_kind: x.offering_kind, group_name: g?.name ?? '', type: g?.type ?? '' }
        })
        .filter(x => x.type === 'cohort'),
    )
    setEquivs((e.data ?? []) as Equiv[])
    setLoading(false)
  }, [supabase])

  useEffect(() => { void load() }, [load])

  async function call(key: string, fn: () => PromiseLike<{ error: any }>, ok: string) {
    setBusy(key)
    const { error: e } = await fn()
    setBusy(null)
    if (e) { toast.error(e.message); return false }
    toast.success(ok)
    await load()
    return true
  }

  function openReason(target: ReasonTarget) { setReason(target); setReasonText('') }
  function closeReason() { setReason(null); setReasonText('') }
  async function submitReason() {
    if (!reason || !reasonText.trim()) return
    const r = reasonText.trim()
    const ok = reason.action === 'retire'
      ? await call('reason', () => supabase.rpc('retire_tertiary_course', { p_course_id: reason.id, p_reason: r }), t('retiredOk'))
      : await call('reason', () => supabase.rpc('revoke_course_equivalency', { p_equivalency_id: reason.id, p_reason: r }), t('revokedOk'))
    if (ok) closeReason()
  }

  const label = (id: string) => {
    const c = courses.find(x => x.id === id)
    return c ? `${c.code} - ${c.title}` : id
  }

  if (loading) return <div className="p-6 text-sm text-ink-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {t('loading')}</div>

  const unlinked = offerings.filter(o => !o.course_id)
  const linked = offerings.filter(o => o.course_id)

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('sub')}</p>
        <Link href="/tertiary/catalogue/import" className="text-sm font-medium underline mt-2 inline-block">{word('importCourses', 'Import courses from a file')}</Link>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="card">
        <div className="card-header"><h2 className="font-semibold text-sm text-ink">{t('courses')}</h2></div>
        <div className="card-body space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className="input w-32" placeholder={t('codePh')} aria-label={t('codeAria')} value={code} onChange={e => setCode(e.target.value)} />
            <input className="input flex-1 min-w-[12rem]" placeholder={t('titlePh')} aria-label={t('titleAria')} value={title} onChange={e => setTitle(e.target.value)} />
            <button className="btn-primary btn btn-sm" disabled={busy === 'create' || !code.trim() || !title.trim()}
              onClick={async () => { if (await call('create', () => supabase.rpc('create_tertiary_course', { p_code: code, p_title: title }), t('created'))) { setCode(''); setTitle('') } }}>
              {t('addCourse')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>{t('thCode')}</th><th>{t('thTitle')}</th><th>{t('thStatus')}</th><th /></tr></thead>
              <tbody>
                {courses.map(c => (
                  <tr key={c.id}>
                    <td className="font-mono text-xs">{c.code}</td><td>{c.title}</td>
                    <td>{c.is_active ? <span className="badge-green">{t('active')}</span> : <span className="badge-gray">{t('retired')}</span>}</td>
                    <td className="text-right">
                      {c.is_active && (
                        <button className="btn-ghost btn btn-sm" onClick={() => openReason({ action: 'retire', id: c.id, label: `${c.code} - ${c.title}` })}>
                          {t('retire')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {courses.length === 0 && <tr><td colSpan={4} className="text-ink-muted">{t('noCourses')}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-sm text-ink">{t('offerings')}</h2>
            <span className="flex gap-3 text-xs font-medium">
              <a href="/courses/new" className="underline">{t('addCourseOffering')}</a>
              <a href="/courses/import" className="underline">{t('importOfferings')}</a>
            </span>
          </div>
          <p className="text-xs text-ink-muted mt-0.5">{t('offeringsSub', { unlinked: unlinked.length, linked: linked.length })}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>{t('thOffering')}</th><th>{t('thCohort')}</th><th>{t('thCourse')}</th><th>{t('thType')}</th><th /></tr></thead>
            <tbody>
              {unlinked.map(o => {
                const l = links[o.id] ?? { course: '', kind: 'regular' }
                return (
                  <tr key={o.id}>
                    <td>{o.code} - {o.name}</td><td>{o.group_name}</td>
                    <td>
                      <select className="input w-56" aria-label={t('thCourse')} value={l.course} onChange={e => setLinks(p => ({ ...p, [o.id]: { ...l, course: e.target.value } }))}>
                        <option value="">{t('choose')}</option>
                        {courses.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.code} - {c.title}</option>)}
                      </select>
                    </td>
                    <td>
                      <select className="input w-36" aria-label={t('offeringType')} value={l.kind} onChange={e => setLinks(p => ({ ...p, [o.id]: { ...l, kind: e.target.value } }))}>
                        {KINDS.map(k => <option key={k} value={k}>{kindName(k)}</option>)}
                      </select>
                    </td>
                    <td className="text-right">
                      <button className="btn-secondary btn btn-sm" disabled={!l.course || busy === 'link' + o.id}
                        onClick={() => void call('link' + o.id, () => supabase.rpc('set_subject_course', { p_subject_id: o.id, p_course_id: l.course, p_offering_kind: l.kind }), t('linkedOk'))}>
                        {t('link')}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {linked.map(o => (
                <tr key={o.id}>
                  <td>{o.code} - {o.name}</td><td>{o.group_name}</td><td>{o.course_id ? label(o.course_id) : ''}</td><td>{kindName(o.offering_kind)}</td><td />
                </tr>
              ))}
              {offerings.length === 0 && <tr><td colSpan={5} className="text-ink-muted">{t('noOfferings')} <a href="/courses/new" className="underline">{t('addCourseOfferingEmpty')}</a> {t('or')} <a href="/courses/import" className="underline">{t('importFromFile')}</a>.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="font-semibold text-sm text-ink">{t('equiv')}</h2>
          <p className="text-xs text-ink-muted mt-0.5">{t('equivSub')}</p>
        </div>
        <div className="card-body space-y-3">
          <div className="flex flex-wrap gap-2">
            <select className="input w-56" aria-label={t('fromAria')} value={eq.from} onChange={e => setEq({ ...eq, from: e.target.value })}>
              <option value="">{t('fromPh')}</option>{courses.map(c => <option key={c.id} value={c.id}>{c.code} - {c.title}</option>)}
            </select>
            <select className="input w-40" aria-label={t('relationAria')} value={eq.relation} onChange={e => setEq({ ...eq, relation: e.target.value })}>
              {RELATIONS.map(r => <option key={r} value={r}>{rel(r)}</option>)}
            </select>
            <select className="input w-56" aria-label={t('toAria')} value={eq.to} onChange={e => setEq({ ...eq, to: e.target.value })}>
              <option value="">{t('toPh')}</option>{courses.map(c => <option key={c.id} value={c.id}>{c.code} - {c.title}</option>)}
            </select>
            <input className="input flex-1 min-w-[12rem]" placeholder={t('reasonPh')} aria-label={t('reasonAria')} value={eq.reason} onChange={e => setEq({ ...eq, reason: e.target.value })} />
            <button className="btn-primary btn btn-sm" disabled={!eq.from || !eq.to || !eq.reason.trim() || busy === 'eq'}
              onClick={async () => { if (await call('eq', () => supabase.rpc('set_course_equivalency', { p_from_course_id: eq.from, p_to_course_id: eq.to, p_relation: eq.relation, p_reason: eq.reason }), t('recorded'))) setEq({ from: '', to: '', relation: 'same', reason: '' }) }}>
              {t('record')}
            </button>
          </div>
          <ul className="text-sm space-y-1">
            {equivs.map(x => (
              <li key={x.id} className="flex flex-wrap items-center gap-2">
                <span className={x.revoked_at ? 'line-through text-ink-faint' : 'text-ink'}>{label(x.from_course_id)} - {rel(x.relation)} - {label(x.to_course_id)}</span>
                <span className="text-xs text-ink-muted">{x.reason}</span>
                {x.revoked_at ? <span className="badge-gray">{t('revokedBadge')}</span> : (
                  <button className="btn-ghost btn btn-sm" onClick={() => openReason({ action: 'revoke', id: x.id, label: `${label(x.from_course_id)} - ${rel(x.relation)} - ${label(x.to_course_id)}` })}>{t('revoke')}</button>
                )}
              </li>
            ))}
            {equivs.length === 0 && <li className="text-ink-muted">{t('none')}</li>}
          </ul>
        </div>
      </div>

      {reason && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onKeyDown={e => { if (e.key === 'Escape') closeReason() }}>
          <div role="dialog" aria-modal="true" aria-labelledby="reason-title" className="card p-5 w-full max-w-md flex flex-col gap-3">
            <h2 id="reason-title" className="text-sm font-semibold text-ink">{reason.action === 'retire' ? t('promptRetire') : t('promptRevoke')}</h2>
            <p className="text-xs text-ink-muted">{reason.label}</p>
            <textarea autoFocus className="input" rows={3} aria-labelledby="reason-title" value={reasonText} onChange={e => setReasonText(e.target.value)} />
            <div className="flex justify-end gap-2">
              <button className="btn-secondary btn btn-sm" onClick={closeReason}>{word('cancel', 'Cancel')}</button>
              <button className="btn-primary btn btn-sm" disabled={!reasonText.trim() || busy === 'reason'} onClick={() => void submitReason()}>{word('confirm', 'Confirm')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
