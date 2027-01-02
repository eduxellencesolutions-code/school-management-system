'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

type Result = { ok: boolean; message: string } | null

async function adminContext() {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return null
  const { data: row } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!row?.organization_id || row.role !== 'admin') return null
  return { supabase, orgId: row.organization_id as string }
}

export async function createLmdGrading(_prev: Result, formData: FormData): Promise<Result> {
  const c = await adminContext()
  if (!c) return { ok: false, message: 'Only an institution admin can do this.' }
  const withMentions = formData.get('with_mentions') === 'on'
  const { error } = await c.supabase.rpc('create_lmd_grading', { p_org_id: c.orgId, p_with_mentions: withMentions })
  if (error) return { ok: false, message: error.message }
  revalidatePath('/settings/lmd-grading')
  return { ok: true, message: 'LMD grading created.' }
}

export async function saveLmdRules(_prev: Result, formData: FormData): Promise<Result> {
  const c = await adminContext()
  if (!c) return { ok: false, message: 'Only an institution admin can do this.' }
  const configId = String(formData.get('config_id') ?? '')
  const num = (key: string, fallback: number) => {
    const raw = String(formData.get(key) ?? '').trim()
    return raw === '' ? fallback : Number(raw)
  }
  const values = [num('ue_min_average', 10), num('ec_min_mark', 5), num('comp_min_ue', 8), num('comp_sem_min', 10)]
  if (!configId || values.some((v) => !Number.isFinite(v) || v < 0 || v > 20)) {
    return { ok: false, message: 'Enter marks between 0 and 20.' }
  }
  const rules = {
    ue_validation: { min_average: values[0] },
    ec_eliminatory: { enabled: formData.get('ec_enabled') === 'on', min_mark: values[1] },
    compensation: { enabled: formData.get('comp_enabled') === 'on', min_ue_average: values[2], semester_min_average: values[3] },
    component_mode: formData.get('component_mode') === 'raw_sum' ? 'raw_sum' : 'weighted',
  }
  const { error } = await c.supabase.rpc('set_grading_scale_rules', { p_config_id: configId, p_rules: rules })
  if (error) return { ok: false, message: error.message }
  revalidatePath('/settings/lmd-grading')
  return { ok: true, message: 'Rules saved.' }
}