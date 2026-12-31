import Link from 'next/link'
import type { ReactNode } from 'react'
import { useTranslations as useTx } from 'next-intl'

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  const tx = useTx('auto.componentsHrUi')
  if (err) return <p className="text-sm text-red-600">{err}</p>
  if (ok) return <p className="text-sm text-green-700">{ok === '1' ? tx('saved') : ok}</p>
  return null
}

export function NoAccess({ message }: { message?: string }) {
  const tx = useTx('auto.componentsHrUi')
  return (
    <div className="card p-6 text-sm text-ink-muted">
      {message ?? tx('youDoNotHaveAccess')}
    </div>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card p-5 flex flex-col gap-3">
      <div>
        <h2 className="font-semibold text-sm text-ink">{title}</h2>
        {hint && <p className="text-xs text-ink-faint">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

const TONES: Record<string, string> = {
  green: 'bg-green-100 text-green-700', amber: 'bg-amber-100 text-amber-800', gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-100 text-blue-700', red: 'bg-red-100 text-red-700',
}

export function Pill({ tone = 'gray', children }: { tone?: 'green' | 'amber' | 'gray' | 'blue' | 'red'; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${TONES[tone]}`}>{children}</span>
}

export function statusTone(status: string): 'green' | 'amber' | 'gray' | 'blue' | 'red' {
  if (['active', 'published', 'approved', 'effective', 'resolved'].includes(status)) return 'green'
  if (['recommended', 'in_review', 'pending_approval', 'eligible', 'scheduled', 'on_leave', 'seconded', 'open'].includes(status)) return 'blue'
  if (['deferred', 'draft', 'suspended'].includes(status)) return 'amber'
  if (['rejected', 'declined', 'terminated', 'deceased'].includes(status)) return 'red'
  return 'gray'
}

export function label(s: string | null | undefined): string {
  return String(s ?? '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
}

export function fmt(d?: string | null): string {
  if (!d) return '-'
  const dt = new Date(d)
  return Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function HrNav({ current }: { current: 'staff' | 'promotions' | 'establishment' | 'directory' | 'career' }) {
  const tx = useTx('auto.componentsHrUi')
  const items = [
    { key: 'staff', href: '/hr', text: tx('staff') },
    { key: 'promotions', href: '/hr/promotions', text: tx('promotions') },
    { key: 'establishment', href: '/hr/establishment', text: tx('establishment') },
    { key: 'directory', href: '/hr/directory', text: tx('directory') },
    { key: 'career', href: '/hr/my-career', text: tx('myCareer') },
  ]
  return (
    <nav className="flex flex-wrap gap-2 text-sm">
      {items.map(i => (
        <Link key={i.key} href={i.href} className={`px-3 py-1.5 rounded ${current === i.key ? 'bg-brand-50 text-brand-700 font-medium' : 'text-ink-muted hover:bg-surface-50'}`}>{i.text}</Link>
      ))}
    </nav>
  )
}