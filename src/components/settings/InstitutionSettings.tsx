'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import { Building, Upload, X, Camera, Save, FileText, Palette, PenTool } from 'lucide-react'

interface Organization {
  id: string
  name: string
  school_name: string | null
  motto: string | null
  logo_url: string | null
  principal_name: string | null
  principal_title: string | null
  principal_signature_url: string | null
  teacher_signature_url: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  established_year: number | null
  report_language: string | null
  colors: { primary: string; secondary: string } | null
  report_card_settings: {
    show_attendance: boolean
    show_remarks: boolean
    show_class_teacher_comment: boolean
    show_principal_signature: boolean
    show_school_seal: boolean
    grade_system: string
    pass_mark: number
    show_signatory_comment: boolean
  } | null
}

interface Props {
  organization: Organization
  userId: string
}

const KNOWN_TITLES = ['Principal', 'Head Teacher', 'Headmaster', 'Headmistress', 'Proprietor', 'Proprietress']

import SignatoryPicker from '@/components/settings/SignatoryPicker'

export default function InstitutionSettings({ organization, userId }: Props) {
  const t = useTranslations('instSettings')
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [orgType, setOrgType] = useState<string | null>((organization as any)?.type ?? null)
  useEffect(() => {
    if (orgType) return
    ;(supabase as any).from('organizations').select('type').eq('id', organization.id).maybeSingle()
      .then(({ data }: any) => setOrgType(data?.type ?? 'school'))
  }, [orgType, organization.id])
  const isTertiary = orgType === 'university'
  const tk = (k: string) => (isTertiary && t.has('uni_' + k) ? t('uni_' + k) : t(k))

  const [formData, setFormData] = useState({
    school_name: organization?.school_name || organization?.name || '',
    motto: organization?.motto || '',
    address: organization?.address || '',
    phone: organization?.phone || '',
    email: organization?.email || '',
    website: organization?.website || '',
    established_year: organization?.established_year || '',
    report_language: organization?.report_language || 'en',
    principal_name: organization?.principal_name || '',
    principal_title: organization?.principal_title || 'Principal',
    primary_color: organization?.colors?.primary || '#1a56db',
    secondary_color: organization?.colors?.secondary || '#0f766e',
    show_attendance: organization?.report_card_settings?.show_attendance ?? true,
    show_remarks: organization?.report_card_settings?.show_remarks ?? true,
    show_class_teacher_comment: organization?.report_card_settings?.show_class_teacher_comment ?? true,
    show_principal_signature: organization?.report_card_settings?.show_principal_signature ?? true,
    show_school_seal: organization?.report_card_settings?.show_school_seal ?? true,
    grade_system: organization?.report_card_settings?.grade_system || 'percentage',
    pass_mark: organization?.report_card_settings?.pass_mark || 40,
    show_signatory_comment: organization?.report_card_settings?.show_signatory_comment ?? true,
  })

  const [titleSelection, setTitleSelection] = useState(
    organization?.principal_title && !KNOWN_TITLES.includes(organization.principal_title)
      ? 'Other'
      : (organization?.principal_title || 'Principal')
  )
  const [customTitle, setCustomTitle] = useState(
    organization?.principal_title && !KNOWN_TITLES.includes(organization.principal_title)
      ? organization.principal_title
      : ''
  )

  const [logoPreview, setLogoPreview] = useState<string | null>(organization?.logo_url || null)
  const [principalSigPreview, setPrincipalSigPreview] = useState<string | null>(organization?.principal_signature_url || null)
  const [teacherSigPreview, setTeacherSigPreview] = useState<string | null>(organization?.teacher_signature_url || null)
  const [principalSigSignedUrl, setPrincipalSigSignedUrl] = useState<string | null>(null)
  const [teacherSigSignedUrl, setTeacherSigSignedUrl] = useState<string | null>(null)

  useEffect(() => {
    async function resolveSignedUrls() {
      if (organization?.principal_signature_url) {
        const { data } = await supabase.storage.from('signatures').createSignedUrl(organization.principal_signature_url, 300)
        setPrincipalSigSignedUrl(data?.signedUrl ?? null)
      }
      if (organization?.teacher_signature_url) {
        const { data } = await supabase.storage.from('signatures').createSignedUrl(organization.teacher_signature_url, 300)
        setTeacherSigSignedUrl(data?.signedUrl ?? null)
      }
    }
    resolveSignedUrls()
  }, [organization?.principal_signature_url, organization?.teacher_signature_url, supabase])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value
    }))
  }

  function handleTitleSelectionChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = e.target.value
    setTitleSelection(value)
    if (value === 'Other') {
      setFormData(prev => ({ ...prev, principal_title: customTitle }))
    } else {
      setFormData(prev => ({ ...prev, principal_title: value }))
    }
  }

  function handleCustomTitleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value
    setCustomTitle(value)
    setFormData(prev => ({ ...prev, principal_title: value }))
  }

  const handleRemoveImage = async (type: 'logo' | 'principal_sig' | 'teacher_sig') => {
    const confirmed = window.confirm(t('removeConfirm'))
    if (!confirmed) return

    const columnMap = {
      logo: 'logo_url',
      principal_sig: 'principal_signature_url',
      teacher_sig: 'teacher_signature_url',
    }
    const column = columnMap[type]

    const { error } = await (supabase as any).rpc('update_organization_profile', { p_patch: { [column]: null } })
    if (error) { toast.error(t('removeFail')); return }

    if (type === 'logo') setLogoPreview(null)
    if (type === 'principal_sig') { setPrincipalSigPreview(null); setPrincipalSigSignedUrl(null) }
    if (type === 'teacher_sig') { setTeacherSigPreview(null); setTeacherSigSignedUrl(null) }

    toast.success(t('removeSuccess'))
    router.refresh()
  }

  const handleFileUpload = async (file: File, type: 'logo' | 'principal_sig' | 'teacher_sig') => {
    if (!file) return
    setUploading(true)
    const label = type === 'logo' ? t('uploadLogoLabel') : t('uploadSigLabel')
    const loadingToast = toast.loading(`Uploading ${label}...`)

    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `${type}_${Date.now()}.${fileExt}`
      const filePath = `${organization.id}/${fileName}`
      const isSignature = type === 'principal_sig' || type === 'teacher_sig'

      const { error: uploadError } = await supabase.storage
        .from(isSignature ? 'signatures' : 'institution-assets')
        .upload(filePath, file, { cacheControl: '3600', upsert: true })

      if (uploadError) {
        toast.dismiss(loadingToast)
        toast.error(t('uploadFail', { msg: uploadError.message }))
        return
      }

      let storeValue: string
      let previewUrl: string

      if (isSignature) {
        storeValue = filePath
        const { data: signedData } = await supabase.storage.from('signatures').createSignedUrl(filePath, 300)
        previewUrl = signedData?.signedUrl ?? ''
      } else {
        const { data: { publicUrl } } = supabase.storage.from('institution-assets').getPublicUrl(filePath)
        storeValue = publicUrl
        previewUrl = publicUrl
      }

      const updateData: any = {}
      if (type === 'logo') { updateData.logo_url = storeValue; setLogoPreview(previewUrl) }
      else if (type === 'principal_sig') { updateData.principal_signature_url = storeValue; setPrincipalSigPreview(previewUrl); setPrincipalSigSignedUrl(previewUrl) }
      else if (type === 'teacher_sig') { updateData.teacher_signature_url = storeValue; setTeacherSigPreview(previewUrl); setTeacherSigSignedUrl(previewUrl) }

      const { error: updateError } = await (supabase as any).rpc('update_organization_profile', { p_patch: updateData })
      if (updateError) {
        toast.dismiss(loadingToast)
        toast.error(t('saveFail', { msg: updateError.message }))
        return
      }

      toast.dismiss(loadingToast)
      toast.success(type === 'logo' ? t('uploadSuccessLogo') : t('uploadSuccessSig'))
      router.refresh()
    } catch (error) {
      toast.dismiss(loadingToast)
      toast.error(t('uploadFileFail', { msg: error instanceof Error ? error.message : 'Unknown error' }))
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const updateData = {
        school_name: formData.school_name,
        motto: formData.motto,
        address: formData.address,
        phone: formData.phone,
        email: formData.email,
        website: formData.website,
        established_year: formData.established_year ? parseInt(formData.established_year as string) : null,
        report_language: formData.report_language,
        principal_name: formData.principal_name,
        principal_title: formData.principal_title,
        colors: { primary: formData.primary_color, secondary: formData.secondary_color },
        report_card_settings: {
          show_attendance: formData.show_attendance,
          show_remarks: formData.show_remarks,
          show_class_teacher_comment: formData.show_class_teacher_comment,
          show_signatory_comment: formData.show_signatory_comment,
          show_principal_signature: formData.show_principal_signature,
          show_school_seal: formData.show_school_seal,
          grade_system: formData.grade_system,
          pass_mark: parseInt(formData.pass_mark as unknown as string) || 40
        }
      }
      const { error } = await (supabase as any).rpc('update_organization_profile', { p_patch: updateData })
      if (error) throw error
      toast.success(t('saveSuccess'))
      router.refresh()
    } catch {
      toast.error(t('saveFailGeneric'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="card p-6">
        <h2 className="font-semibold text-sm text-ink mb-4 flex items-center gap-2">
          <Building size={16} className="text-brand-500" />
          {tk('schoolInfo')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">{tk('schoolNameLabel')}</label>
            <input type="text" name="school_name" value={formData.school_name} onChange={handleChange} className="input" placeholder={tk('schoolNamePh')} required />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">{t('mottoLabel')}</label>
            <input type="text" name="motto" value={formData.motto} onChange={handleChange} className="input" placeholder={t('mottoPh')} />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('addressLabel')}</label>
            <input type="text" name="address" value={formData.address} onChange={handleChange} className="input" placeholder={t('addressPh')} />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('establishedLabel')}</label>
            <input type="number" name="established_year" value={formData.established_year} onChange={handleChange} className="input" placeholder={t('establishedPh')} min={1900} max={new Date().getFullYear()} />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('phoneLabel')}</label>
            <input type="tel" name="phone" value={formData.phone} onChange={handleChange} className="input" placeholder={t('phonePh')} />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('emailLabel')}</label>
            <input type="email" name="email" value={formData.email} onChange={handleChange} className="input" placeholder={tk('emailPh')} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">{t('websiteLabel')}</label>
            <input type="url" name="website" value={formData.website} onChange={handleChange} className="input" placeholder={tk('websitePh')} />
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold text-sm text-ink mb-4 flex items-center gap-2">
          <Palette size={16} className="text-brand-500" />
          {t('branding')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('primaryColor')}</label>
            <div className="flex gap-2 items-center">
              <input type="color" name="primary_color" value={formData.primary_color} onChange={handleChange} className="w-12 h-12 rounded border border-surface-200 cursor-pointer" />
              <input type="text" name="primary_color" value={formData.primary_color} onChange={handleChange} className="input flex-1 font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('secondaryColor')}</label>
            <div className="flex gap-2 items-center">
              <input type="color" name="secondary_color" value={formData.secondary_color} onChange={handleChange} className="w-12 h-12 rounded border border-surface-200 cursor-pointer" />
              <input type="text" name="secondary_color" value={formData.secondary_color} onChange={handleChange} className="input flex-1 font-mono" />
            </div>
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold text-sm text-ink mb-4 flex items-center gap-2">
          <Camera size={16} className="text-brand-500" />
          {tk('logoTitle')}
        </h2>
        <div className="flex items-center gap-6">
          <div className="w-32 h-32 rounded-lg border-2 border-dashed border-surface-300 flex items-center justify-center overflow-hidden bg-surface-50">
            {logoPreview ? <img src={logoPreview} alt={t('logoTitle')} className="w-full h-full object-contain" /> : <Building size={32} className="text-ink-faint" />}
          </div>
          <div>
            <div className="flex gap-2">
              <label className="btn-secondary btn-sm btn cursor-pointer">
                <Upload size={13} />
                {t('uploadLogo')}
                <input type="file" accept="image/*" className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) { setLogoPreview(URL.createObjectURL(file)); handleFileUpload(file, 'logo') }
                  }}
                  disabled={uploading} />
              </label>
              {logoPreview && (
                <button type="button" onClick={() => handleRemoveImage('logo')} className="btn-secondary btn-sm btn text-red-600 hover:bg-red-50">
                  <X size={13} /> {t('remove')}
                </button>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-2">{t('logoRecommendation')}</p>
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold text-sm text-ink mb-4 flex items-center gap-2">
          <PenTool size={16} className="text-brand-500" />
          {tk('signatures')}
        </h2>
        {!isTertiary && <SignatoryPicker organizationId={organization.id} />}
        {isTertiary && (
          <p className="text-sm text-ink-muted mb-3">
            Transcripts and certificates are signed by the signatories you set up under{' '}
            <Link href="/alumni/certificates/signatories" className="underline">Signatures and seal</Link>.
            The registrar's name and email are under{' '}
            <Link href="/settings/structure" className="underline">Structure and qualifications</Link>.
          </p>
        )}
          <div className="hidden">
          <div>
            <label className="block text-xs font-medium text-ink mb-2">{t('principalSig')}</label>
            <div className="flex items-center gap-4">
              <div className="w-24 h-16 rounded border border-surface-200 flex items-center justify-center overflow-hidden bg-white">
                {principalSigPreview?.startsWith('blob:') || principalSigPreview?.startsWith('http') ? (
                  <img src={principalSigPreview} alt={t('principalSig')} className="w-full h-full object-contain" />
                ) : principalSigSignedUrl ? (
                  <img src={principalSigSignedUrl} alt={t('principalSig')} className="w-full h-full object-contain" />
                ) : (
                  <span className="text-xs text-ink-faint">{t('noSignature')}</span>
                )}
              </div>
              <div>
                <div className="flex gap-2">
                  <label className="btn-secondary btn-sm btn cursor-pointer">
                    <Upload size={13} /> {t('upload')}
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) { setPrincipalSigPreview(URL.createObjectURL(file)); handleFileUpload(file, 'principal_sig') }
                      }}
                      disabled={uploading} />
                  </label>
                  {principalSigPreview && (
                    <button type="button" onClick={() => handleRemoveImage('principal_sig')} className="btn-secondary btn-sm btn text-red-600 hover:bg-red-50">
                      <X size={13} /> {t('remove')}
                    </button>
                  )}
                </div>
                <p className="text-xs text-ink-muted mt-1">{t('principalSigHelp')}</p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-2">{t('teacherSig')}</label>
            <div className="flex items-center gap-4">
              <div className="w-24 h-16 rounded border border-surface-200 flex items-center justify-center overflow-hidden bg-white">
                {teacherSigPreview?.startsWith('blob:') || teacherSigPreview?.startsWith('http') ? (
                  <img src={teacherSigPreview} alt={t('teacherSig')} className="w-full h-full object-contain" />
                ) : teacherSigSignedUrl ? (
                  <img src={teacherSigSignedUrl} alt={t('teacherSig')} className="w-full h-full object-contain" />
                ) : (
                  <span className="text-xs text-ink-faint">{t('noSignature')}</span>
                )}
              </div>
              <div>
                <div className="flex gap-2">
                  <label className="btn-secondary btn-sm btn cursor-pointer">
                    <Upload size={13} /> {t('upload')}
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) { setTeacherSigPreview(URL.createObjectURL(file)); handleFileUpload(file, 'teacher_sig') }
                      }}
                      disabled={uploading} />
                  </label>
                  {teacherSigPreview && (
                    <button type="button" onClick={() => handleRemoveImage('teacher_sig')} className="btn-secondary btn-sm btn text-red-600 hover:bg-red-50">
                      <X size={13} /> {t('remove')}
                    </button>
                  )}
                </div>
                <p className="text-xs text-ink-muted mt-1">{t('teacherSigHelp')}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{isTertiary ? 'Authorised signatory name (for transcripts and certificates)' : t('principalNameLabel')}</label>
            <input type="text" name="principal_name" value={formData.principal_name} onChange={handleChange} className="input" placeholder={t('principalNamePh')} />
          </div>
          <div className={isTertiary ? 'hidden' : ''}>
            <label className="block text-xs font-medium text-ink mb-1">{t('titleLabel')}</label>
            <select name="principal_title_selection" value={titleSelection} onChange={handleTitleSelectionChange} className="input">
              <option value="Principal">{t('titlePrincipal')}</option>
              <option value="Head Teacher">{t('titleHeadTeacher')}</option>
              <option value="Headmaster">{t('titleHeadmaster')}</option>
              <option value="Headmistress">{t('titleHeadmistress')}</option>
              <option value="Proprietor">{t('titleProprietor')}</option>
              <option value="Proprietress">{t('titleProprietress')}</option>
              <option value="Other">{t('titleOther')}</option>
            </select>
            {titleSelection === 'Other' && (
              <input type="text" value={customTitle} onChange={handleCustomTitleChange} className="input mt-2" placeholder={t('titleOtherPh')} required />
            )}
          </div>
        </div>
      </div>

      <div className={`card p-6 ${isTertiary ? 'hidden' : ''}`}>
        <h2 className="font-semibold text-sm text-ink mb-4 flex items-center gap-2">
          <FileText size={16} className="text-brand-500" />
          {t('reportCardSettings')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('gradeSystem')}</label>
            <select name="grade_system" value={formData.grade_system} onChange={handleChange} className="input">
              <option value="percentage">{t('gradePercentage')}</option>
              <option value="letter">{t('gradeLetter')}</option>
              <option value="gpa">{t('gradeGpa')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('passMark')}</label>
            <input type="number" name="pass_mark" value={formData.pass_mark} onChange={handleChange} className="input" min={0} max={100} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">{t('reportLangLabel')}</label>
            <select name="report_language" value={formData.report_language} onChange={handleChange} className="input">
              <option value="en">{t('reportLangEn')}</option>
              <option value="fr">{t('reportLangFr')}</option>
              <option value="es">{t('reportLangEs')}</option>
            </select>
            <p className="text-xs text-ink-muted mt-1">{t('reportLangHelp')}</p>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="text-xs font-medium text-ink mb-2">{t('displayOptions')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_attendance" checked={formData.show_attendance} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showAttendance')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_remarks" checked={formData.show_remarks} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showRemarks')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_class_teacher_comment" checked={formData.show_class_teacher_comment} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showClassTeacherComment')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_signatory_comment" checked={formData.show_signatory_comment} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showSignatoryComment', { title: formData.principal_title || t('titlePrincipal') })}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_principal_signature" checked={formData.show_principal_signature} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showPrincipalSig')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="show_school_seal" checked={formData.show_school_seal} onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">{t('showSchoolSeal')}</span>
            </label>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={loading || uploading} className="btn-primary btn flex items-center gap-2">
          <Save size={15} />
          {loading ? t('saving') : t('save')}
        </button>
        {uploading && <span className="text-xs text-ink-muted flex items-center">{t('uploading')}</span>}
      </div>
    </form>
  )
}