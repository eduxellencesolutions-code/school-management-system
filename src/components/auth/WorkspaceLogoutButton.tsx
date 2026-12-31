'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

export default function WorkspaceLogoutButton() {
  const tx = useTx('auto.componentsAuthWorkspaceLogoutButton')
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleLogout() {
    setLoading(true)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink transition-colors mx-auto"
    >
      <LogOut size={13} />
      {loading ? tx('signingOut') : tx('signOut')}
    </button>
  )
}