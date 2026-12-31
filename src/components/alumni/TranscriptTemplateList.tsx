'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

export default function TranscriptTemplateList() {
  const tx = useTx('auto.componentsAlumniTranscriptTemplateList')
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.rpc('list_transcript_templates')
      if (e) setError(e.message); else setRows((data as any[]) ?? [])
      setLoaded(true)
    })()
  }, [])
  return (
    <div className="flex flex-col gap-4">
      <div><Link href="/alumni/templates/transcripts/editor" className="btn-primary btn-sm btn">{tx('newTranscriptTemplate')}</Link></div>
      {error && <div className="card p-4"><p className="text-sm text-red-600">{error}</p></div>}
      <div className="card divide-y divide-surface-100">
        {loaded && rows.length === 0 && !error && <p className="p-4 text-sm text-ink-muted">{tx('noTranscriptTemplatesYet')}</p>}
        {rows.map(r => (
          <div key={r.id} className="p-3 text-sm flex items-center justify-between gap-2">
            <div><p className="font-medium">{r.name}</p><p className="text-xs text-ink-muted">{r.status}</p></div>
            <Link href={`/alumni/templates/transcripts/editor?id=${r.id}`} className="btn-secondary btn-sm btn">{tx('open')}</Link>
          </div>))}
      </div>
    </div>
  )
}
