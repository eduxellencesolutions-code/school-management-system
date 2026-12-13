import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function TrainingEnrolmentsPage({ searchParams }: { searchParams: Promise<{ batch_id?: string }> }) {
  const t = await getTranslations('tl')
  const { batch_id } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()

  let query = supabase
    .from('training_enrolments')
    .select('id, status, enrolled_at, learners(id, first_name, last_name, admission_number), training_programmes(name), batch:groups!training_enrolments_batch_group_id_fkey(name)')
    .eq('organization_id', profile?.organization_id)
    .order('enrolled_at', { ascending: false })

  if (batch_id) query = query.eq('batch_group_id', batch_id)
  const { data: enrolments } = await query

  const { data: batches } = await supabase
    .from('groups')
    .select('id, name')
    .eq('organization_id', profile?.organization_id)
    .eq('type', 'batch')
    .order('name')

  const activeBatch = batch_id ? batches?.find(b => b.id === batch_id) : null
  const statusLabel = (s: string) => (t.has(`status.${s}`) ? t(`status.${s}`) : s)

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title mb-1">{t('enrTitle')}{activeBatch ? ` \u2014 ${activeBatch.name}` : ''}</h1>
          <p className="page-subtitle">{t('enrSub')}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/training/learners/new${batch_id ? `?batch_id=${batch_id}` : ''}`} className="btn-primary btn">{t('addLearner')}</Link>
          <Link href={`/training/enrolments/new${batch_id ? `?batch_id=${batch_id}` : ''}`} className="btn-secondary btn">{t('enrolExisting')}</Link>
        </div>
      </div>

      {!enrolments || enrolments.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="text-sm text-ink-muted mb-1">{t('enrNone')}</p>
          <p className="text-xs text-ink-faint">{t('enrNoneSub')}</p>
        </div>
      ) : (
        <div className="card divide-y divide-surface-200">
          {enrolments.map((e: any) => (
            <div key={e.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-ink">{e.learners?.first_name} {e.learners?.last_name}</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  {e.training_programmes?.name} {'\u00B7'} {e.batch?.name}
                  {e.learners?.admission_number && <span className="font-mono"> {'\u00B7'} {e.learners.admission_number}</span>}
                </p>
              </div>
              <span className={`badge text-[10px] ${e.status === 'registered' ? 'badge-blue' : 'badge-gray'}`}>
                {statusLabel(e.status)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}