'use client'

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react'
import { levelRank } from '@/lib/classes/order'

interface ClassOption { id: string; name: string; arm?: string | null; school_level?: string | null }

const LEVEL_KEYS = ['nursery', 'primary', 'jss', 'sss']
const LEVEL_NAME: Record<string, string> = { nursery: 'Nursery / Early Years', primary: 'Primary', jss: 'Junior Secondary (JSS)', sss: 'Senior Secondary (SSS)' }

function classLabel(c: ClassOption): string {
  return c.name + (c.arm ? ' ' + c.arm : '')
}
function levelOf(c: ClassOption): string | null {
  if (c.school_level) return c.school_level
  const r = levelRank(c)
  return r >= 1 && r <= 4 ? LEVEL_KEYS[r - 1] : null
}
function numberOf(c: ClassOption): number {
  const m = String(c.name).match(/(\d+)/)
  return m ? Number(m[1]) : 0
}
function sameArm(a: ClassOption, b: ClassOption): boolean {
  return String(a.arm ?? '').toLowerCase() === String(b.arm ?? '').toLowerCase()
}

// Suggests where a class moves up to. Never assumes a level the school does not offer.
function suggestDestination(classes: ClassOption[], fromId: string, levels: string[]): { classId: string | null; message: string | null; tone: 'info' | 'warn' } {
  const from = classes.find((c) => c.id === fromId)
  if (!from) return { classId: null, message: null, tone: 'info' }
  const level = levelOf(from)
  if (!level) return { classId: null, message: 'We could not tell which level this class belongs to, so choose the destination class yourself.', tone: 'warn' }
  const pool = classes.filter((c) => c.id !== from.id)
  const n = numberOf(from)
  const sameLevelNext = pool.filter((c) => levelOf(c) === level && numberOf(c) === n + 1)
  const pick = sameLevelNext.find((c) => sameArm(c, from)) ?? sameLevelNext[0]
  if (pick) return { classId: pick.id, message: 'Suggested destination: ' + classLabel(pick) + '. You can change it.', tone: 'info' }
  const nextLevel = LEVEL_KEYS[LEVEL_KEYS.indexOf(level) + 1]
  if (!nextLevel) return { classId: null, message: 'This is the highest level a school can offer, so there is no class to move these students up to. Students who are leaving are not moved.', tone: 'warn' }
  if (levels.length > 0 && !levels.includes(nextLevel)) {
    return { classId: null, message: 'Your school does not offer ' + LEVEL_NAME[nextLevel] + ', so there is no class to move these students up to. Choose a class yourself, or leave them where they are.', tone: 'warn' }
  }
  const inNext = pool.filter((c) => levelOf(c) === nextLevel)
  if (inNext.length === 0) return { classId: null, message: 'No ' + LEVEL_NAME[nextLevel] + ' classes exist yet. Create them first, then come back.', tone: 'warn' }
  const lowest = Math.min(...inNext.map(numberOf))
  const first = inNext.filter((c) => numberOf(c) === lowest)
  const pick2 = first.find((c) => sameArm(c, from)) ?? first[0]
  return { classId: pick2.id, message: 'Suggested destination: ' + classLabel(pick2) + ' (next level). You can change it.', tone: 'info' }
}

interface Recommendation {
  learnerId: string
  name: string
  admissionNumber: string | null
  average: number
  failedSubjects: number
  attendanceRate: number | null
  recommended: 'promote' | 'repeat' | 'insufficient_data'
  reason: string
}

interface HistoryEntry {
  id: string
  learner_id: string
  status: string
  average: number | null
  promoted_to_class_id: string | null
  corrected_by: string | null
  corrected_at: string | null
  correction_note: string | null
  created_at: string
  learner: { id: string; first_name: string; last_name: string; admission_number: string | null } | null
}

interface Props {
  classes: ClassOption[]
  levels?: string[]
  sessionId: string
  termId: string
}

