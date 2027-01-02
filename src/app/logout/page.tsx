'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

export default function LogoutPage() {
  const t = useTranslations('logoutPage')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function performLogout() {
      try {
        await supabase.auth.signOut()
        localStorage.removeItem('supabase.auth.token')
        localStorage.removeItem('sb-access-token')
        localStorage.removeItem('sb-refresh-token')
        router.push('/login')
      } catch (error) {
        console.error('Logout error:', error)
        toast.error(t('failed'))
        router.push('/dashboard')
      }
    }
    performLogout()
  }, [router, supabase, t])

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <Loader2 size={40} className="animate-spin text-brand-500 mx-auto mb-4" />
        <p className="text-ink-muted">{t('loggingOut')}</p>
      </div>
    </div>
  )
}