'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { CountdownDisplay, type Countdown } from '@/components/term/TermCountdown'

type Row = Record<string, any>
const STATUS: Record<string, string> = { complete: 'Completed', pending: 'Pending', attention: 'Attention required', not_applicable: 'Not applicable' }
const STATUS_CLASS: Record<string, string> = {
  complete: 'bg-green-100 text-green-800', pending: 'bg-slate-100 text-slate-700', attention: 'bg-amber-100 text-amber-900', not_applicable: 'bg-slate-50 text-slate-500',
}

export default function TermOverviewPage() {
  const supabase = createClient()
  const [cd, setCd] = useState<Countdown | null>(null)
  const [ready, setReady] = useState<Row | null>(null)
  const [history, setHistory] = useState<Row[]>([])
  const [terms, setTerms] = useState<Row[]>([])
  const [rem, setRem] = useState<{ offsets: number[]; in_app: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ start: '', end: '', reason: '' })
  const [offsetsText, setOffsetsText] = useState('')

  const load = useCallback(async () => {
    const { data: c, error: e } = await supabase.rpc('get_term_countdown')
    if (e) { setError(e.message); setLoading(false); return }
    const d = c as Countdown
    setCd(d)
    setForm(f => ({ ...f, start: d.start_date ?? f.start, end: d.end_date ?? f.end }))
    const [r, t] = await Promise.all([
      supabase.rpc('get_term_readiness'),
      supabase.from('terms').select('id, name, start_date, end_date, status, closed_at').order('start_date', { ascending: false }),
    ])
    setReady((r.data ?? null) as Row | null)
    setTerms((t.data ?? []) as Row[])
    if (d.can_edit) {
      const [s, h] = await Promise.all([
        supabase.rpc('get_term_reminder_settings'),
        d.term_id ? supabase.rpc('get_term_date_history', { p_term_id: d.term_id }) : Promise.resolve({ data: [] as Row[] }),
      ])
      if (s.data) { setRem(s.data as any); setOffsetsText(((s.data as any).offsets as number[]).join(', ')) }
      setHistory((h.data ?? []) as Row[])
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => { void load() }, [load])

  async function saveDates(e: React.FormEvent) {
    e.preventDefault()
    if (!cd?.term_id) return
    setBusy(true)
    const { error: err } = await supabase.rpc('set_term_dates', { p_term_id: cd.term_id, p_start: form.start, p_end: form.end, p_reason: form.reason || null })
    setBusy(false)
    if (err) { toast.error(err.message); return }
    toast.success('Term dates saved. Your countdown has been updated.')
    setForm(f => ({ ...f, reason: '' }))
    await load()
  }

  async function saveReminders() {
    const offsets = offsetsText.split(/[ ,]+/).filter(Boolean).map(Number)
    if (offsets.some(n => !Number.isInteger(n))) { toast.error('Enter whole numbers separated by commas'); return }
    setBusy(true)
    const { error: err } = await supabase.rpc('set_term_reminder_settings', { p_offsets: offsets, p_in_app: rem?.in_app ?? true })
    setBusy(false)
    if (err) toast.error(err.message); else { toast.success('Reminder settings saved'); await load() }
  }

  if (loading) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={14} className="animate-spin" /> Loading</div>
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title mb-1">Term overview</h1>
        <p className="page-subtitle">Your term countdown, term-end readiness and academic calendar.</p>
      </div>

      {cd && <CountdownDisplay data={cd} />}

      {cd?.can_edit && cd.term_id && (
        <form onSubmit={saveDates} className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">Term dates</h2>
          <p className="text-xs text-ink-muted">The term end date is what the countdown counts down to. It is separate from payment dates and your results publication date.</p>
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">Start date<input type="date" required className="input mt-1 block" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label>
            <label className="text-sm">End date<input type="date" required className="input mt-1 block" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></label>
          </div>
          <label className="text-sm">Reason for the change (required when you change an existing end date)
            <textarea className="input mt-1 block w-full" rows={2} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} />
          </label>
          <div><button className="btn-primary btn btn-sm" disabled={busy || !form.end || !form.start}>Save term dates</button></div>
        </form>
      )}
      {cd?.state === 'not_configured' && cd.can_edit && !cd.term_id && (
        <p className="text-sm text-slate-700">You have not set a current term yet. <Link href="/settings/academic" className="font-medium underline">Create your session and term, and make it current</Link>, then return here to give it an end date.</p>
      )}

      <section id="readiness" className="card p-5 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">Term-end readiness</h2>
          {ready?.percent != null && <span className="text-sm font-semibold text-ink">{ready.percent}% ready</span>}
        </div>
        {ready?.basis && <p className="text-xs text-ink-muted">{ready.basis}</p>}
        <ul className="space-y-2">
          {((ready?.items ?? []) as Row[]).map(i => (
            <li key={i.key} className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[i.status] ?? ''}`}>{STATUS[i.status] ?? i.status}</span>
              <span className="font-medium text-ink">{i.label}</span>
              <span className="text-ink-muted">{i.detail}</span>
            </li>
          ))}
          {(ready?.items ?? []).length === 0 && <li className="text-sm text-ink-muted">Readiness appears once your current term is set.</li>}
        </ul>
        <p className="text-xs text-ink-muted">A countdown reaching zero does not mean your academic work is complete. These checks are calculated from your school records.</p>
      </section>

      {cd?.can_edit && rem && (
        <section className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">Term-end reminders</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rem.in_app} onChange={e => setRem({ ...rem, in_app: e.target.checked })} /> Send in-app reminders to school administrators</label>
          <label className="text-sm">Days before the term ends (comma separated; 0 is the end date)
            <input className="input mt-1 block w-full max-w-sm" value={offsetsText} onChange={e => setOffsetsText(e.target.value)} />
          </label>
          <div><button className="btn-secondary btn btn-sm" disabled={busy} onClick={() => void saveReminders()}>Save reminder settings</button></div>
          <p className="text-xs text-ink-muted">Each reminder is sent once per term. If you change the end date, reminders that are still ahead are recalculated.</p>
        </section>
      )}

      {cd?.can_edit && history.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-2 text-sm font-semibold text-ink">Date change history</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h, i) => (
              <li key={i}>
                {new Date(h.at).toLocaleString('en-NG')} - {h.by ?? 'A school administrator'} changed the end date from {h.old?.end_date ?? 'not set'} to {h.new?.end_date}
                {h.new?.reason ? ` (${h.new.reason})` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-2 text-sm font-semibold text-ink">Academic calendar</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Term</th><th>Starts</th><th>Ends</th><th>Status</th></tr></thead>
            <tbody>
              {terms.map(t => <tr key={t.id}><td>{t.name}</td><td>{t.start_date ?? 'Not set'}</td><td>{t.end_date ?? 'Not set'}</td><td>{t.closed_at ? 'Closed' : (t.status ?? 'Open')}</td></tr>)}
              {terms.length === 0 && <tr><td colSpan={4} className="text-ink-muted">No terms yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
