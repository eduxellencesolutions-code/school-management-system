'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function AutoPlanSync() {
  const router = useRouter()
  useEffect(() => {
    const supabase: any = createClient()
    ;(async () => {
      const { data: orgId } = await supabase.rpc('get_my_org_id')
      if (!orgId) return
      const { data } = await supabase.rpc('auto_set_tertiary_plan', { p_org_id: orgId })
      if (data?.ok && data.changed) router.refresh()
    })()
  }, [router])
  return null
}