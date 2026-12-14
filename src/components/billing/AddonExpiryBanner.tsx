import { createClient } from '@/lib/supabase/server'

const LABEL: Record<string, string> = { custom_domain: 'Custom Domain', white_label: 'White-Label' }
const fmt = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const TONE: Record<string, string> = {
  info: 'bg-blue-50 border-blue-200 text-blue-800',
  warn: 'bg-yellow-50 border-yellow-200 text-yellow-800',
  expired: 'bg-red-50 border-red-200 text-red-800',
}

export default async function AddonExpiryBanner() {
  const supabase: any = await createClient()
  const { data } = await supabase.rpc('get_my_addons')
  const rows: any[] = data ?? []
  const now = Date.now()
  const notes: { tone: string; text: string }[] = []

  for (const r of rows) {
    if (r.included_via || !r.expires_at) continue
    const label = LABEL[r.addon] ?? r.addon
    const expires = new Date(r.expires_at).getTime()
    if (r.status === 'active') {
      const days = Math.ceil((expires - now) / 86400000)
      if (days <= 30) notes.push({ tone: 'info', text: `Your ${label} add-on expires on ${fmt(r.expires_at)} (${days} day${days === 1 ? '' : 's'} left).` })
    } else if (r.status === 'grace') {
      notes.push({ tone: 'warn', text: `Your ${label} add-on expired on ${fmt(r.expires_at)}. It stays active until ${fmt(r.grace_ends_at)}, then switches off.` })
    } else if (r.status === 'expired' && now - expires < 90 * 86400000) {
      notes.push({ tone: 'expired', text: `Your ${label} add-on has expired and is switched off. Your saved settings are kept and return when you renew.` })
    }
  }

  if (notes.length === 0) return null

  return (
    <div className="mb-3 space-y-2 print:hidden">
      {notes.map((n) => (
        <div key={n.text} className={`border rounded-lg px-4 py-2 text-sm flex flex-wrap items-center justify-between gap-2 ${TONE[n.tone]}`}>
          <span>{n.text}</span>
          <a href="/settings/billing/addons" className="underline font-medium">Renew</a>
        </div>
      ))}
    </div>
  )
}
