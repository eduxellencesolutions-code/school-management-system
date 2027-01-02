'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { levelRank } from '@/lib/classes/order'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>

const LEVEL_KEYS = ['nursery', 'primary', 'jss', 'sss']
const classLabel = (c: Row) => String(c.name) + (c.arm ? ' ' + c.arm : '')
const numberOf = (c: Row) => { const m = String(c.name).match(/(\d+)/); return m ? Number(m[1]) : 0 }
const sameArm = (a: Row, b: Row) => String(a.arm ?? '').toLowerCase() === String(b.arm ?? '').toLowerCase()
function levelOf(c: Row): string | null {
  if (c.school_level) return c.school_level
  const r = levelRank(c as any)
  return r >= 1 && r <= 4 ? LEVEL_KEYS[r - 1] : null
}
function suggestNext(classes: Row[], from: Row): string | null {
  const level = levelOf(from)
  if (!level) return null
  const pool = classes.filter((c) => c.id !== from.id)
  const same = pool.filter((c) => levelOf(c) === level && numberOf(c) === numberOf(from) + 1)
  const pick = same.find((c) => sameArm(c, from)) ?? same[0]
  if (pick) return pick.id
  const nextLevel = LEVEL_KEYS[LEVEL_KEYS.indexOf(level) + 1]
  if (!nextLevel) return null
  const inNext = pool.filter((c) => levelOf(c) === nextLevel)
  if (inNext.length === 0) return null
  const lowest = Math.min(...inNext.map(numberOf))
  const first = inNext.filter((c) => numberOf(c) === lowest)
  return (first.find((c) => sameArm(c, from)) ?? first[0]).id
}

function GraduationRulesForm() {
  const t = useTranslations('promotionBatchPanel')
  const supabase = createClient()
  const [rules, setRules] = useState({ avg: '', failed: '', att: '' })
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    supabase.rpc('get_graduation_rules').then(({ data }) => {
      const d = (data ?? {}) as Row
      setRules({ avg: d.min_average ?? '', failed: d.max_failed_subjects ?? '', att: d.min_attendance ?? '' })
    })
  }, [supabase])
  async function save() {
    const n = (v: string | number) => (v === '' || v === null ? null : Number(v))
    const { error } = await supabase.rpc('set_graduation_rules', { p_min_average: n(rules.avg), p_max_failed: n(rules.failed), p_min_attendance: n(rules.att) })
    setMsg(error ? error.message : t('requirementsSaved'))
  }
  return (
    <div className="flex flex-col gap-2 text-sm border-t border-surface-200 pt-3 mt-2">
      <p className="font-medium">{t('graduationTitle')}</p>
      <p className="text-xs text-ink-muted">{t('graduationHint')}</p>
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-1">{t('minAverage')} <input className="border border-surface-200 rounded px-2 py-1 w-20" value={rules.avg} onChange={(e) => setRules({ ...rules, avg: e.target.value })} /></label>
        <label className="flex items-center gap-1">{t('maxFailedSubjects')} <input className="border border-surface-200 rounded px-2 py-1 w-20" value={rules.failed} onChange={(e) => setRules({ ...rules, failed: e.target.value })} /></label>
        <label className="flex items-center gap-1">{t('minAttendancePct')} <input className="border border-surface-200 rounded px-2 py-1 w-20" value={rules.att} onChange={(e) => setRules({ ...rules, att: e.target.value })} /></label>
        <button className="btn-secondary btn btn-sm" onClick={save}>{t('saveRequirements')}</button>
      </div>
      {msg && <p className="text-xs">{msg}</p>}
    </div>
  )
}

