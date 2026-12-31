import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import LmdForms from './LmdForms'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function LmdGradingPage() {
  const tx = await getTx('auto.dashboardSettingsLmdGradingPage')
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return <div className="p-6 text-sm text-ink-muted">{tx('pleaseSignIn')}</div>

  const { data: row } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!row?.organization_id || row.role !== 'admin') {
    return <div className="p-6 text-sm text-ink-muted">{tx('onlyAnInstitutionAdminCan')}</div>
  }

  const { data: cfg } = await supabase
    .from('grading_scale_configs')
    .select('id, rules')
    .eq('organization_id', row.organization_id)
    .eq('scale_type', 'lmd_20')
    .maybeSingle()

  let locked = false
  if (cfg) {
    const { count } = await supabase.from('ue_results').select('*', { count: 'exact', head: true }).eq('config_id', cfg.id)
    locked = (count ?? 0) > 0
  }

  return (
    <div className="p-6 flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">{tx('lmdGrading')}</h1>
        <p className="text-sm text-ink-muted">{tx('setUpThe20Scale')}</p>
      </div>
      <LmdForms config={cfg ? { id: cfg.id, rules: cfg.rules } : null} locked={locked} />
    </div>
  )
}