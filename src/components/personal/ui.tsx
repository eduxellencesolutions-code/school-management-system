import type { ReactNode } from 'react'

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (err) return <p className="text-sm text-red-600 break-words">{err}</p>
  if (ok) return <p className="text-sm text-green-700 break-words">{ok}</p>
  return null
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

export function Pill({ tone = 'gray', children }: { tone?: 'green' | 'amber' | 'gray' | 'blue' | 'red'; children: ReactNode }) {
  const tones = { green: 'bg-green-100 text-green-700', amber: 'bg-amber-100 text-amber-800', gray: 'bg-gray-100 text-gray-700', blue: 'bg-blue-100 text-blue-700', red: 'bg-red-100 text-red-700' }
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${tones[tone]}`}>{children}</span>
}

export function fmtNum(v: unknown, d = 2): string {
  const x = Number(v)
  return Number.isFinite(x) ? x.toLocaleString('en-NG', { maximumFractionDigits: d }) : '-'
}