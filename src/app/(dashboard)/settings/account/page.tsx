'use client'import { useTranslations } from 'next-intl'


import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import { 
  Shield, 
  Lock, 
  Mail, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle,
  Eye,
  EyeOff,
  LogOut,
  Smartphone,
  Key,
  Upload,
  PenTool
} from 'lucide-react'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import MFAEnrollment from '@/components/super-admin/MFAEnrollment'
import { useTranslations as useTx } from 'next-intl'

export default function AccountPage() {
  const tx = useTx('auto.dashboardSettingsAccountPage')
  const t = useTranslations('settingsAccount')

  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Password change form
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })

  // User info state
  const [userInfo, setUserInfo] = useState<{
    email: string
    created_at: string
  } | null>(null)

  // Signature state
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null)
  const [uploadingSig, setUploadingSig] = useState(false)
  const [hasOrg, setHasOrg] = useState(false)

  // Load user info and signature on mount
  useEffect(() => {
    async function loadUserInfo() {
      const { user } = await getAuthenticatedUser(supabase)
      if (user) {
        setUserInfo({
          email: user.email || 'No email set',
          created_at: user.created_at || new Date().toISOString(),
        })

        const { data: profile } = await supabase
          .from('users').select('signature_url, organization_id').eq('id', user.id).single()
        setSignatureUrl(profile?.signature_url ?? null)
        setHasOrg(!!profile?.organization_id)
      }
    }
    loadUserInfo()
  }, [])

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate passwords
    if (!passwordForm.currentPassword) {
      toast.error(t('toastCurrentRequired'))
      return
    }
    if (passwordForm.newPassword.length < 8) {
      toast.error(t('toastNewMin8'))
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error(t('toastNoMatch'))
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: passwordForm.newPassword,
      })

      if (error) throw error

      toast.success(t('toastPasswordUpdated'))
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
    } catch (error) {
      console.error('Password update error:', error)
      toast.error(error instanceof Error ? error.message : tx('failedToUpdatePassword'))
    } finally {
      setLoading(false)
    }
  }

  async function handleSignatureUpload(file: File) {
    setUploadingSig(true)
    try {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) throw new Error('Not authenticated')

      const ext = file.name.split('.').pop()
      const { data: me } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
        if (!me?.organization_id) throw new Error('No organisation for this account')
        const path = `${me.organization_id}/self/${user.id}-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('signatures')
        .upload(path, file, { upsert: true })
      if (uploadError) throw uploadError

      // Store the path in the DB — signing happens at render time
      const { error: updateError } = await supabase
        .from('users')
        .update({ signature_url: path })
        .eq('id', user.id)
      if (updateError) throw updateError

      // Signed URL only for the immediate local preview
      const { data: signed } = await supabase.storage
        .from('signatures')
        .createSignedUrl(path, 3600)
      setSignatureUrl(signed?.signedUrl ?? null)

      toast.success(t('toastSignatureUpdated'))
    } catch (err) {
      console.error('Signature upload error:', err)
      toast.error(t('toastSigUploadFailed'))
    } finally {
      setUploadingSig(false)
    }
  }

  const handleSignOut = async () => {
    if (!confirm(t('confirmSignOut'))) return
    
    try {
      await supabase.auth.signOut()
      router.push('/login')
      router.refresh()
    } catch (error) {
      toast.error(t('toastSignOutFailed'))
    }
  }

  const handleDeleteAccount = async () => {
    if (!confirm(t('confirmDeleteAccount'))) return
    if (!confirm(t('confirmDeleteType'))) return

    toast.error(t('toastDeleteUnavailable'))
  }

  // Format date
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  return (
    <div className="flex flex-col gap-8 max-w-3xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">
          {t('subtitle')}</p>
      </div>

      {/* Account Information */}
      <div className="card">
        <div className="card-header flex items-center gap-2">
          <Shield size={16} className="text-brand-500" />
          <h2 className="font-semibold text-sm text-ink">{t('accountInfo')}</h2>
        </div>
        <div className="card-body">
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
              <Mail size={16} className="text-ink-faint" />
              <div>
                <p className="text-xs text-ink-faint">{t('email')}</p>
                <p className="text-sm text-ink">{userInfo?.email || tx('loading')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
              <Calendar size={16} className="text-ink-faint" />
              <div>
                <p className="text-xs text-ink-faint">{t('accountCreated')}</p>
                <p className="text-sm text-ink">
                  {userInfo?.created_at ? formatDate(userInfo.created_at) : tx('loading')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
              <CheckCircle2 size={16} className="text-green-500" />
              <div>
                <p className="text-xs text-ink-faint">{t('accountStatus')}</p>
                <p className="text-sm text-green-600 font-medium">{t('active')}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* My Signature */}
      <div className={hasOrg ? 'card' : 'hidden'}>
        <div className="card-header flex items-center gap-2">
          <PenTool size={16} className="text-brand-500" />
          <h2 className="font-semibold text-sm text-ink">{t('mySignature')}</h2>
        </div>
        <div className="card-body">
          <p className="text-sm text-ink-muted mb-4">
            {t('signatureHelp')}</p>
          <div className="flex items-center gap-4">
            <div className="w-32 h-20 rounded border border-surface-200 flex items-center justify-center overflow-hidden bg-surface-50">
              {signatureUrl ? (
                <img src={signatureUrl} alt={t('mySignatureAlt')} className="w-full h-full object-contain" />
              ) : (
                <span className="text-xs text-ink-faint">{t('noSignature')}</span>
              )}
            </div>
            <label className="btn-secondary btn-sm btn cursor-pointer">
              {uploadingSig ? tx('uploading') : signatureUrl ? tx('replaceSignature') : tx('uploadSignature')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0]
                  if (f) handleSignatureUpload(f)
                }}
                disabled={uploadingSig}
              />
              {uploadingSig && <Upload size={13} className="ml-1.5" />}
            </label>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="card">
        <div className="card-header flex items-center gap-2">
          <Lock size={16} className="text-brand-500" />
          <h2 className="font-semibold text-sm text-ink">{t('changePassword')}</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="card-body flex flex-col gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('currentPassword')}</label>
            <div className="relative">
              <input
                type={showCurrentPassword ? 'text' : 'password'}
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, currentPassword: e.target.value }))}
                className="input pr-10"
                placeholder={t('currentPasswordPh')}
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors"
              >
                {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('newPassword')}</label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))}
                className="input pr-10"
                placeholder={t('newPasswordPh')}
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors"
              >
                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('confirmNewPassword')}</label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                className="input pr-10"
                placeholder={t('confirmNewPasswordPh')}
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors"
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary btn self-start"
          >
            {loading ? tx('updating') : tx('updatePassword')}
          </button>
        </form>
      </div>

      {/* Session Management */}
      <div className="card">
        <div className="card-header flex items-center gap-2">
          <Smartphone size={16} className="text-brand-500" />
          <h2 className="font-semibold text-sm text-ink">{t('sessionManagement')}</h2>
        </div>
        <div className="card-body">
          <p className="text-sm text-ink-muted mb-4">
            {t('sessionHelp')}</p>
          <div className="flex gap-3">
            <button
              onClick={handleSignOut}
              className="btn-secondary btn flex items-center gap-2"
            >
              <LogOut size={14} /> {t('signOut')}</button>
          </div>
        </div>
      </div>

      {/* Two-factor authentication */}
      <MFAEnrollment />

        {/* Danger Zone */}
      <div className="card border-red-200">
        <div className="card-header flex items-center gap-2">
          <AlertTriangle size={16} className="text-red-500" />
          <h2 className="font-semibold text-sm text-red-600">{t('dangerZone')}</h2>
        </div>
        <div className="card-body">
          <p className="text-sm text-ink-muted mb-4">
            {t('dangerHelp')}</p>
          <button
            onClick={handleDeleteAccount}
            className="btn btn-sm bg-red-50 text-red-600 border-red-200 hover:bg-red-100 transition-colors"
          >
            {t('deleteAccount')}</button>
        </div>
      </div>
    </div>
  )
}
