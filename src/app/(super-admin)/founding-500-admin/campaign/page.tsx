'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const FILTERS: [string, string][] = [
  ['all', 'All enrolled schools'], ['ending_7', 'Ending within 7 days'], ['ending_14', 'Ending within 14 days'], ['ending_30', 'Ending within 30 days'],
  ['ended', 'Term already ended'], ['not_configured', 'Dates not configured'], ['incomplete', 'Incomplete readiness'],
]
const SIMPLE_KEYS = [
  ['support_whatsapp', 'Support WhatsApp number (international format, digits only)'],
  ['whatsapp_message', 'Prefilled WhatsApp message'],
  ['video_url', 'Demo video link (https; MP4, YouTube or Vimeo)'],
  ['video_poster_url', 'Video thumbnail image link (https)'],
  ['video_captions_url', 'Captions file link (https, .vtt) for MP4 videos'],
  ['hero_image_url', 'Hero image: a real screenshot of the application (https)'],
] as const

export default function FoundingCampaignPage() {
  const supabase = createClient()
  const [days, setDays] = useState(30)
  const [funnel, setFunnel] = useState<Row | null>(null)
  const [filter, setFilter] = useState('all')
  const [monitor, setMonitor] = useState<Row[]>([])
  const [pub, setPub] = useState<Row | null>(null)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [faqs, setFaqs] = useState<{ q: string; a: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const loadFunnel = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('get_founding_500_funnel', { p_days: days })
    if (e) setError(e.message); else { setError(null); setFunnel(data as Row) }
  }, [supabase, days])
  const loadMonitor = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('get_countdown_monitor', { p_filter: filter })
    if (e) setError(e.message); else setMonitor((data ?? []) as Row[])
  }, [supabase, filter])
  const loadContent = useCallback(async () => {
    const { data } = await supabase.rpc('get_founding_500_public')
    const p = (data ?? {}) as Row
    setPub(p)
    const c = (p.content ?? {}) as Row
    const v: Record<string, string> = {}
    SIMPLE_KEYS.forEach(([k]) => { v[k] = String(c[k] ?? '') })
    setVals(v)
    setFaqs(Array.isArray(c.faqs) ? c.faqs : [])
  }, [supabase])

  useEffect(() => { void loadFunnel() }, [loadFunnel])
  useEffect(() => { void loadMonitor() }, [loadMonitor])
  useEffect(() => { void loadContent().then(() => setLoading(false)) }, [loadContent])

  async function save(key: string, value: unknown) {
    const { error: e } = await supabase.rpc('set_founding_500_content', { p_key: key, p_value: value })
    if (e) { toast.error(e.message); return false }
    return true
  }
  async function saveAll() {
    setBusy(true)
    let ok = true
    for (const [k] of SIMPLE_KEYS) { if (!(await save(k, vals[k] ?? ''))) { ok = false; break } }
    if (ok) ok = await save('faqs', faqs.filter(f => f.q.trim() && f.a.trim()))
    setBusy(false)
    if (ok) { toast.success('Landing page content saved'); await loadContent() }
  }

  if (loading) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={14} className="animate-spin" /> Loading</div>
  const t = (funnel?.totals ?? {}) as Row

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="page-title mb-1">Founding 500 campaign</h1>
        <p className="page-subtitle">Landing page content, conversion funnel and school term countdowns.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Conversion funnel</h2>
          <select className="input w-40" aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[['Visitors', t.visitors], ['Video plays', t.video_plays], ['Join clicks', t.cta_clicks], ['WhatsApp clicks', t.whatsapp_clicks], ['Schools enrolled', funnel?.enrolled_in_period]].map(([l, v]) => (
            <div key={String(l)} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-ink-muted">{l}</p><p className="text-2xl font-bold">{v ?? 0}</p></div>
          ))}
        </div>
        <p className="text-xs text-ink-muted">Visitors and clicks count distinct browser sessions and respect Do Not Track. Enrolled schools come from payment-confirmed Founding 500 enrolments, so a visit or click is never counted as an enrolment. Enrolments cannot yet be attributed to a campaign source.</p>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>Visitors</th><th>Join clicks</th></tr></thead>
            <tbody>
              {((funnel?.by_source ?? []) as Row[]).map((s, i) => <tr key={i}><td>{s.source}</td><td>{s.medium}</td><td>{s.campaign}</td><td>{s.visitors}</td><td>{s.cta_clicks}</td></tr>)}
              {(funnel?.by_source ?? []).length === 0 && <tr><td colSpan={5} className="text-ink-muted">No visits recorded in this period.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">School term countdowns</h2>
          <select className="input w-56" aria-label="Filter" value={filter} onChange={e => setFilter(e.target.value)}>
            {FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>School</th><th>Slot</th><th>Current term</th><th>Term end</th><th>Remaining</th><th>Readiness</th></tr></thead>
            <tbody>
              {monitor.map(m => (
                <tr key={m.organization_id}>
                  <td>{m.school}</td><td>{m.slot ?? ''}</td><td>{m.term ?? 'Not set'}</td><td>{m.end_date ?? 'Not configured'}</td>
                  <td>{m.state === 'not_configured' ? 'Dates not set' : m.state === 'closed' ? 'Term closed' : m.state === 'ended' ? 'Term ended' : `${m.days_remaining} day(s)`}</td>
                  <td>{m.readiness_percent == null ? 'n/a' : `${m.readiness_percent}%`}</td>
                </tr>
              ))}
              {monitor.length === 0 && <tr><td colSpan={6} className="text-ink-muted">No schools match this filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-muted">Readiness is calculated only from checks the system can verify (scores entered and report cards generated and locked).</p>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Landing page content</h2>
        <p className="text-xs text-ink-muted">Public counter: {pub?.accepted ?? 0} / {pub?.max ?? 'not configured'}. The counter comes from enrolled schools and cannot be edited here. The video and WhatsApp buttons stay hidden until you add them.</p>
        {SIMPLE_KEYS.map(([k, label]) => (
          <label key={k} className="text-sm">{label}
            <input className="input mt-1 block w-full" value={vals[k] ?? ''} onChange={e => setVals({ ...vals, [k]: e.target.value })} />
          </label>
        ))}
        <h3 className="mt-2 text-sm font-semibold text-ink">Frequently asked questions</h3>
        <p className="text-xs text-ink-muted">Use {'{price}'} where the introductory fee should appear. Only publish answers that match the product and the approved offer.</p>
        {faqs.map((f, i) => (
          <div key={i} className="rounded-lg border border-slate-200 p-3 flex flex-col gap-2">
            <input className="input" aria-label={`Question ${i + 1}`} value={f.q} onChange={e => setFaqs(faqs.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} />
            <textarea className="input" rows={3} aria-label={`Answer ${i + 1}`} value={f.a} onChange={e => setFaqs(faqs.map((x, j) => j === i ? { ...x, a: e.target.value } : x))} />
            <div><button type="button" className="btn-ghost btn btn-sm" onClick={() => setFaqs(faqs.filter((_, j) => j !== i))}>Remove</button></div>
          </div>
        ))}
        <div className="flex gap-2">
          <button type="button" className="btn-secondary btn btn-sm" onClick={() => setFaqs([...faqs, { q: '', a: '' }])}>Add a question</button>
          <button type="button" className="btn-primary btn btn-sm" disabled={busy} onClick={() => void saveAll()}>Save content</button>
        </div>
      </section>
    </div>
  )
}
