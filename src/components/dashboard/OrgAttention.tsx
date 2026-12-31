import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getTranslations } from 'next-intl/server'

const ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 }

export default async function OrgAttention() {
  const t = await getTranslations('attention')
  const supabase = await createClient()
  const { data } = await (supabase as any).rpc('org_attention_items')
  const items = ((data ?? []) as any[]).sort((a, b) => (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3)).slice(0, 5)
  if (items.length === 0) return null
  return (
    <div className="card p-4 flex flex-col gap-2 border-l-4 border-amber-400">
      <p className="font-semibold text-sm text-ink">{t('heading')}</p>
      <ul className="text-sm flex flex-col gap-1">
        {items.map((i: any) => (
          <li key={`${i.kind}-${i.id}`}>
            <Link href={i.href ?? '/settings/academic'} className="hover:underline"><strong>{i.label}:</strong> {i.message}</Link>
          </li>
        ))}
      </ul>
    </div>
  )
}