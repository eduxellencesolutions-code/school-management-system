import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

type Loose = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const LINK: Record<string, Record<string, string>> = {
  solo_lecturer: { dates_missing: '/solo-lecturer/sessions', ending_soon: '/solo-lecturer/courses', finalise_courses: '/solo-lecturer/courses', generate_report: '/solo-lecturer/reports', add_next_period: '/solo-lecturer/sessions' },
  student: { dates_missing: '/my-academics/semesters', ending_soon: '/my-academics/semesters', generate_report: '/my-academics/reports' },
}
const ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 }

export default async function AttentionBanner({ c, kind }: { c: Loose; kind: 'solo_lecturer' | 'student' }) {
  const t = await getTranslations('attentionBanner')
  const { data } = await c.rpc('personal_attention_items')
  const items = ((data ?? []) as any[]).sort((a, b) => (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3)).slice(0, 5)
  if (items.length === 0) return null
  return (
    <div className="card p-4 flex flex-col gap-2 border-l-4 border-amber-400">
      <p className="font-semibold text-sm text-ink">{t('heading')}</p>
      <ul className="text-sm flex flex-col gap-1">
        {items.map(i => (
          <li key={`${i.kind}-${i.id}`}>
            <Link href={LINK[kind][i.kind] ?? '#'} className="hover:underline"><strong>{i.label}:</strong> {i.message}</Link>
            {i.due && <span className="text-xs text-ink-faint">{t('endDate', { due: i.due })}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}