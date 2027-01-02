'use client'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

export default function InstitutionOnlyGate({ children }: { children: ReactNode }) {
  const tx = useTx('auto.componentsLayoutInstitutionOnlyGate')
  const router = useRouter()
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let alive = true
    ;(async () => {
      const supabase = createClient() as any
      const { data: auth } = await supabase.auth.getUser()
      if (!auth?.user) { router.replace('/dashboard'); return }
      const { data } = await supabase.from('users').select('organization_id').eq('id', auth.user.id).maybeSingle()
      if (!alive) return
      if (!data?.organization_id) { router.replace('/dashboard'); return }
      setOk(true)
    })()
    return () => { alive = false }
  }, [router])
  if (!ok) return <p className="text-sm text-ink-faint p-4">{tx('loading')}</p>
  return <>{children}</>
}
