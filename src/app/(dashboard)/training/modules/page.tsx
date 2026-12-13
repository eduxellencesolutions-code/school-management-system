import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function TrainingModulesPage({ searchParams }: { searchParams: Promise<{ programme_id?: string }> }) {
  const t = await getTranslations('tl')
  const { programme_id } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()

  let query = supabase
    .from('training_modules')
    .select('id, name, sequence, description, template_id, trainer_id, is_active, training_programmes(id, name), trainer:users(name)')
    .eq('organization_id', profile?.organization_id)
    .order('sequence')

  if (programme_id) query = query.eq('training_programme_id', programme_id)
  const { data: modules } = await query

  const { data: programmes } = await supabase
    .from('training_programmes')
    .select('id, name')
    .eq('organization_id', profile?.organization_id)
    .order('name')

  const activeProgramme = programme_id ? programmes?.find(p => p.id === programme_id) : null

  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <Link href="/training/programmes" className="text-sm text-ink-muted hover:text-ink">{t('progTitle')}</Link>
        {activeProgramme && (
          <>
            <span className="text-ink-faint">/</span>
            <span className="text-sm text-ink font-medium">{activeProgramme.name}</span>
          </>
        )}
      </div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title mb-1">{t('modTitle')}{activeProgramme ? ` \u2014 ${activeProgramme.name}` : ''}</h1>
          <p className="page-subtitle">{t('modSub')}</p>
        </div>
        <Link href={`/training/modules/new${programme_id ? `?programme_id=${programme_id}` : ''}`} className="btn-primary btn">{t('modAdd')}</Link>
      </div>

      {!modules || modules.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-sm text-ink-muted mb-1">{t('modNone')}</p>
          <p className="text-xs text-ink-faint">{t('modNoneSub')}</p>
        </div>
      ) : (
        <div className="card divide-y divide-surface-200">
          {modules.map((m: any) => (
            <div key={m.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="badge badge-gray text-[10px]">#{m.sequence}</span>
                  <p className="font-medium text-ink">{m.name}</p>
                  {!m.template_id && <span className="badge badge-gray text-[10px]">{t('noTemplate')}</span>}
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  {m.training_programmes?.name} {'\u00B7'} {m.trainer ? t('trainer', { name: m.trainer.name }) : t('noTrainer')}
                </p>
              </div>
              <div className="flex gap-3">
                <Link href={`/training/modules/${m.id}/edit`} className="text-xs text-brand-500 hover:underline">{t('edit')}</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}