'use client'
import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

export default function ParentDocuments() {
  const t = useTranslations('parentDocs')
  const locale = useLocale()
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.rpc('get_parent_documents')
      if (e) setError(e.message); else setRows((data as any[]) ?? [])
      setLoaded(true)
    })()
  }, [])
  return (
    <div className="flex flex-col gap-4">
      {error && <div className="card p-4"><p className="text-sm text-red-600">{error}</p></div>}
      <div className="card divide-y divide-surface-100">
        {loaded && rows.length === 0 && !error && <p className="p-4 text-sm text-ink-muted">{t('empty')}</p>}
        {rows.map(d => (
          <div key={d.id} className="p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{d.title}</p>
              <p className="text-xs text-ink-muted">
                {d.learner_name ?? ''} - {d.serial ?? d.reference} - {t('issued')} {d.issued_at ? new Date(d.issued_at).toLocaleDateString(locale) : ''}
              </p>
            </div>
            <a href={`/api/documents/download?id=${d.id}`} className="btn-primary btn-sm btn">{t('download')}</a>
          </div>))}
      </div>
    </div>
  )
}