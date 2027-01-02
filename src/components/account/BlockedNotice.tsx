'use client'

import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

export default function BlockedNotice({ title, message }: { title: string; message: string }) {
  const tx = useTx('auto.componentsAccountBlockedNotice')
  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = '/login'
  }
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-6">
      <div className="max-w-md text-center flex flex-col gap-4">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{message}</p>
        <button type="button" onClick={signOut} className="btn btn-primary self-center">{tx('signOut')}</button>
      </div>
    </div>
  )
}