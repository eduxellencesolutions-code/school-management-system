'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { saveStudentRemarks } from '@/app/(dashboard)/reports/[id]/actions'
import { generateAIRemark } from '@/app/(dashboard)/reports/[id]/ai-remarks-actions'
import { Save, Loader2, Sparkles } from 'lucide-react'

interface RemarkTemplate {
  id: string
  type: 'teacher' | 'principal'
  min_score: number
  max_score: number
  remark_text: string
}

interface LearnerRow {
  learner_id: string
  first_name: string
  last_name: string
  percentage: number
  grade: string
  subjectBreakdown: { name: string; percentage: number }[]
}

interface Props {
  reportId: string
  learners: LearnerRow[]
  templates: RemarkTemplate[]
  initialRemarks: Record<string, { teacher_remark?: string; principal_remark?: string }>
  showPrincipalRemark: boolean
  hasAIRemarks: boolean
  signatoryTitle?: string
}

export default function RemarksEditor({
  reportId,
  learners,
  templates,
  initialRemarks,
  showPrincipalRemark,
  hasAIRemarks,
  signatoryTitle = 'Principal'
}: Props) {
  const t = useTranslations('remarksEd')
  const locale = useLocale()
  const [remarks, setRemarks] = useState(initialRemarks)
  const [saving, setSaving] = useState(false)
  const [generatingFor, setGeneratingFor] = useState<string | null>(null)

  const teacherTemplates = templates.filter(tpl => tpl.type === 'teacher')
  const principalTemplates = templates.filter(tpl => tpl.type === 'principal')

  function matchingTemplates(list: RemarkTemplate[], pct: number) {
    return list.filter(tpl => pct >= tpl.min_score && pct <= tpl.max_score)
  }

  function updateRemark(learnerId: string, field: 'teacher_remark' | 'principal_remark', value: string) {
    setRemarks(prev => ({
      ...prev,
      [learnerId]: { ...prev[learnerId], [field]: value },
    }))
  }

  const getPossessiveTitle = (title: string) => {
    if (title.endsWith('s')) return `${title}'`
    return `${title}'s`
  }

  const possessiveTitle = getPossessiveTitle(signatoryTitle)
  const lowercaseTitle = signatoryTitle.toLowerCase()

  async function handleGenerateAI(learner: LearnerRow) {
    setGeneratingFor(learner.learner_id)
    const result = await generateAIRemark({
      learnerFirstName: learner.first_name,
      percentage: learner.percentage,
      grade: learner.grade,
      subjectBreakdown: learner.subjectBreakdown,
      locale,
    })
    setGeneratingFor(null)

    if (!result.success || !result.remark) {
      toast.error(t('genFail'))
      return
    }

    updateRemark(learner.learner_id, 'teacher_remark', result.remark)
    toast.success(t('genOk'))
  }

  // ✅ NEW: signatory (Principal/Head Teacher/etc) AI generation
  async function handleGenerateSignatoryRemark(learner: LearnerRow) {
    setGeneratingFor(`signatory-${learner.learner_id}`)

    const sorted = [...learner.subjectBreakdown].sort((a, b) => b.percentage - a.percentage)
    const strongest = sorted[0]
    const weakest = sorted[sorted.length - 1]

    try {
      const res = await fetch('/api/ai/remarks/principal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          learner_name: `${learner.first_name} ${learner.last_name}`,
          overall_percentage: learner.percentage,
          grade: learner.grade,
          strongest_subject: strongest?.name,
          weakest_subject: weakest?.name,
          signatory_title: signatoryTitle,
          locale,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast.error(t('genSigFail', { title: signatoryTitle }))
        return
      }

      updateRemark(learner.learner_id, 'principal_remark', data.remark)
      toast.success(t('genSigOk', { title: signatoryTitle }))
    } catch {
      toast.error(t('genSigFail', { title: signatoryTitle }))
    } finally {
      setGeneratingFor(null)
    }
  }

  async function handleSave() {
    setSaving(true)
    const result = await saveStudentRemarks(reportId, remarks)
    setSaving(false)
    if (result.error) {
      toast.error(t('saveFail'))
    } else {
      toast.success(t('saved'))
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="card-header flex items-center justify-between">
        <h2 className="font-semibold text-sm text-ink">{t('title')}</h2>
        <button onClick={handleSave} disabled={saving} className="btn-primary btn-sm btn">
          {saving ? <><Loader2 size={13} className="animate-spin" /> {t('saving')}</> : <><Save size={13} /> {t('save')}</>}
        </button>
      </div>
      <div className="divide-y divide-surface-200">
        {learners.map(l => {
          const suggestions = matchingTemplates(teacherTemplates, l.percentage)
          const principalSuggestions = matchingTemplates(principalTemplates, l.percentage)
          const current = remarks[l.learner_id] ?? {}
          const isGeneratingTeacher = generatingFor === l.learner_id
          const isGeneratingSignatory = generatingFor === `signatory-${l.learner_id}`

          return (
            <div key={l.learner_id} className="px-5 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-ink">{l.last_name} {l.first_name}</p>
                <span className="text-xs text-ink-muted">{t('gradeLine', { pct: l.percentage.toFixed(1), grade: l.grade })}</span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-ink-muted">{t('teacher')}</label>
                  {hasAIRemarks ? (
                    <button
                      type="button"
                      onClick={() => handleGenerateAI(l)}
                      disabled={isGeneratingTeacher}
                      className="text-xs text-brand-500 hover:underline flex items-center gap-1 disabled:opacity-50"
                    >
                      {isGeneratingTeacher
                        ? <><Loader2 size={11} className="animate-spin" /> {t('generating')}</>
                        : <><Sparkles size={11} /> {t('ai')}</>}
                    </button>
                  ) : (
                    <span className="text-xs text-ink-faint">{t('aiUpgrade')}</span>
                  )}
                </div>
                {suggestions.length > 0 && (
                  <select
                    className="input mb-1.5"
                    onChange={e => e.target.value && updateRemark(l.learner_id, 'teacher_remark', e.target.value)}
                    defaultValue=""
                  >
                    <option value="">{t('pick')}</option>
                    {suggestions.map(tpl => (
                      <option key={tpl.id} value={tpl.remark_text}>{tpl.remark_text}</option>
                    ))}
                  </select>
                )}
                <textarea
                  className="input"
                  rows={2}
                  placeholder={t('custom')}
                  value={current.teacher_remark ?? ''}
                  onChange={e => updateRemark(l.learner_id, 'teacher_remark', e.target.value)}
                />
              </div>

              {showPrincipalRemark && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-ink-muted">
                      {t('signatory', { possessive: possessiveTitle, title: signatoryTitle })}
                    </label>
                    {hasAIRemarks ? (
                      <button
                        type="button"
                        onClick={() => handleGenerateSignatoryRemark(l)}
                        disabled={isGeneratingSignatory}
                        className="text-xs text-brand-500 hover:underline flex items-center gap-1 disabled:opacity-50"
                      >
                        {isGeneratingSignatory
                          ? <><Loader2 size={11} className="animate-spin" /> {t('generating')}</>
                          : <><Sparkles size={11} /> {t('ai')}</>}
                      </button>
                    ) : (
                      <span className="text-xs text-ink-faint">{t('aiUpgrade')}</span>
                    )}
                  </div>
                  {principalSuggestions.length > 0 && (
                    <select
                      className="input mb-1.5"
                      onChange={e => e.target.value && updateRemark(l.learner_id, 'principal_remark', e.target.value)}
                      defaultValue=""
                    >
                      <option value="">{t('pick')}</option>
                      {principalSuggestions.map(tpl => (
                        <option key={tpl.id} value={tpl.remark_text}>{tpl.remark_text}</option>
                      ))}
                    </select>
                  )}
                  <textarea
                    className="input"
                    rows={2}
                    placeholder={t('customSig', { title: lowercaseTitle })}
                    value={current.principal_remark ?? ''}
                    onChange={e => updateRemark(l.learner_id, 'principal_remark', e.target.value)}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
