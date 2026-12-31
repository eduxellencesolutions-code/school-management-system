'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { useTranslations as useTx } from 'next-intl'

type Steps = { profile_completed: boolean; passport_uploaded: boolean; passport_approved: boolean; agreement_accepted: boolean }

export default function OnboardingClient() {
  const tx = useTx('auto.repOnboardingOnboardingClient')
  const [status, setStatus] = useState<{ steps: Steps; percent: number; fullyOnboarded: boolean } | null>(null)
  const [passport, setPassport] = useState<{ photoStatus: string; rejectionReason: string | null; signedUrl: string | null } | null>(null)
  const [agreement, setAgreement] = useState<{ version: number; content: string; accepted: boolean; acceptedAt: string | null } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadAll() {
    setError(null)
    const [s, p, a] = await Promise.all([
      fetch('/api/representatives/onboarding-status').then(r => r.json()),
      fetch('/api/representatives/passport').then(r => r.json()),
      fetch('/api/representatives/agreement').then(r => r.json()),
    ])
    if (s.error || p.error || a.error) {
      setError(s.error ?? p.error ?? a.error ?? tx('somethingWentWrongLoadingYour'))
      return
    }
    setStatus(s); setPassport(p); setAgreement(a)
  }
  useEffect(() => { loadAll() }, [])

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const supabase = createClient()
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) throw new Error('Not authenticated')

      const ext = file.name.split('.').pop()
      const path = `${user.id}/passport-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('representative-passports')
        .upload(path, file, { upsert: false })
      if (uploadError) throw uploadError

      const res = await fetch('/api/representatives/passport', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      })
      const json = await res.json()
      if (json.error) throw new Error(json.error)

      await loadAll()
    } catch (err: any) {
      setError(err.message ?? tx('uploadFailed'))
    } finally {
      setUploading(false)
    }
  }

  async function handleAcceptAgreement() {
    if (!agreement || !checked) return
    setAccepting(true)
    setError(null)
    const res = await fetch('/api/representatives/agreement', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: agreement.version }),
    })
    const json = await res.json()
    if (json.error) setError(json.error)
    else await loadAll()
    setAccepting(false)
  }

  if (!status || !passport || !agreement) return <div className="p-8 text-gray-500">{tx('loading')}</div>

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">{tx('representativeOnboarding')}</h1>
        <p className="text-gray-600 mt-1">{status.percent}{tx('complete')}</p>
        <div className="w-full bg-gray-200 rounded-full h-2.5 mt-2">
          <div className="bg-blue-600 h-2.5 rounded-full transition-all duration-300" style={{ width: `${status.percent}%` }} />
        </div>
        <ul className="mt-4 space-y-1 text-sm">
          <li>{status.steps.profile_completed ? '✅' : '⬜'} {tx('profileCompleted')}</li>
          <li>{status.steps.passport_uploaded ? '✅' : '⬜'} {tx('passportUploaded')}</li>
          <li>{status.steps.passport_approved ? '✅' : status.steps.passport_uploaded ? '⏳' : '⬜'} {tx('passportApproved')}</li>
          <li>{status.steps.agreement_accepted ? '✅' : '⬜'} {tx('agreementAccepted')}</li>
        </ul>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="border rounded-lg p-5">
        <h2 className="font-semibold text-gray-900 mb-2">{tx('passportPhoto')}</h2>
        {passport.signedUrl && (
          <img src={passport.signedUrl} alt={tx('passport')} className="w-32 h-32 object-cover rounded mb-3 border" />
        )}
        <p className="text-sm mb-3">
          {tx('status')}{' '}
          {passport.photoStatus === 'approved' && <span className="text-green-600 font-medium">{tx('approved')}</span>}
          {passport.photoStatus === 'pending_review' && <span className="text-amber-600 font-medium">{tx('pendingApproval')}</span>}
          {passport.photoStatus === 'rejected' && <span className="text-red-600 font-medium">{tx('rejected')} {passport.rejectionReason}</span>}
          {passport.photoStatus === 'not_submitted' && <span className="text-gray-500">{tx('notSubmitted')}</span>}
        </p>
        {passport.photoStatus !== 'approved' && (
          <label className="inline-block">
            <span className="btn-sm btn bg-blue-50 text-blue-600 cursor-pointer">
              {uploading ? tx('uploading') : passport.photoStatus === 'rejected' ? tx('reUploadPhoto') : tx('uploadPhoto')}
            </span>
            <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
          </label>
        )}
      </div>

      <div className="border rounded-lg p-5">
        <h2 className="font-semibold text-gray-900 mb-2">{tx('representativeAgreementV')}{agreement.version})</h2>
        {agreement.accepted ? (
          <p className="text-sm text-green-600 font-medium">{tx('acceptedOn')} {new Date(agreement.acceptedAt!).toLocaleDateString()}</p>
        ) : (
          <>
            <div className="text-sm text-gray-700 whitespace-pre-wrap border rounded p-3 max-h-60 overflow-y-auto mb-3">
              {agreement.content}
            </div>
            <label className="flex items-center gap-2 text-sm mb-3">
              <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
              {tx('iHaveReadAndAccept')}
            </label>
            <button
              disabled={!checked || accepting}
              onClick={handleAcceptAgreement}
              className="btn-primary btn-sm btn disabled:opacity-50"
            >
              {accepting ? tx('submitting') : tx('acceptAgreement')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}