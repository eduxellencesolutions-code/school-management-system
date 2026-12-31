'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { updateMySignature } from '@/app/(dashboard)/settings/profile/actions'
import toast from 'react-hot-toast'
import { Upload, X, Loader2 } from 'lucide-react'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

interface Props {
  currentSignatureUrl?: string | null
}

export default function MySignatureUpload({ currentSignatureUrl }: Props) {
  const t = useTranslations('sig')
  const supabase = createClient()
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<string | null>(currentSignatureUrl ?? null)

  async function handleUpload(file: File) {
    // Validate file type
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/svg+xml', 'image/webp']
    if (!validTypes.includes(file.type)) {
      toast.error(t('invalidType'))
      return
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('tooBig'))
      return
    }

    setUploading(true)
    try {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) throw new Error('Not logged in')
      
      // Generate unique file path
      const ext = file.name.split('.').pop()
      const { data: me } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
      if (!me?.organization_id) throw new Error('No organisation for this account')
      const path = `${me.organization_id}/self/${user.id}-${Date.now()}.${ext}`
      
      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('signatures')
        .upload(path, file, { 
          upsert: true,
          cacheControl: '3600',
        })
      
      if (uploadError) {
        console.error('Storage upload error:', uploadError)
        throw new Error(uploadError.message || 'Failed to upload image')
      }
      
      // ✅ Store the path in the database, not the public URL
      // The signature URL will be generated via createSignedUrl at render time
      await updateMySignature(path)
      
      // Preview uses a signed URL — signatures bucket is private
      const { data: signed } = await supabase.storage
        .from('signatures')
        .createSignedUrl(path, 3600)
      setPreview(signed?.signedUrl ?? null)
      
      toast.success(t('updated'))
    } catch (error) {
      console.error(error)
      toast.error(t('uploadFail'))
    } finally {
      setUploading(false)
    }
  }

  async function handleRemove() {
    if (!preview) return
    
    setUploading(true)
    try {
      // Clear the signature path in the database
      await updateMySignature('')
      
      setPreview(null)
      toast.success(t('removed'))
    } catch (error) {
      console.error('Remove error:', error)
      toast.error(t('removeFail'))
    } finally {
      setUploading(false)
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      handleUpload(file)
    }
    // Reset the input so the same file can be re-uploaded
    e.target.value = ''
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4 flex-wrap">
        {/* Signature Preview */}
        <div className="w-48 h-24 rounded border border-surface-200 flex items-center justify-center overflow-hidden bg-surface-50 relative">
          {preview ? (
            <img 
              src={preview} 
              alt={t('alt')} 
              className="w-full h-full object-contain p-1" 
            />
          ) : (
            <span className="text-xs text-ink-faint">{t('none')}</span>
          )}
        </div>

        {/* Upload Button */}
        <label className="btn-secondary btn-sm btn cursor-pointer">
          {uploading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Upload size={14} />
          )}
          {uploading ? t('uploading') : t('upload')}
          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/gif,image/svg+xml,image/webp"
            className="hidden"
            onChange={handleFileChange}
            disabled={uploading}
          />
        </label>

        {/* Remove Button */}
        {preview && (
          <button
            onClick={handleRemove}
            disabled={uploading}
            className="btn-secondary btn-sm btn text-red-600 hover:bg-red-50 border-red-200 disabled:opacity-50"
          >
            <X size={14} />
            {t('remove')}
          </button>
        )}
      </div>

      {/* Help Text */}
      <p className="text-xs text-ink-muted">
        {t('help')}
      </p>
    </div>
  )
}
