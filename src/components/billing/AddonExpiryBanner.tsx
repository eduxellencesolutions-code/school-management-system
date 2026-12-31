import { createClient } from '@/lib/supabase/server'
import { getTranslations } from 'next-intl/server'

const fmt = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const TONE: Record<string, string> = {
  info: 'bg-blue-50 border-blue-200 text-blue-800',
  warn: 'bg-yellow-50 border-yellow-200 text-yellow-800',
  expired: 'bg-red-50 border-red-200 text-red-800',
}

export default async function AddonExpiryBanner() {
  const t = await getTranslations('addonBanner')
  const supabase: any = await createClient()
  const { data } = await supabase.rpc('get_my_addons')
  const rows: any[] = data ?? []
  const now = Date.now()
  const notes: { tone: string; text: string }[] = []

  const labelFor = (addon: string) => {
    if (addon === 'custom_domain') return t('addon_custom_domain')
    if (addon === 'white_label') return t('addon_white_label')
    return addon
  }

  for (const r of rows) {
    if (r.included_via || !r.expires_at) continue
    const label = labelFor(r.addon)
    const expires = new Date(r.expires_at).getTime()
    if (r.status === 'active') {
      const days = Math.ceil((expires - now) / 86400000)
      if (days <= 30) notes.push({ tone: 'info', text: t('activeExpiring', { label, date: fmt(r.expires_at), days }) })
    } else if (r.status === 'grace') {
      notes.push({ tone: 'warn', text: t('grace', { label, expired: fmt(r.expires_at), grace: fmt(r.grace_ends_at) }) })
    } else if (r.status === 'expired' && now - expires < 90 * 86400000) {
      notes.push({ tone: 'expired', text: t('expired', { label }) })
    }
  }

  if (notes.length === 0) return null

  return (
    <div className="mb-3 space-y-2 print:hidden">
      {notes.map((n) => (
        <div key={n.text} className={`border rounded-lg px-4 py-2 text-sm flex flex-wrap items-center justify-between gap-2 ${TONE[n.tone]}`}>
          <span>{n.text}</span>
          <a href="/settings/billing/addons" className="underline font-medium">{t('renew')}</a>
        </div>
      ))}
    </div>
  )
}