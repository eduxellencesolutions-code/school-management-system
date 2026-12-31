'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

export default function TemplateList() {
  const t = useTranslations('templateList')
  const locale = useLocale()
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_templates', { p_kind: 'certificate' })
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
    setLoaded(true)
  }, [])
  useEffect(() => { load() }, [load])

  async function toggle(r: any) {
    const { error } = await supabase.rpc('set_template_status', { p_template_id: r.id, p_status: r.status === 'active' ? 'inactive' : 'active' })
    if (error) toast.error(error.message); else load()
  }
  async function duplicate(r: any) {
    const nm = window.prompt(t('copyPrompt'), `${r.name} (copy)`)
    if (!nm?.trim()) return
    const { error } = await supabase.rpc('duplicate_template', { p_template_id: r.id, p_name: nm })
    if (error) toast.error(error.message); else { toast.success(t('copyCreated')); load() }
  }

  const statusLabel = (s: string) => (s === 'active' ? t('statusActive') : t('statusInactive'))

  return (
    <div className="flex flex-col gap-4">
      <div><Link href="/alumni/templates/editor" className="btn-primary btn-sm btn">{t('newFromDesign')}</Link></div>
      <div className="card divide-y divide-surface-100">
        {loaded && rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{t('none')}</p>}
        {rows.map(r => (
          <div key={r.id} className="p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{r.name} <span className={r.status === 'active' ? 'text-green-700 text-xs' : 'text-ink-faint text-xs'}>{statusLabel(r.status)}</span></p>
              <p className="text-xs text-ink-muted">
                {t('version', { n: r.version_no ?? '-' })}{r.qualification_label ? ` - ${r.qualification_label}` : ` - ${t('allCertificates')}`} - {t('updated', { date: r.updated_at ? new Date(r.updated_at).toLocaleDateString(locale) : '' })}
              </p>
            </div>
            <div className="flex gap-2">
              <Link href={`/alumni/templates/editor?id=${r.id}`} className="btn-secondary btn-sm btn">{t('edit')}</Link>
              <button onClick={() => duplicate(r)} className="btn-secondary btn-sm btn">{t('duplicate')}</button>
              <button onClick={() => toggle(r)} className="btn-secondary btn-sm btn">{r.status === 'active' ? t('deactivate') : t('activate')}</button>
            </div>
          </div>))}
      </div>
    </div>
  )
}