export default function PromotionBatchPanel({ transitionId }: { transitionId?: string }) {
  const tx = useTx('auto.componentsPromotionPromotionBatchPanel')
  const t = useTranslations('promotionBatchPanel')
  const supabase = createClient()
  const [classes, setClasses] = useState<Row[]>([])
  const [edits, setEdits] = useState<Record<string, { next: string; terminal: boolean }>>({})
  const [batch, setBatch] = useState<Row | null>(null)
  const [items, setItems] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState({ decision: 'repeated', to: '', reason: '' })
  const [bulkReason, setBulkReason] = useState('')
  const [ack, setAck] = useState(false)
  const [skipBlocked, setSkipBlocked] = useState(false)
  const [leavePending, setLeavePending] = useState(false)

  const REC_LABEL: Record<string, string> = { promote: t('recLabelPromote'), repeat: t('recLabelRepeat'), insufficient_data: t('recLabelInsufficient') }
  const DEC_LABEL: Record<string, string> = { promoted: t('decLabelPromoted'), repeated: t('decLabelRepeated'), graduated: t('decLabelGraduated') }

  const load = useCallback(async () => {
    if (!transitionId) return
    setError(null)
    const [cp, pb] = await Promise.all([
      supabase.rpc('get_class_progression'),
      supabase.rpc('get_promotion_batch', { p_transition: transitionId }),
    ])
    if (cp.error) { setError(cp.error.message); setLoading(false); return }
    const list = (cp.data ?? []) as Row[]
    setClasses(list)
    setEdits(Object.fromEntries(list.map((c) => [c.id, { next: c.next_group_id ?? '', terminal: !!c.is_terminal }])))
    const d = (pb.data ?? {}) as Row
    setBatch(d.exists ? d.batch : null)
    setItems(d.exists ? d.items ?? [] : [])
    setLoading(false)
  }, [supabase, transitionId])

  useEffect(() => { void load() }, [load])

  async function act<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, ok?: string) {
    setBusy(true); setError(null)
    try {
      const { data, error: e } = await fn()
      if (e) { setError(e.message); return null }
      if (ok) toast.success(ok)
      return data ?? ({} as T)
    } finally { setBusy(false) }
  }

  const progressionDirty = useMemo(
    () => classes.some((c) => (edits[c.id]?.next ?? '') !== (c.next_group_id ?? '') || (edits[c.id]?.terminal ?? false) !== !!c.is_terminal),
    [classes, edits],
  )

  function suggestAll() {
    setEdits((prev) => {
      const out = { ...prev }
      for (const c of classes) {
        if (out[c.id]?.next || out[c.id]?.terminal) continue
        out[c.id] = { next: suggestNext(classes, c) ?? '', terminal: false }
      }
      return out
    })
  }

  async function saveProgression() {
    const moves = classes.map((c) => ({ group_id: c.id, next_group_id: edits[c.id]?.next || null, is_terminal: !!edits[c.id]?.terminal }))
    const d = await act(() => supabase.rpc('set_class_progression', { p_moves: moves }), t('classOrderSaved'))
    if (d) await load()
  }

  async function build(rebuild: boolean) {
    if (!transitionId) return
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/promotion/batch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transitionId, rebuild }),
      })
      const j = await res.json()
      if (!res.ok) { setError(j.error ?? tx('couldNotBuildProposals')); return }
      toast.success(t('proposalsReady'))
      await load()
    } finally { setBusy(false) }
  }

  async function saveOverride(itemId: string) {
    const d = await act(() => supabase.rpc('override_promotion_item', {
      p_item: itemId, p_decision: form.decision, p_to_group: form.decision === 'promoted' ? form.to || null : null, p_reason: form.reason,
    }), t('decisionSaved'))
    if (d) { setEditing(null); await load() }
  }

  async function bulk(decision: 'promoted' | 'repeated') {
    if (!batch) return
    const d = await act(() => supabase.rpc('bulk_decide_undecided', { p_batch: batch.id, p_decision: decision, p_reason: bulkReason }), t('decisionsSaved'))
    if (d) { setBulkReason(''); await load() }
  }

  async function apply() {
    if (!batch) return
    const d = await act(() => supabase.rpc('apply_promotion_batch', { p_batch: batch.id, p_skip_blocked: skipBlocked, p_leave_pending: leavePending }), t('promotionApplied'))
    if (d) await load()
  }

  if (!transitionId) return null
  if (loading) return <div className="text-sm text-ink-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {t('loadingPromotion')}</div>

  const draft = batch?.status === 'draft'
  const applied = batch?.status === 'applied'
  const blocked: Row[] = batch?.summary?.blocked_classes ?? []
  const undecided = items.filter((i) => !i.decision)
  const toApply = items.filter((i) => i.decision && !i.applied).length
  const counts = {
    promoted: items.filter((i) => i.decision === 'promoted').length,
    repeated: items.filter((i) => i.decision === 'repeated').length,
    graduated: items.filter((i) => i.decision === 'graduated').length,
  }
  const byClass = items.reduce<Record<string, Row[]>>((acc, i) => { (acc[i.from_class] ||= []).push(i); return acc }, {})
  const noNext = classes.filter((c) => c.students > 0 && !c.next_group_id && !c.is_terminal)

  return (
    <div className="flex flex-col gap-4 mt-2">
      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-3">{error}</div>}

      <details className="border border-surface-200 rounded p-3" open={noNext.length > 0 && !batch}>
        <summary className="text-sm font-medium cursor-pointer">{t('classOrderTitle')}</summary>
        <div className="flex flex-col gap-2 mt-3">
          <GraduationRulesForm />
          {classes.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="w-40">{classLabel(c)} <span className="text-xs text-ink-faint">({c.students})</span></span>
              <select
                className="border border-surface-200 rounded px-2 py-1" disabled={!!edits[c.id]?.terminal || applied}
                value={edits[c.id]?.next ?? ''} onChange={(e) => setEdits((p) => ({ ...p, [c.id]: { ...p[c.id], next: e.target.value } }))}
              >
                <option value="">{t('noNextClassSet')}</option>
                {classes.filter((o) => o.id !== c.id).map((o) => <option key={o.id} value={o.id}>{classLabel(o)}</option>)}
              </select>
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" disabled={applied} checked={!!edits[c.id]?.terminal}
                  onChange={(e) => setEdits((p) => ({ ...p, [c.id]: { next: e.target.checked ? '' : p[c.id]?.next ?? '', terminal: e.target.checked } }))} />
                {t('graduatingClass')}
              </label>
            </div>
          ))}
          {!applied && (
            <div className="flex gap-2 mt-1">
              <button className="btn-secondary btn btn-sm" onClick={suggestAll} disabled={busy}>{t('suggestFromNames')}</button>
              <button className="btn-primary btn btn-sm" onClick={saveProgression} disabled={busy || !progressionDirty}>{t('saveClassOrder')}</button>
            </div>
          )}
        </div>
      </details>

      {!batch && (
        <div className="flex flex-col gap-2">
          {noNext.length > 0 && <p className="text-sm text-amber-800">{t('classesWithNoNext')} {noNext.map(classLabel).join(', ')}{t('studentsWait')}</p>}
          <div><button className="btn-primary btn btn-sm" onClick={() => build(false)} disabled={busy || progressionDirty}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : t('buildProposals')}
          </button>{progressionDirty && <span className="text-xs text-ink-faint ml-2">{t('saveClassOrderFirst')}</span>}</div>
        </div>
      )}

      {batch && (
        <div className="flex flex-col gap-3">
          <div className="text-sm">
            <b>{counts.promoted}</b> {t('promotedCount')}, <b>{counts.repeated}</b> {t('repeatingCount')}, <b>{counts.graduated}</b> {t('graduatingCount')}
            {undecided.length > 0 && <>, <b className="text-amber-800">{undecided.length}</b> {t('waitingCount')}</>}
          </div>

          {blocked.length > 0 && (
            <div className="text-sm bg-amber-50 border border-amber-200 rounded p-3">
              <p className="font-medium">{t('notIncludedInBatch')}</p>
              <ul className="list-disc ml-5">{blocked.map((b) => <li key={b.id}>{b.name}: {b.reason}</li>)}</ul>
              {draft && <label className="flex items-center gap-2 mt-2"><input type="checkbox" checked={skipBlocked} onChange={(e) => setSkipBlocked(e.target.checked)} /> {t('applyWithoutClasses')}</label>}
            </div>
          )}

          {draft && undecided.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm border border-surface-200 rounded p-3">
              <span>{t('decideForAll')} {undecided.length} {t('waitingStudents')}</span>
              <input className="border border-surface-200 rounded px-2 py-1 flex-1 min-w-[200px]" placeholder={t('reasonRequiredPh')} value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} />
              <button className="btn-secondary btn btn-sm" disabled={busy || !bulkReason.trim()} onClick={() => bulk('promoted')}>{t('promoteAll')}</button>
              <button className="btn-secondary btn btn-sm" disabled={busy || !bulkReason.trim()} onClick={() => bulk('repeated')}>{t('repeatAll')}</button>
            </div>
          )}

          {Object.entries(byClass).map(([cls, rows]) => (
            <details key={cls} className="border border-surface-200 rounded" open={rows.some((r) => !r.decision)}>
              <summary className="px-3 py-2 text-sm font-medium cursor-pointer">{t('byClass', { cls, n: rows.length })}</summary>
              <div className="divide-y divide-surface-100">
                {rows.map((r) => (
                  <div key={r.id} className="px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-medium">{r.name}</span>
                        {r.admission_number && <span className="text-xs text-ink-faint font-mono ml-2">{r.admission_number}</span>}
                        <p className="text-xs text-ink-muted">
                          {r.average !== null && r.average !== undefined ? `${t('average')} ${Number(r.average).toFixed(1)}. ` : ''}{t('recommend')} {REC_LABEL[r.recommended]}. {r.reason}
                        </p>
                        {r.overridden && <p className="text-xs text-amber-800">{t('changedByAdmin')} {r.override_reason}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`badge text-[10px] ${r.decision ? 'badge-green' : 'badge-gray'}`}>
                          {r.decision ? DEC_LABEL[r.decision] + (r.to_class ? t('toSuffix') + r.to_class : '') + (r.applied ? t('appliedSuffix') : '') : t('pending')}
                        </span>
                        {draft && !r.applied && <button className="btn-secondary btn btn-sm" onClick={() => { setEditing(editing === r.id ? null : r.id); setForm({ decision: r.decision ?? 'repeated', to: r.to_group_id ?? '', reason: '' }) }}>{t('change')}</button>}
                      </div>
                    </div>
                    {editing === r.id && (
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <select className="border border-surface-200 rounded px-2 py-1" value={form.decision} onChange={(e) => setForm({ ...form, decision: e.target.value })}>
                          <option value="promoted">{t('promote')}</option><option value="repeated">{t('repeat')}</option><option value="graduated">{t('graduating')}</option>
                        </select>
                        {form.decision === 'promoted' && (
                          <select className="border border-surface-200 rounded px-2 py-1" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>
                            <option value="">{t('chooseClass')}</option>
                            {classes.filter((o) => o.id !== r.from_group_id).map((o) => <option key={o.id} value={o.id}>{classLabel(o)}</option>)}
                          </select>
                        )}
                        <input className="border border-surface-200 rounded px-2 py-1 flex-1 min-w-[200px]" placeholder={t('reasonRequiredPh')} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                        <button className="btn-primary btn btn-sm" disabled={busy || !form.reason.trim()} onClick={() => saveOverride(r.id)}>{t('save')}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>
          ))}

          {draft && (
            <div className="flex flex-col gap-2 border-t border-surface-200 pt-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                <span>{t('ackApply')}</span>
              </label>
              {undecided.length > 0 && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={leavePending} onChange={(e) => setLeavePending(e.target.checked)} />
                  <span>{t('applyOnly')} {toApply} {t('decidedStudents')} {undecided.length} {t('pendingStudentsStay')}</span>
                </label>
              )}
              <div className="flex gap-2">
                <button className="btn-primary btn btn-sm" disabled={busy || !ack || toApply === 0 || (undecided.length > 0 && !leavePending) || (blocked.length > 0 && !skipBlocked)} onClick={apply}>
                  {busy ? <Loader2 size={13} className="animate-spin" /> : t('applyPromotion')}
                </button>
                <button className="btn-secondary btn btn-sm" disabled={busy} onClick={() => { if (window.confirm(t('confirmRebuild'))) void build(true) }}>{t('rebuildProposals')}</button>
              </div>
            </div>
          )}
          {applied && <p className="text-sm text-green-700">{t('promotionApplied')} {batch.summary?.promoted ?? 0} {t('promotedCount')}, {batch.summary?.repeated ?? 0} {t('repeatingCount')}, {batch.summary?.graduated ?? 0} {t('graduatingCount')}. {t('seeAlumni')}</p>}
        </div>
      )}
    </div>
  )
}