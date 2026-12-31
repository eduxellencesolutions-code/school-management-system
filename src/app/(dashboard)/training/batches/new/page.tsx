// FILE: src/app/(dashboard)/training/batches/new/page.tsx
'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { useTranslations as useTx } from 'next-intl'

function NewBatchForm() {
  const tx = useTx('auto.dashboardTrainingBatchesNewPage')
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const preselectedProgrammeId = searchParams.get('programme_id') ?? ''

  const [loading, setLoading] = useState(false)
  const [programmes, setProgrammes] = useState<{ id: string; name: string }[]>([])
  const [programmeId, setProgrammeId] = useState(preselectedProgrammeId)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')

  useEffect(() => {
    async function load() {
      const { user } = await getAuthenticatedUser(supabase)
      const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()
      if (!profile?.organization_id) return
      const { data: progs } = await supabase.from('training_programmes').select('id, name').eq('organization_id', profile.organization_id).order('name')
      setProgrammes(progs ?? [])
    }
    load()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { toast.error(tx('batchNameIsRequired')); return }
    if (!programmeId) { toast.error(tx('selectATrainingProgramme')); return }
    setLoading(true)

    const { user } = await getAuthenticatedUser(supabase)
    const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()

    const { error } = await supabase.from('groups').insert({
      organization_id: profile?.organization_id,
      type: 'batch',
      training_programme_id: programmeId,
      name: name.trim(),
      code: code.trim() || null,
    })

    setLoading(false)
    if (error) { toast.error(error.message); return }
    toast.success(`${name} added`)
    router.push(`/training/batches?programme_id=${programmeId}`)
    router.refresh()
  }

  return (
    <div className="max-w-lg">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/training/batches" className="text-sm text-ink-muted hover:text-ink">{tx('batches')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-sm text-ink font-medium">{tx('newBatch')}</span>
      </div>
      <h1 className="page-title mb-1">{tx('addABatch')}</h1>
      <p className="page-subtitle mb-6">{tx('aCohortOfLearnersRunning')}</p>

      <form onSubmit={handleSubmit} className="card p-6 flex flex-col gap-4">
        <div>
          <label className="block text-xs font-medium text-ink mb-1">{tx('trainingProgramme')}</label>
          <select className="input" value={programmeId} onChange={e => setProgrammeId(e.target.value)}>
            <option value="">{tx('selectProgramme')}</option>
            {programmes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-ink mb-1">{tx('batchName')}</label>
          <input autoFocus type="text" className="input" placeholder="e.g. January 2027" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink mb-1">{tx('codeOptional')}</label>
          <input type="text" className="input font-mono" placeholder="e.g. JAN27" value={code} onChange={e => setCode(e.target.value)} />
        </div>
        <div className="flex gap-3">
          <button type="submit" disabled={loading} className="btn-primary btn flex-1">{loading ? tx('creating') : tx('createBatch')}</button>
          <Link href="/training/batches" className="btn-secondary btn">{tx('cancel')}</Link>
        </div>
      </form>
    </div>
  )
}

export default function NewTrainingBatchPage() {
  const tx = useTx('auto.dashboardTrainingBatchesNewPage')
  return (
    <Suspense fallback={<p className="text-sm text-ink-faint">{tx('loading')}</p>}>
      <NewBatchForm />
    </Suspense>
  )
}