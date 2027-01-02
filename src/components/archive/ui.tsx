import type { ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, MinusCircle, Circle } from 'lucide-react'
import { useTranslations as useTx } from 'next-intl'

export type Tone = 'green' | 'amber' | 'gray' | 'blue'

const TONES: Record<Tone, string> = {
  green: 'bg-green-100 text-green-700',
  amber: 'bg-amber-100 text-amber-800',
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-100 text-blue-700',
}

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${TONES[tone]}`}>
      {children}
    </span>
  )
}

export function fmtDate(d?: string | null): string {
  if (!d) return '-'
  const dt = new Date(d)
  return Number.isNaN(dt.getTime())
    ? '-'
    : dt.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function termBadges(t: { status?: string; is_current?: boolean; had_exceptions?: boolean }) {
  const out: { label: string; tone: Tone }[] = []
  if (t.status === 'archived') out.push({ label: 'Archived', tone: 'gray' })
  else if (t.status === 'closed') out.push({ label: 'Closed', tone: 'gray' })
  else if (t.status === 'upcoming' && !t.is_current) out.push({ label: 'Upcoming', tone: 'blue' })
  else out.push({ label: t.is_current ? 'Active' : 'Open', tone: 'green' })
  if ((t.status === 'closed' || t.status === 'archived') && t.had_exceptions) {
    out.push({ label: 'Incomplete', tone: 'amber' })
  }
  return out
}

const buildSTATUS_LABEL = (tx: (key: any) => string): Record<string, string> => ({
  complete: tx('completed'),
  incomplete: tx('incomplete'),
  attention: tx('attentionRequired'),
  not_applicable: tx('notApplicable'),
})

export function ReadinessRow({ item }: { item: { key: string; label: string; status: string; detail?: string } }) {
  const tx = useTx('auto.componentsArchiveUi')
  const STATUS_LABEL = buildSTATUS_LABEL(tx)
  const icon =
    item.status === 'complete' ? <CheckCircle2 size={16} className="text-green-600 shrink-0" /> :
    item.status === 'incomplete' ? <AlertTriangle size={16} className="text-amber-600 shrink-0" /> :
    item.status === 'attention' ? <AlertTriangle size={16} className="text-red-600 shrink-0" /> :
    item.status === 'not_applicable' ? <MinusCircle size={16} className="text-gray-400 shrink-0" /> :
    <Circle size={16} className="text-gray-400 shrink-0" />
  return (
    <li className="flex items-start gap-3 py-2">
      {icon}
      <div className="flex-1">
        <p className="text-sm text-ink">{item.label}</p>
        {item.detail && <p className="text-xs text-ink-muted">{item.detail}</p>}
      </div>
      <span className="text-xs text-ink-muted whitespace-nowrap">{STATUS_LABEL[item.status] ?? item.status}</span>
    </li>
  )
}