'use client'
import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

type Campaign = {
  campaign_key: string
  name: string
  description: string | null
  benefits: { key: string; label: string; description: string; active: boolean }[]
  eligibility_criteria: { criteria?: string[]; note?: string }
  terms_and_notes: string | null
  pilot_duration_days: number | null
  max_institutions: number | null
} | null

export default function ApplyClient({ campaign, initialReferralCode }: { campaign: Campaign; initialReferralCode: string }) {
  const tx = useTx('auto.foundingInstitutionsApplyApplyClient')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [form, setForm] = useState({
    institutionName: '', institutionType: 'university', contactName: '', contactEmail: '',
    contactPhone: '', estimatedStudentCount: '', programmesOffered: '', applicationNotes: '',
    referralCode: initialReferralCode,
  })

  if (!campaign) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center">
        <h1 className="text-2xl font-bold">{tx('founding50HigherInstitutionsIsn')}</h1>
        <p className="text-ink-muted mt-2">{tx('applicationsArenTOpenYet')}</p>
      </div>
    )
  }

  if (success) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center">
        <h1 className="text-2xl font-bold">{tx('applicationReceived')}</h1>
        <p className="text-ink-muted mt-2">{tx('thankYouOurTeamWill')} {form.contactEmail}.</p>
      </div>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const res = await fetch('/api/founding-institutions/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignKey: campaign!.campaign_key, ...form }),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error ?? tx('couldNotSubmitApplication'))
      setSubmitting(false)
      return
    }
    setSuccess(true)
  }

  return (
    <div className="max-w-2xl mx-auto py-16">
      <div className="text-center mb-8">
        <span className="inline-block text-xs font-bold tracking-wide bg-amber-100 text-amber-800 px-3 py-1 rounded-full">
          {tx('founding')} {campaign.max_institutions ?? ''}
        </span>
        <h1 className="text-3xl font-bold mt-4">{campaign.name}</h1>
        {campaign.description && <p className="text-ink-muted mt-2">{campaign.description}</p>}
      </div>

      {campaign.benefits?.filter(b => b.active).length > 0 && (
        <ul className="space-y-2 text-sm text-ink-muted mb-8">
          {campaign.benefits.filter(b => b.active).map(b => (
            <li key={b.key}><strong>{b.label}</strong> — {b.description}</li>
          ))}
        </ul>
      )}

      {campaign.terms_and_notes && (
        <p className="text-xs text-ink-faint border-t border-surface-100 pt-4 mb-8">{campaign.terms_and_notes}</p>
      )}

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <form onSubmit={submit} className="space-y-4">
        <input required placeholder={tx('institutionName')} value={form.institutionName}
          onChange={e => setForm({ ...form, institutionName: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" />
        <select value={form.institutionType} onChange={e => setForm({ ...form, institutionType: e.target.value })}
          className="w-full border rounded-lg px-3 py-2">
          <option value="university">{tx('university')}</option>
          <option value="polytechnic">{tx('polytechnic')}</option>
          <option value="college_of_education">{tx('collegeOfEducation')}</option>
          <option value="other">{tx('other')}</option>
        </select>
        <input required placeholder={tx('yourName')} value={form.contactName}
          onChange={e => setForm({ ...form, contactName: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" />
        <input required type="email" placeholder={tx('yourEmail')} value={form.contactEmail}
          onChange={e => setForm({ ...form, contactEmail: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" />
        <input placeholder={tx('phoneOptional')} value={form.contactPhone}
          onChange={e => setForm({ ...form, contactPhone: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" />
        <input type="number" min={0} placeholder={tx('estimatedStudentCountOptional')} value={form.estimatedStudentCount}
          onChange={e => setForm({ ...form, estimatedStudentCount: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" />
        <textarea placeholder={tx('programmesOfferedOptional')} value={form.programmesOffered}
          onChange={e => setForm({ ...form, programmesOffered: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" rows={2} />
        <textarea placeholder={tx('anythingElseWeShouldKnow')} value={form.applicationNotes}
          onChange={e => setForm({ ...form, applicationNotes: e.target.value })}
          className="w-full border rounded-lg px-3 py-2" rows={3} />
        <div>
          <input placeholder={tx('referralCodeOptional')} value={form.referralCode} maxLength={40}
            onChange={e => setForm({ ...form, referralCode: e.target.value })}
            className="w-full border rounded-lg px-3 py-2" />
          <p className="text-xs text-ink-faint mt-1">{tx('referredByAnEduxellenceRepresentative')}</p>
        </div>
        <button disabled={submitting} className="w-full bg-brand-600 text-white rounded-lg py-3 font-semibold disabled:opacity-50">
          {submitting ? tx('submitting') : tx('apply')}
        </button>
      </form>
    </div>
  )
}