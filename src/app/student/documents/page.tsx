'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

export default function StudentDocumentsPage() {
  const tx = useTx('auto.studentDocumentsPage')
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.rpc('get_my_documents')
      if (e) setError(e.message); else setRows((data as any[]) ?? [])
      setLoaded(true)
    })()
  }, [])
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="page-title mb-1">{tx('myCertificatesAndDocuments')}</h1>
        <p className="page-subtitle">{tx('documentsYourInstitutionHasReleased')}</p>
      </div>
      {error && <div className="card p-4"><p className="text-sm text-red-600">{error}</p></div>}
      <div className="card divide-y divide-surface-100">
        {loaded && rows.length === 0 && !error && <p className="p-4 text-sm text-ink-muted">{tx('nothingHasBeenReleasedTo')}</p>}
        {rows.map(d => (
          <div key={d.id} className="p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{d.title}</p>
              <p className="text-xs text-ink-muted">{d.serial ?? d.reference} {tx('issued')} {d.issued_at ? new Date(d.issued_at).toLocaleDateString('en-GB') : ''}</p>
            </div>
            <a href={`/api/documents/download?id=${d.id}`} className="btn-primary btn-sm btn">{tx('downloadPdf')}</a>
          </div>))}
      </div>
    </div>
  )
}
