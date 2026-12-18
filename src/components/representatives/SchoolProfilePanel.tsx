// src/components/representatives/SchoolProfilePanel.tsx
'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Loader2, ArrowLeft, Phone, Mail, MapPin, AlertTriangle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { uploadEscalationAttachment } from '@/lib/media/uploadEscalationAttachment'

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  trial: 'bg-amber-100 text-amber-800',
  grace_period: 'bg-amber-100 text-amber-800',
  expired: 'bg-red-100 text-red-800',
  suspended: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-700',
}

export default function SchoolProfilePanel({ organizationId }: { organizationId: string }) {
  const t = useTranslations('repProfile')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  const [showFollowUpForm, setShowFollowUpForm] = useState(false)
  const [followUp, setFollowUp] = useState({
    contactDate: new Date().toISOString().split('T')[0],
    contactMethod: 'phone',
    reason: '', schoolReported: '', challengeIssue: '', actionTaken: '',
    followUpRequired: false, nextFollowUpDate: '', notes: '',
  })

  const [showEscalationForm, setShowEscalationForm] = useState(false)
  const [escalation, setEscalation] = useState({ issueType: 'technical_problem', title: '', description: '', priority: 'normal' })
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [uploadingAttachment, setUploadingAttachment] = useState(false)

  const [showFeedbackForm, setShowFeedbackForm] = useState(false)
  const [feedback, setFeedback] = useState({ category: 'customer', subtype: '', satisfaction: 'satisfied', biggestChallenge: '', notes: '' })

  const HEALTH_OPTIONS = [
    { value: 'healthy', label: t('healthHealthy') },
    { value: 'needs_attention', label: t('healthAttention') },
    { value: 'at_risk', label: t('healthAtRisk') },
    { value: 'critical', label: t('healthCritical') },
  ]

  const CONTACT_METHODS = [
    { value: 'phone', label: t('contactMethodPhone') },
    { value: 'whatsapp', label: t('contactMethodWhatsapp') },
    { value: 'physical_visit', label: t('contactMethodPhysical') },
    { value: 'email', label: t('contactMethodEmail') },
    { value: 'other', label: t('contactMethodOther') },
  ]

  const ISSUE_TYPES = [
    { value: 'technical_problem', label: t('issueTypeTechnical') },
    { value: 'payment_problem', label: t('issueTypePayment') },
    { value: 'results_problem', label: t('issueTypeResults') },
    { value: 'parent_portal_problem', label: t('issueTypeParentPortal') },
    { value: 'student_management_issue', label: t('issueTypeStudentManagement') },
    { value: 'subscription_renewal_issue', label: t('issueTypeSubscription') },
    { value: 'login_access_problem', label: t('issueTypeLogin') },
    { value: 'other', label: t('issueTypeOther') },
  ]

  const SATISFACTION_OPTIONS = [
    { value: 'very_satisfied', label: t('satisfactionVery') },
    { value: 'satisfied', label: t('satisfactionSatisfied') },
    { value: 'neutral', label: t('satisfactionNeutral') },
    { value: 'unsatisfied', label: t('satisfactionUnsatisfied') },
    { value: 'very_unsatisfied', label: t('satisfactionVeryUnsatisfied') },
  ]

  const FEEDBACK_CATEGORIES = [
    { value: 'product', label: t('feedbackCategoryProduct') },
    { value: 'customer', label: t('feedbackCategoryCustomer') },
    { value: 'operational', label: t('feedbackCategoryOperational') },
  ]

  const FEEDBACK_SUBTYPES: Record<string, { value: string; label: string }[]> = {
    product: [
      { value: 'feature_requested', label: t('feedbackSubtypeFeatureRequested') },
      { value: 'feature_difficult_to_use', label: t('feedbackSubtypeFeatureDifficult') },
      { value: 'something_not_working', label: t('feedbackSubtypeNotWorking') },
      { value: 'training_required', label: t('feedbackSubtypeTraining') },
    ],
    customer: [
      { value: 'school_satisfied', label: t('feedbackSubtypeSatisfied') },
      { value: 'school_needs_support', label: t('feedbackSubtypeNeedsSupport') },
      { value: 'considering_cancellation', label: t('feedbackSubtypeCancelling') },
      { value: 'interested_upgrading', label: t('feedbackSubtypeUpgrading') },
    ],
    operational: [
      { value: 'payment_issue', label: t('feedbackSubtypePaymentIssue') },
      { value: 'login_issue', label: t('feedbackSubtypeLoginIssue') },
      { value: 'teacher_issue', label: t('feedbackSubtypeTeacherIssue') },
      { value: 'parent_issue', label: t('feedbackSubtypeParentIssue') },
      { value: 'student_result_issue', label: t('feedbackSubtypeStudentResult') },
    ],
  }

  function getDisplayStatus(school: any, relationship: any, escalations: any[]) {
    const openIssues = (escalations ?? []).filter(e => e.status !== 'resolved' && e.status !== 'closed').length
    const isInactive = ['expired', 'suspended', 'cancelled'].includes(school.subscription_status)
    const isOnboarding = school.subscription_status === 'trial' && !relationship?.last_contact_at

    if (isInactive) return t('statusInactive')
    if (openIssues > 0) return t('statusIssue')
    if (isOnboarding) return t('statusOnboarding')
    if (relationship?.follow_up_status === 'pending' &&
        relationship?.next_follow_up_at && new Date(relationship.next_follow_up_at) < new Date()) {
      return t('statusFollowup')
    }
    return t('statusActive')
  }

  function load() {
    setLoading(true)
    fetch(`/api/representatives/schools/${organizationId}`)
      .then(r => r.json())
      .then(d => { if (d.error) setError(d.error); else setData(d) })
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [organizationId])

  async function setHealth(health: string) {
    setBusy(true); setMessage(null)
    const res = await fetch(`/api/representatives/schools/${organizationId}/health`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ health }),
    })
    const json = await res.json()
    setBusy(false)
    if (json.error) setMessage({ type: 'error', text: json.error })
    else { setMessage({ type: 'success', text: t('msgHealthUpdated') }); load() }
  }

  async function submitFollowUp() {
    if (followUp.followUpRequired && !followUp.nextFollowUpDate) {
      setMessage({ type: 'error', text: t('msgNextDateRequired') })
      return
    }
    setBusy(true); setMessage(null)
    const res = await fetch('/api/representatives/follow-ups', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, ...followUp }),
    })
    const json = await res.json()
    setBusy(false)
    if (json.error) { setMessage({ type: 'error', text: json.error }); return }
    setMessage({ type: 'success', text: t('msgFollowupLogged') })
    setShowFollowUpForm(false)
    setFollowUp({ contactDate: new Date().toISOString().split('T')[0], contactMethod: 'phone', reason: '', schoolReported: '', challengeIssue: '', actionTaken: '', followUpRequired: false, nextFollowUpDate: '', notes: '' })
    load()
  }

  async function submitEscalation() {
    if (!escalation.title.trim() || !escalation.description.trim()) {
      setMessage({ type: 'error', text: t('msgTitleDescRequired') })
      return
    }

    let attachmentUrl: string | null = null
    if (attachmentFile) {
      setUploadingAttachment(true)
      const tempId = crypto.randomUUID()
      const result = await uploadEscalationAttachment(attachmentFile, organizationId, tempId)
      setUploadingAttachment(false)
      if (!result.success) {
        setMessage({ type: 'error', text: result.error ?? t('msgAttachmentFailed') })
        return
      }
      attachmentUrl = result.url ?? null
    }

    setBusy(true); setMessage(null)
    const res = await fetch('/api/representatives/escalations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, ...escalation, attachmentUrl }),
    })
    const json = await res.json()
    setBusy(false)
    if (json.error) { setMessage({ type: 'error', text: json.error }); return }
    setMessage({ type: 'success', text: t('msgIssueReported') })
    setShowEscalationForm(false)
    setEscalation({ issueType: 'technical_problem', title: '', description: '', priority: 'normal' })
    setAttachmentFile(null)
    load()
  }

  async function submitFeedback() {
    if (feedback.category === 'customer' && !feedback.satisfaction) {
      setMessage({ type: 'error', text: t('msgSelectSatisfaction') })
      return
    }
    setBusy(true); setMessage(null)
    const res = await fetch('/api/representatives/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId,
        category: feedback.category,
        subtype: feedback.subtype || null,
        satisfaction: feedback.category === 'customer' ? feedback.satisfaction : null,
        biggestChallenge: feedback.biggestChallenge,
        notes: feedback.notes,
      }),
    })
    const json = await res.json()
    setBusy(false)
    if (json.error) { setMessage({ type: 'error', text: json.error }); return }
    setMessage({ type: 'success', text: t('msgFeedbackRecorded') })
    setShowFeedbackForm(false)
    setFeedback({ category: 'customer', subtype: '', satisfaction: 'satisfied', biggestChallenge: '', notes: '' })
    load()
  }

  if (loading) return <div className="flex items-center justify-center p-8"><Loader2 className="animate-spin" /></div>
  if (error) return <div className="card p-6 text-red-600 max-w-md mx-auto text-center">{error}</div>
  if (!data) return null

  const { school, referral, relationship, followUps, escalations, feedback: feedbackHistory } = data

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-4">
      <Link href="/rep/schools" className="text-xs text-ink-muted flex items-center gap-1 hover:text-ink w-fit">
        <ArrowLeft size={14} /> {t('back')}
      </Link>

      {message && (
        <div className={`text-sm px-3 py-2 rounded ${message.type === 'error' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
          {message.text}
        </div>
      )}

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-lg font-bold text-ink">ðŸ« {school.name}</h1>
          <span className="text-sm font-medium">{getDisplayStatus(school, relationship, escalations)}</span>
        </div>
        <div className="flex gap-2 mb-3">
          {(school.contact_phone ?? school.phone) && (
            <a href={`tel:${school.contact_phone ?? school.phone}`} className="btn-sm btn bg-surface-100 text-ink flex items-center gap-1">{t('call')}</a>
          )}
          {(school.contact_phone ?? school.phone) && (
            <a href={`https://wa.me/${(school.contact_phone ?? school.phone).replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="btn-sm btn bg-green-50 text-green-700 flex items-center gap-1">{t('whatsapp')}</a>
          )}
          {(school.contact_email ?? school.email) && (
            <a href={`mailto:${school.contact_email ?? school.email}`} className="btn-sm btn bg-surface-100 text-ink flex items-center gap-1">{t('email')}</a>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-ink-faint">{t('schoolType')}</dt><dd className="text-ink capitalize">{school.type}</dd>
          <dt className="text-ink-faint">{t('students')}</dt><dd className="text-ink">{data.studentCount}</dd>
          <dt className="text-ink-faint">{t('plan')}</dt><dd className="text-ink">{school.subscription_plan}</dd>
          <dt className="text-ink-faint">{t('joined')}</dt><dd className="text-ink">{referral?.qualified_at ? new Date(referral.qualified_at).toLocaleDateString('en-NG') : '—'}</dd>
          <dt className="text-ink-faint">{t('expires')}</dt><dd className="text-ink">{school.subscription_expires_at ? new Date(school.subscription_expires_at).toLocaleDateString('en-NG') : '—'}</dd>
          <dt className="text-ink-faint">{t('referralCode')}</dt><dd className="text-ink font-mono text-xs">{referral?.referral_code ?? '—'}</dd>
        </dl>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">{t('contactLabel')}</h2>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center gap-2"><MapPin size={14} className="text-ink-faint" /> {school.address ?? '—'}</div>
          <div className="flex items-center gap-2"><Phone size={14} className="text-ink-faint" /> {school.contact_phone ?? school.phone ?? '—'}</div>
          <div className="flex items-center gap-2"><Mail size={14} className="text-ink-faint" /> {school.contact_email ?? school.email ?? '—'}</div>
          <div className="text-ink-muted text-xs mt-1">{school.principal_title ?? t('principal')}: {school.principal_name ?? '—'}</div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">{t('healthLabel')}</h2>
        <p className="text-xs text-ink-faint mb-3">
          {t('lastContact')}: {relationship?.last_contact_at ? new Date(relationship.last_contact_at).toLocaleDateString('en-NG') : t('noneYet')}
          {' · '}{t('nextFollowup')}: {relationship?.next_follow_up_at ? new Date(relationship.next_follow_up_at).toLocaleDateString('en-NG') : t('noneScheduled')}
        </p>
        <div className="flex flex-wrap gap-2">
          {HEALTH_OPTIONS.map(h => (
            <button key={h.value} disabled={busy} onClick={() => setHealth(h.value)}
              className={`text-xs px-3 py-1.5 rounded-full border ${relationship?.health_status === h.value ? 'bg-ink text-white border-ink' : 'border-surface-200 text-ink-muted hover:bg-surface-50'}`}>
              {h.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm text-ink">{t('followupHistory')}</h2>
          <button onClick={() => setShowFollowUpForm(v => !v)} className="btn-primary btn-sm btn">{t('logFollowup')}</button>
        </div>

        {showFollowUpForm && (
          <div className="flex flex-col gap-2 mb-4 p-3 bg-surface-50 rounded">
            <div className="grid grid-cols-2 gap-2">
              <input type="date" className="input" value={followUp.contactDate} onChange={e => setFollowUp({ ...followUp, contactDate: e.target.value })} />
              <select className="input" value={followUp.contactMethod} onChange={e => setFollowUp({ ...followUp, contactMethod: e.target.value })}>
                {CONTACT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <input className="input" placeholder={t('reason')} value={followUp.reason} onChange={e => setFollowUp({ ...followUp, reason: e.target.value })} />
            <textarea className="input" placeholder={t('schoolReported')} value={followUp.schoolReported} onChange={e => setFollowUp({ ...followUp, schoolReported: e.target.value })} />
            <textarea className="input" placeholder={t('challenge')} value={followUp.challengeIssue} onChange={e => setFollowUp({ ...followUp, challengeIssue: e.target.value })} />
            <textarea className="input" placeholder={t('actionTaken')} value={followUp.actionTaken} onChange={e => setFollowUp({ ...followUp, actionTaken: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={followUp.followUpRequired} onChange={e => setFollowUp({ ...followUp, followUpRequired: e.target.checked })} />
              {t('followupRequired')}
            </label>
            {followUp.followUpRequired && (
              <input type="date" className="input" value={followUp.nextFollowUpDate} onChange={e => setFollowUp({ ...followUp, nextFollowUpDate: e.target.value })} />
            )}
            <textarea className="input" placeholder={t('notes')} value={followUp.notes} onChange={e => setFollowUp({ ...followUp, notes: e.target.value })} />
            <button disabled={busy} onClick={submitFollowUp} className="btn-primary btn-sm btn self-start flex items-center gap-1.5">
              {busy && <Loader2 size={14} className="animate-spin" />} {t('saveFollowup')}
            </button>
          </div>
        )}

        <div className="divide-y divide-surface-100">
          {followUps.length === 0 ? (
            <p className="p-4 text-sm text-ink-muted text-center">{t('noFollowups')}</p>
          ) : followUps.map((f: any) => (
            <div key={f.id} className="py-3 text-sm">
              <p className="font-medium text-ink">{new Date(f.contact_date).toLocaleDateString('en-NG')} — {f.contact_method.replace('_', ' ')}</p>
              {f.school_reported && <p className="text-ink-muted mt-1">{t('schoolReported')}: {f.school_reported}</p>}
              {f.action_taken && <p className="text-ink-muted">{t('actionTaken')}: {f.action_taken}</p>}
              {f.follow_up_required && f.next_follow_up_date && (
                <p className="text-xs text-brand-600 mt-1">{t('nextFollowup')}: {new Date(f.next_follow_up_date).toLocaleDateString('en-NG')}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm text-ink flex items-center gap-1.5"><AlertTriangle size={14} className="text-amber-500" /> {t('escalations')}</h2>
          <button onClick={() => setShowEscalationForm(v => !v)} className="btn-sm btn bg-red-50 text-red-600">{t('reportIssue')}</button>
        </div>

        {showEscalationForm && (
          <div className="flex flex-col gap-2 mb-4 p-3 bg-surface-50 rounded">
            <select className="input" value={escalation.issueType} onChange={e => setEscalation({ ...escalation, issueType: e.target.value })}>
              {ISSUE_TYPES.map(t2 => <option key={t2.value} value={t2.value}>{t2.label}</option>)}
            </select>
            <input className="input" placeholder={t('issueTitle')} value={escalation.title} onChange={e => setEscalation({ ...escalation, title: e.target.value })} />
            <textarea className="input" placeholder={t('issueDesc')} value={escalation.description} onChange={e => setEscalation({ ...escalation, description: e.target.value })} />
            <div>
              <label className="text-xs text-ink-muted block mb-1">{t('attachment')}</label>
              <input type="file" accept="image/*,.pdf,.doc,.docx" onChange={e => setAttachmentFile(e.target.files?.[0] ?? null)} className="text-xs w-full" />
            </div>
            <select className="input" value={escalation.priority} onChange={e => setEscalation({ ...escalation, priority: e.target.value })}>
              <option value="low">{t('priorityLow')}</option>
              <option value="normal">{t('priorityNormal')}</option>
              <option value="high">{t('priorityHigh')}</option>
              <option value="critical">{t('priorityCritical')}</option>
            </select>
            <button disabled={busy || uploadingAttachment} onClick={submitEscalation} className="btn-sm btn bg-red-50 text-red-600 self-start flex items-center gap-1.5">
              {(busy || uploadingAttachment) && <Loader2 size={14} className="animate-spin" />}
              {uploadingAttachment ? t('uploading') : t('submitSuperAdmin')}
            </button>
          </div>
        )}

        <div className="divide-y divide-surface-100">
          {escalations.length === 0 ? (
            <p className="p-4 text-sm text-ink-muted text-center">{t('noIssues')}</p>
          ) : escalations.map((t2: any) => {
            const thread = (data.messages ?? []).filter((m: any) => m.ticket_id === t2.id)
            return (
              <div key={t2.id} className="py-3">
                <div className="flex justify-between items-center text-sm mb-1">
                  <div>
                    <p className="font-medium text-ink">{t2.subject}</p>
                    <p className="text-xs text-ink-faint">{new Date(t2.created_at).toLocaleDateString('en-NG')} · {t2.priority}</p>
                  </div>
                  <span className={`badge text-[10px] ${t2.status === 'resolved' || t2.status === 'closed' ? 'badge-green' : 'badge-gray'}`}>{t2.status}</span>
                </div>
                {thread.length > 1 && (
                  <div className="pl-3 border-l-2 border-surface-200 mt-2 flex flex-col gap-1.5">
                    {thread.slice(1).map((m: any) => (
                      <p key={m.id} className="text-xs text-ink-muted">
                        <span className="text-ink-faint">{new Date(m.created_at).toLocaleDateString('en-NG')}:</span> {m.body}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm text-ink">{t('schoolFeedback')}</h2>
          <button onClick={() => setShowFeedbackForm(v => !v)} className="btn-sm btn bg-surface-100 text-ink">{t('recordFeedback')}</button>
        </div>

        {showFeedbackForm && (
          <div className="flex flex-col gap-2 mb-4 p-3 bg-surface-50 rounded">
            <select className="input" value={feedback.category} onChange={e => setFeedback({ ...feedback, category: e.target.value, subtype: '' })}>
              {FEEDBACK_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <select className="input" value={feedback.subtype} onChange={e => setFeedback({ ...feedback, subtype: e.target.value })}>
              <option value="">{t('selectSpecificReason')}</option>
              {(FEEDBACK_SUBTYPES[feedback.category] ?? []).map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            {feedback.category === 'customer' && (
              <select className="input" value={feedback.satisfaction} onChange={e => setFeedback({ ...feedback, satisfaction: e.target.value })}>
                {SATISFACTION_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            )}
            <textarea className="input" placeholder={t('biggestChallenge')} value={feedback.biggestChallenge} onChange={e => setFeedback({ ...feedback, biggestChallenge: e.target.value })} />
            <textarea className="input" placeholder={t('notes')} value={feedback.notes} onChange={e => setFeedback({ ...feedback, notes: e.target.value })} />
            <button disabled={busy} onClick={submitFeedback} className="btn-primary btn-sm btn self-start flex items-center gap-1.5">
              {busy && <Loader2 size={14} className="animate-spin" />} {t('saveFeedback')}
            </button>
          </div>
        )}

        <div className="divide-y divide-surface-100">
          {feedbackHistory.length === 0 ? (
            <p className="p-4 text-sm text-ink-muted text-center">{t('noFeedback')}</p>
          ) : feedbackHistory.map((f: any) => (
            <div key={f.id} className="py-2 text-sm">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-100 text-ink-muted mr-2">{f.category}</span>
              <span className="font-medium text-ink">{(f.subtype ?? f.satisfaction ?? '').replace(/_/g, ' ')}</span>
              {f.biggest_challenge && <p className="text-ink-muted text-xs mt-0.5">{f.biggest_challenge}</p>}
              <p className="text-xs text-ink-faint">{new Date(f.created_at).toLocaleDateString('en-NG')}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}