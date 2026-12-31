'use client'
import { useTranslations } from 'next-intl'
// FILE: src/app/(dashboard)/settings/ai-setup/review/[planId]/page.tsx
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { K12_STAGE_SCHEMAS, K12_STAGE_ORDER } from '@/lib/ai-setup/k12/plan'
import CampusEditor, { campusToDraft, campusPrep } from '@/components/ai-setup/CampusEditor'
import SetupProgressPanel from '../../SetupProgressPanel'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>

const buildTITLES = (tx: (key: any) => string): Record<string, string> => ({ campuses: tx('campuses'), levels: tx('schoolLevels'), calendar: tx('academicCalendar'), classes: tx('classesAndArms'), assessment: tx('assessmentAndGrading'), subjects: tx('subjects') })
const LEVELS: [string, string][] = [['nursery', 'Nursery'], ['primary', 'Primary'], ['jss', 'Junior Secondary (JSS)'], ['sss', 'Senior Secondary (SSS)']]
const buildSOURCE = (tx: (key: any) => string): Record<string, { label: string; cls: string }> => ({
  confirmed: { label: tx('confirmedByYou'), cls: 'bg-green-50 text-green-700' },
  extracted: { label: tx('extractedFromADocumentPlease'), cls: 'bg-blue-50 text-blue-700' },
  suggested: { label: tx('aiSuggestionNeedsYourConfirmation'), cls: 'bg-amber-50 text-amber-700' },
  missing: { label: tx('informationStillNeeded'), cls: 'bg-red-50 text-red-700' },
  optional: { label: tx('optional'), cls: 'bg-surface-100 text-ink-muted' },
})
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const btn2 = 'rounded border border-surface-200 text-sm px-3 py-1.5 disabled:opacity-60'
const split = (s: string) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean)
const clone = (v: any) => JSON.parse(JSON.stringify(v ?? {}))

function toDraft(stage: string, p: Row): Row {
  const d = clone(p)
  if (stage === 'campuses') return campusToDraft(d) as Row
  if (stage === 'levels') return { levels: d.levels ?? [] }
  if (stage === 'calendar') return { session_name: d.session_name ?? '', set_current: d.set_current !== false, terms: (d.terms ?? []).map((t: Row) => ({ name: t.name ?? '', start_date: t.start_date ?? '', end_date: t.end_date ?? '' })) }
  if (stage === 'classes') return { classes: (d.classes ?? []).map((c: Row) => ({ level: c.level ?? 'primary', name: c.name ?? '', armsText: (c.arms ?? []).join(', ') })) }
  if (stage === 'assessment') return { name: d.name ?? '', components: (d.components ?? []).map((c: Row) => ({ name: c.name ?? '', max_score: String(c.max_score ?? ''), weight: c.weight === undefined || c.weight === null ? '' : String(c.weight) })) }
  if (stage === 'subjects') return {
    assessment_template_name: d.assessment_template_name ?? '',
    subjects: (d.subjects ?? []).map((s: Row) => ({ name: s.name ?? '', code: s.code ?? '', levelsText: (s.levels ?? []).join(', '), classesText: (s.classes ?? []).map((c: Row) => (c.arm ? `${c.name}/${c.arm}` : c.name)).join(', ') })),
  }
  return d
}

function prep(stage: string, d: Row): Row {
  if (stage === 'campuses') return campusPrep(d) as Row
  if (stage === 'levels') return { levels: d.levels }
  if (stage === 'calendar') return { session_name: d.session_name, set_current: !!d.set_current, terms: d.terms.map((t: Row) => ({ name: t.name, start_date: t.start_date || undefined, end_date: t.end_date })) }
  if (stage === 'classes') return { classes: d.classes.map((c: Row) => ({ level: c.level, name: c.name.trim(), arms: split(c.armsText) })) }
  if (stage === 'assessment') return { name: d.name, components: d.components.map((c: Row) => ({ name: c.name, max_score: Number(c.max_score), weight: c.weight === '' ? undefined : Number(c.weight) })) }
  if (stage === 'subjects') return {
    assessment_template_name: d.assessment_template_name || undefined,
    subjects: d.subjects.map((s: Row) => ({
      name: s.name, code: s.code || undefined,
      levels: split(s.levelsText).map((x) => x.toLowerCase()),
      classes: split(s.classesText).map((t) => { const [n, a] = t.split('/').map((x) => x.trim()); return a ? { name: n, arm: a } : { name: n } }),
    })),
  }
  return d
}

