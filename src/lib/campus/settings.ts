import type { SupabaseClient } from '@supabase/supabase-js'

// Keys the database maps to the grading policy: grading, assessment, promotion, result_publication.
export async function getEffectiveSetting<T>(
  supabase: SupabaseClient,
  campusId: string | null,
  key: string,
  institutionalValue: T,
  onDate: string = new Date().toISOString().slice(0, 10),
): Promise<T> {
  if (!campusId) return institutionalValue
  const { data } = await supabase
    .from('campus_setting_overrides')
    .select('campus_value')
    .eq('campus_id', campusId)
    .eq('setting_key', key)
    .eq('status', 'approved')
    .lte('effective_from', onDate)
    .order('effective_from', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data?.campus_value as T | undefined) ?? institutionalValue
}