export default function PromotionCenter({ classes, sessionId, termId, levels = [] }: Props) {
  const t = useTranslations('promoCenter')
  const [fromGroupId, setFromGroupId] = useState(classes[0]?.id ?? '')
  const [toGroupId, setToGroupId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reportId, setReportId] = useState<string | null>(null)
  const [recommendations, setRecommendations] = useState<Recommendation[] | null>(null)
  const [overrides, setOverrides] = useState<Record<string, 'promote' | 'repeat'>>({})
  const [confirming, setConfirming] = useState(false)
  const [confirmed, setConfirmed] = useState<{ promoted: number; repeated: number } | null>(null)

  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [correctingId, setCorrectingId] = useState<string | null>(null)
  const [correctionTarget, setCorrectionTarget] = useState<Record<string, string>>({})

  async function loadHistory() {
    setLoadingHistory(true)
    const res = await fetch(`/api/promotion/history?groupId=${fromGroupId}`)
    const data = await res.json()
    if (data.history) setHistory(data.history)
    setLoadingHistory(false)
  }

  useEffect(() => { if (fromGroupId) loadHistory() }, [fromGroupId])

  const suggestion = suggestDestination(classes, fromGroupId, levels)
  useEffect(() => { setToGroupId(suggestion.classId ?? '') }, [fromGroupId, suggestion.classId])

  async function loadPreview() {
    setLoading(true)
    setError(null)
    setRecommendations(null)
    setConfirmed(null)

    const res = await fetch(`/api/promotion/preview?fromGroupId=${fromGroupId}&sessionId=${sessionId}&termId=${termId}`)
    const data = await res.json()

    if (data.error) {
      setError(data.error)
    } else {
      setReportId(data.reportId)
      setRecommendations(data.recommendations)
      const initialOverrides: Record<string, 'promote' | 'repeat'> = {}
      data.recommendations.forEach((r: Recommendation) => {
        if (r.recommended !== 'insufficient_data') initialOverrides[r.learnerId] = r.recommended
      })
      setOverrides(initialOverrides)
    }
    setLoading(false)
  }

  function toggleOverride(learnerId: string, status: 'promote' | 'repeat') {
    setOverrides((prev) => ({ ...prev, [learnerId]: status }))
  }

  async function confirmPromotion() {
    if (!toGroupId || !reportId || !recommendations) return
    setConfirming(true)
    setError(null)

    const decisions = recommendations
      .filter((r) => overrides[r.learnerId])
      .map((r) => ({ learnerId: r.learnerId, status: overrides[r.learnerId] === 'promote' ? 'promoted' : 'repeated' }))

    const res = await fetch('/api/promotion/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromGroupId, toGroupId, sessionId, reportId, decisions }),
    })

    const data = await res.json()
    if (data.success) {
      setConfirmed(data.result)
      setRecommendations(null)
      loadHistory()
    } else {
      setError(data.error ?? t('errorFailConfirm'))
    }
    setConfirming(false)
  }

  async function correctDecision(learnerId: string, newStatus: 'promoted' | 'repeated') {
    setCorrectingId(learnerId)
    setError(null)

    const targetClass = newStatus === 'promoted' ? correctionTarget[learnerId] : null
    if (newStatus === 'promoted' && !targetClass) {
      setError(t('errorSelectClass'))
      setCorrectingId(null)
      return
    }

    const res = await fetch('/api/promotion/correct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ learnerId, newStatus, toGroupId: targetClass, note: t('correctionNote') }),
    })

    const data = await res.json()
    if (data.success) loadHistory()
    else setError(data.error ?? t('errorFailCorrect'))
    setCorrectingId(null)
  }

  const destinationOptions = classes.filter((c) => c.id !== fromGroupId)

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 flex items-end gap-4 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-ink-muted">{t('fromClass')}</label>
          <select value={fromGroupId} onChange={(e) => { setFromGroupId(e.target.value); setRecommendations(null); setConfirmed(null) }} className="border border-surface-200 rounded px-2 py-1.5 text-sm">
            {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-ink-muted">{t('toClass')}</label>
          <select value={toGroupId} onChange={(e) => setToGroupId(e.target.value)} className="border border-surface-200 rounded px-2 py-1.5 text-sm">
            <option value="">{t('selectDestination')}</option>
            {destinationOptions.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
          </select>
        </div>

        <button onClick={loadPreview} disabled={loading} className="btn-primary btn flex items-center gap-1.5">
          {loading ? <Loader2 size={14} className="animate-spin" /> : null}
          {loading ? t('loading') : t('previewPromotion')}
        </button>
      </div>

      {suggestion.message && <div className={'card p-3 text-sm ' + (suggestion.tone === 'warn' ? 'text-amber-800 bg-amber-50 border-amber-100' : 'text-ink-muted')}>{suggestion.message}</div>}

      {error && <div className="card p-4 flex items-center gap-2 text-sm text-red-600 bg-red-50 border-red-100"><AlertTriangle size={15} /> {error}</div>}

      {confirmed && (
        <div className="card p-5 flex items-center gap-2 text-green-700 bg-green-50 border-green-100">
          <CheckCircle2 size={18} />
          <span className="text-sm font-medium">{t('complete', { promoted: confirmed.promoted, repeated: confirmed.repeated })}</span>
        </div>
      )}

      {recommendations && recommendations.length > 0 && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="font-semibold text-sm text-ink">{t('promotionPreview')}</h2>
            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <span>{t('promoteCount', { count: recommendations.filter((r) => overrides[r.learnerId] === 'promote').length })}</span>
              <span>{t('repeatCount', { count: recommendations.filter((r) => overrides[r.learnerId] === 'repeat').length })}</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-200">
                  <th className="text-left px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('studentCol')}</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('averageCol')}</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('failedCol')}</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('attendanceCol')}</th>
                  <th className="text-left px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('reasonCol')}</th>
                  <th className="text-center px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('decisionCol')}</th>
                </tr>
              </thead>
              <tbody>
                {recommendations.map((r) => (
                  <tr key={r.learnerId} className="border-b border-surface-100">
                    <td className="px-4 py-2 font-medium text-ink">
                      {r.name}
                      {r.admissionNumber && <span className="text-xs text-ink-faint ml-2 font-mono">{r.admissionNumber}</span>}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{r.average}%</td>
                    <td className="px-4 py-2 text-right font-mono">{r.failedSubjects}</td>
                    <td className="px-4 py-2 text-right font-mono">{r.attendanceRate ?? '—'}%</td>
                    <td className="px-4 py-2 text-ink-muted text-xs">{r.reason}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => toggleOverride(r.learnerId, 'promote')} className={`btn-sm btn ${overrides[r.learnerId] === 'promote' ? 'bg-green-100 text-green-700' : 'btn-secondary'}`}>{t('promote')}</button>
                        <button onClick={() => toggleOverride(r.learnerId, 'repeat')} className={`btn-sm btn ${overrides[r.learnerId] === 'repeat' ? 'bg-amber-100 text-amber-700' : 'btn-secondary'}`}>{t('repeat')}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-4 border-t border-surface-100 flex justify-end">
            <button onClick={confirmPromotion} disabled={confirming || !toGroupId} className="btn-primary btn">
              {confirming ? t('confirming') : t('confirmPromotion')}
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <h2 className="font-semibold text-sm text-ink">{t('recentDecisions')}</h2>
          <button onClick={loadHistory} className="text-xs text-brand-500 hover:underline">{t('refresh')}</button>
        </div>

        {loadingHistory ? (
          <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" /> {t('loadingHistory')}
          </div>
        ) : history.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">{t('noDecisions')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-200">
                  <th className="text-left px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('studentCol')}</th>
                  <th className="text-center px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('statusCol')}</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('averageCol')}</th>
                  <th className="text-left px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('correctedCol')}</th>
                  <th className="text-center px-4 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('correctDecisionCol')}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-surface-100">
                    <td className="px-4 py-2 font-medium text-ink">
                      {h.learner ? `${h.learner.last_name} ${h.learner.first_name}` : h.learner_id}
                      {h.learner?.admission_number && <span className="text-xs text-ink-faint ml-2 font-mono">{h.learner.admission_number}</span>}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className={`badge text-[10px] ${h.status === 'promoted' ? 'badge-green' : 'badge-amber'}`}>{h.status}</span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{h.average ?? '—'}%</td>
                    <td className="px-4 py-2 text-xs text-ink-faint">
                      {h.corrected_at ? t('correctedOn', { date: new Date(h.corrected_at).toLocaleDateString('en-NG') }) : '—'}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-center gap-1.5">
                        {h.status === 'repeated' && (
                          <>
                            <select
                              value={correctionTarget[h.learner_id] ?? ''}
                              onChange={(e) => setCorrectionTarget((prev) => ({ ...prev, [h.learner_id]: e.target.value }))}
                              className="border border-surface-200 rounded px-2 py-1 text-xs"
                            >
                              <option value="">{t('toClassOption')}</option>
                              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <button onClick={() => correctDecision(h.learner_id, 'promoted')} disabled={correctingId === h.learner_id} className="btn-sm btn btn-secondary flex items-center gap-1">
                              <RotateCcw size={12} /> {t('promoteInstead')}
                            </button>
                          </>
                        )}
                        {h.status === 'promoted' && (
                          <button onClick={() => correctDecision(h.learner_id, 'repeated')} disabled={correctingId === h.learner_id} className="btn-sm btn btn-secondary flex items-center gap-1">
                            <RotateCcw size={12} /> {t('repeatInstead')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}