export default function AiSetupReviewPage() {
  const tx = useTx('auto.dashboardSettingsAiSetupReviewPlanIdPage')
  const TITLES = buildTITLES(tx)
  const SOURCE = buildSOURCE(tx)
  const t = useTranslations('aiSetupReview')

  const { planId } = useParams<{ planId: string }>()
  const [supabase] = useState(() => createClient())
  const [plan, setPlan] = useState<Row | null>(null)
  const [items, setItems] = useState<Record<string, Row>>({})
  const [drafts, setDrafts] = useState<Record<string, Row>>({})
  const [dirty, setDirty] = useState<Record<string, boolean>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [running, setRunning] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data: p } = await supabase.from('ai_setup_plans').select('id, status').eq('id', planId).maybeSingle()
    if (!p) { setMsg({ ok: false, text: 'Plan not found.' }); return }
    const { data: rows } = await supabase.from('ai_setup_plan_items').select('*').eq('plan_id', planId)
    const map: Record<string, Row> = {}
    for (const r of (rows ?? []) as Row[]) map[r.stage_key] = r
    setPlan(p); setItems(map)
    setDrafts((prev) => { const n = { ...prev }; for (const k of Object.keys(map)) if (!(k in n)) n[k] = toDraft(k, map[k].payload); return n })
  }, [supabase, planId])
  useEffect(() => {
    setMsg(null)
    setItems({})
    setDrafts({})
    setDirty({})
    setErrors({})
    setRunning({})
    setPlan(null)
    void load()
  }, [load])

  const stages = (K12_STAGE_ORDER as string[]).filter((s) => items[s])
  const active = stages.filter((s) => items[s].status !== 'skipped')
  const planDone = plan?.status === 'applied'
  const ready = active.length > 0 && active.every((s) => items[s].source === 'confirmed' && !dirty[s])
  const setD = (stage: string, v: Row) => { setDrafts((p) => ({ ...p, [stage]: v })); setDirty((p) => ({ ...p, [stage]: true })) }

  async function confirmSection(stage: string) {
    const parsed = (K12_STAGE_SCHEMAS as any)[stage].safeParse(prep(stage, drafts[stage]))
    if (!parsed.success) { setErrors((e) => ({ ...e, [stage]: parsed.error.issues.map((i: any) => `${i.path.join('.')} ${i.message}`.trim()).join('; ') })); return }
    setErrors((e) => ({ ...e, [stage]: '' }))
    const { error } = await supabase.from('ai_setup_plan_items').update({ payload: parsed.data, source: 'confirmed', status: 'pending', error: null }).eq('id', items[stage].id)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setDirty((p) => ({ ...p, [stage]: false }))
    await load()
    setItems((m) => ({ ...m }))
  }
  async function reopenSection(stage: string) {
    await supabase.from('ai_setup_plan_items').update({ status: 'pending' }).eq('id', items[stage].id)
    await supabase.from('ai_setup_plans').update({ status: 'proposed' }).eq('id', planId)
    setMsg(null)
    await load()
  }
  async function skipSection(stage: string) {
    await supabase.from('ai_setup_plan_items').update({ status: 'skipped' }).eq('id', items[stage].id)
    await load()
  }
  async function restoreSection(stage: string) {
    await supabase.from('ai_setup_plan_items').update({ status: 'pending' }).eq('id', items[stage].id)
    await load()
  }

  async function approveAndApply() {
    const total = active.length
    if (!window.confirm(t('promptApprovePlan', { total }))) return
    setBusy(true); setMsg(null)
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('ai_setup_plans').update({ status: 'approved', approved_by: user?.id ?? null, approved_at: new Date().toISOString() }).eq('id', planId)
    for (const stage of active) {
      const it = items[stage]
      if (it.status === 'applied') continue
      setRunning((r) => ({ ...r, [stage]: 'running' }))
      let payload = it.payload
      if (stage === 'subjects' && !payload.assessment_template_name && items.assessment && items.assessment.status !== 'skipped') {
        payload = { ...payload, assessment_template_name: items.assessment.payload?.name }
      }
      let res: Row
      try {
        res = await fetch('/api/ai-setup/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planId, stage, payload, dryRun: false }) }).then((r) => r.json())
      } catch { res = { ok: false, error: 'Network error. Check your connection and try again.' } }
      const problem = !res.ok ? String(res.error ?? 'Something went wrong.') : res.verified === false ? `Some items could not be matched: ${JSON.stringify(res.result?.unresolved ?? []).slice(0, 300)}` : null
      if (problem) {
        await supabase.from('ai_setup_plan_items').update({ status: 'failed', error: problem }).eq('id', it.id)
        setRunning((r) => ({ ...r, [stage]: 'failed' }))
        setMsg({ ok: false, text: `${TITLES[stage]} stopped: ${problem} Sections already applied were kept. Fix this section and press the button again to continue.` })
        setBusy(false); await load(); return
      }
      await supabase.from('ai_setup_plan_items').update({ status: 'applied', error: null, applied_ref: res.result ?? null }).eq('id', it.id)
      setRunning((r) => ({ ...r, [stage]: 'done' }))
      window.dispatchEvent(new Event('setupflow:save'))
    }
    await supabase.from('ai_setup_plans').update({ status: 'applied' }).eq('id', planId)
    setMsg({ ok: true, text: 'Your institution setup has been applied.' })
    setBusy(false); await load()
  }

  if (!plan) return <p className="text-sm text-ink-muted">{msg ? msg.text : tx('loading')}</p>

  const num = (v: string) => Number(v)
  const weightTotal = (d: Row) => (d.components ?? []).reduce((s: number, c: Row) => s + (c.weight === '' ? num(c.max_score) || 0 : num(c.weight) || 0), 0)

  function editor(stage: string, lock: boolean) {
    const d = drafts[stage]
    if (!d) return null
    if (stage === 'campuses') return <CampusEditor d={d} lock={lock} onChange={(v) => setD(stage, v)} />
    if (stage === 'levels') return (
      <div className="flex flex-wrap gap-4 text-sm">
        {LEVELS.map(([k, l]) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" disabled={lock} checked={d.levels.includes(k)} onChange={(e) => setD(stage, { levels: e.target.checked ? [...d.levels, k] : d.levels.filter((x: string) => x !== k) })} /> {l}</label>
        ))}
        <p className="w-full text-xs text-ink-muted">{t('noteAddsOnly')}</p>
      </div>
    )
    if (stage === 'calendar') return (
      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-ink-muted">{t('sessionPh')}<input className={field} disabled={lock} value={d.session_name} onChange={(e) => setD(stage, { ...d, session_name: e.target.value })} /></label>
        {d.terms.map((term: Row, i: number) => (
          <div key={i} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
            <label className="text-xs text-ink-muted">{t('termName')}<input className={field} disabled={lock} value={term.name} onChange={(e) => setD(stage, { ...d, terms: d.terms.map((x: Row, j: number) => (j === i ? { ...x, name: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('starts')}<input type="date" className={field} disabled={lock} value={term.start_date} onChange={(e) => setD(stage, { ...d, terms: d.terms.map((x: Row, j: number) => (j === i ? { ...x, start_date: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('endsRequired')}<input type="date" className={field} disabled={lock} value={term.end_date} onChange={(e) => setD(stage, { ...d, terms: d.terms.map((x: Row, j: number) => (j === i ? { ...x, end_date: e.target.value } : x)) })} /></label>
            <button type="button" className={btn2} disabled={lock || d.terms.length <= 1} onClick={() => setD(stage, { ...d, terms: d.terms.filter((_: Row, j: number) => j !== i) })}>{t('remove')}</button>
          </div>
        ))}
        <div className="flex items-center gap-4">
          <button type="button" className={btn2} disabled={lock || d.terms.length >= 6} onClick={() => setD(stage, { ...d, terms: [...d.terms, { name: '', start_date: '', end_date: '' }] })}>{t('addTerm')}</button>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={lock} checked={d.set_current} onChange={(e) => setD(stage, { ...d, set_current: e.target.checked })} /> {t('firstTermCurrent')}</label>
        </div>
      </div>
    )
    if (stage === 'classes') return (
      <div className="flex flex-col gap-2">
        {d.classes.map((c: Row, i: number) => (
          <div key={i} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
            <label className="text-xs text-ink-muted">{t('level')}<select className={field} disabled={lock} value={c.level} onChange={(e) => setD(stage, { classes: d.classes.map((x: Row, j: number) => (j === i ? { ...x, level: e.target.value } : x)) })}>
                {LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="text-xs text-ink-muted">{t('className')}<input className={field} disabled={lock} value={c.name} onChange={(e) => setD(stage, { classes: d.classes.map((x: Row, j: number) => (j === i ? { ...x, name: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('armsPh')}<input className={field} disabled={lock} value={c.armsText} onChange={(e) => setD(stage, { classes: d.classes.map((x: Row, j: number) => (j === i ? { ...x, armsText: e.target.value } : x)) })} /></label>
            <button type="button" className={btn2} disabled={lock || d.classes.length <= 1} onClick={() => setD(stage, { classes: d.classes.filter((_: Row, j: number) => j !== i) })}>{t('remove2')}</button>
          </div>
        ))}
        <div><button type="button" className={btn2} disabled={lock} onClick={() => setD(stage, { classes: [...d.classes, { level: 'primary', name: '', armsText: '' }] })}>{t('addClass')}</button></div>
      </div>
    )
    if (stage === 'assessment') {
      const total = weightTotal(d)
      return (
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium text-ink-muted">{t('templateName')}<input className={field} disabled={lock} value={d.name} onChange={(e) => setD(stage, { ...d, name: e.target.value })} /></label>
          {d.components.map((c: Row, i: number) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
              <label className="text-xs text-ink-muted">{t('component')}<input className={field} disabled={lock} value={c.name} onChange={(e) => setD(stage, { ...d, components: d.components.map((x: Row, j: number) => (j === i ? { ...x, name: e.target.value } : x)) })} /></label>
              <label className="text-xs text-ink-muted">{t('maxScore')}<input type="number" className={field} disabled={lock} value={c.max_score} onChange={(e) => setD(stage, { ...d, components: d.components.map((x: Row, j: number) => (j === i ? { ...x, max_score: e.target.value } : x)) })} /></label>
              <label className="text-xs text-ink-muted">{t('weightPercent')}<input type="number" className={field} disabled={lock} value={c.weight} onChange={(e) => setD(stage, { ...d, components: d.components.map((x: Row, j: number) => (j === i ? { ...x, weight: e.target.value } : x)) })} /></label>
              <button type="button" className={btn2} disabled={lock || d.components.length <= 1} onClick={() => setD(stage, { ...d, components: d.components.filter((_: Row, j: number) => j !== i) })}>{t('remove3')}</button>
            </div>
          ))}
          <div className="flex items-center gap-4">
            <button type="button" className={btn2} disabled={lock || d.components.length >= 8} onClick={() => setD(stage, { ...d, components: [...d.components, { name: '', max_score: '', weight: '' }] })}>{t('addComponent')}</button>
            <span className={`text-sm ${total === 100 ? 'text-green-700' : 'text-red-700'}`}>{t('weightsTotal', { total })}% {total === 100 ? '' : '(must be 100%)'}</span>
          </div>
        </div>
      )
    }
    if (stage === 'subjects') return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-ink-muted">{t('levelsAndClassesHint')}</p>
        {d.subjects.map((s: Row, i: number) => (
          <div key={i} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
            <label className="text-xs text-ink-muted">{t('subject')}<input className={field} disabled={lock} value={s.name} onChange={(e) => setD(stage, { ...d, subjects: d.subjects.map((x: Row, j: number) => (j === i ? { ...x, name: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('code')}<input className={field} disabled={lock} value={s.code} onChange={(e) => setD(stage, { ...d, subjects: d.subjects.map((x: Row, j: number) => (j === i ? { ...x, code: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('levels')}<input className={field} disabled={lock} value={s.levelsText} onChange={(e) => setD(stage, { ...d, subjects: d.subjects.map((x: Row, j: number) => (j === i ? { ...x, levelsText: e.target.value } : x)) })} /></label>
            <label className="text-xs text-ink-muted">{t('classes')}<input className={field} disabled={lock} value={s.classesText} onChange={(e) => setD(stage, { ...d, subjects: d.subjects.map((x: Row, j: number) => (j === i ? { ...x, classesText: e.target.value } : x)) })} /></label>
            <button type="button" className={btn2} disabled={lock || d.subjects.length <= 1} onClick={() => setD(stage, { ...d, subjects: d.subjects.filter((_: Row, j: number) => j !== i) })}>{t('remove4')}</button>
          </div>
        ))}
        <div><button type="button" className={btn2} disabled={lock} onClick={() => setD(stage, { ...d, subjects: [...d.subjects, { name: '', code: '', levelsText: '', classesText: '' }] })}>{t('addSubject')}</button></div>
      </div>
    )
    return null
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{t('reviewTitle')}</h1>
        <p className="page-subtitle">{t('reviewIntro')}</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <ol className="flex flex-col gap-3">
        {stages.map((stage, i) => {
          const it = items[stage]
          const src = SOURCE[dirty[stage] ? 'suggested' : it.source] ?? SOURCE.suggested
          const applied = it.status === 'applied'
          const skipped = it.status === 'skipped'
          const lock = busy || planDone || applied
          return (
            <li key={stage} className="card p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{i + 1}. {TITLES[stage]}</h3>
                <div className="flex items-center gap-2">
                  {applied && <span className="flex items-center gap-1 text-xs text-green-700"><CheckCircle2 size={14} /> {t('applied')}</span>}
                  {applied && !busy && <button type="button" className={btn2} onClick={() => reopenSection(stage)}>{t('edit')}</button>}
                  {running[stage] === 'running' && <span className="text-xs text-ink-muted">{t('applying')}</span>}
                  {skipped && <span className="text-xs text-ink-muted">{t('skipped')}</span>}
                  <span className={`text-xs rounded-full px-2 py-0.5 ${src.cls}`}>{dirty[stage] ? tx('editedConfirmAgain') : src.label}</span>
                </div>
              </div>
              {it.status === 'failed' && it.error && <p className="text-xs text-red-700 flex items-start gap-1"><AlertCircle size={14} className="mt-0.5 shrink-0" /> {it.error}</p>}
              {skipped ? <button type="button" className={btn2 + ' w-fit'} disabled={lock} onClick={() => restoreSection(stage)}>{t('includeAgain')}</button> : (
                <>
                  {editor(stage, lock)}
                  {errors[stage] && <p className="text-xs text-red-700">{errors[stage]}</p>}
                  {!lock && (
                    <div className="flex gap-2">
                      <button type="button" className={btn} onClick={() => confirmSection(stage)}>{t('confirmSection')}</button>
                      <button type="button" className={btn2} onClick={() => skipSection(stage)}>{t('skipForNow')}</button>
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ol>
      {stages.length === 0 && <p className="text-sm text-ink-muted">{t('noSectionsYet')}</p>}
      {planDone && <SetupProgressPanel refreshKey={1} />}
      {!planDone && stages.length > 0 && (
        <div className="flex items-center gap-3">
          <button type="button" className={btn} disabled={!ready || busy} onClick={approveAndApply}>{busy ? tx('applying') : tx('approveAndApply')}</button>
          {!ready && <span className="text-xs text-ink-muted">{t('confirmEverySection')}</span>}
        </div>
      )}
    </div>
  )
}
