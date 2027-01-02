'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
type Faq = { q: string; a: string }
const BLANK = { account_type: '', institution: '', country: '', referral_code: '', from: '', to: '', payment_status: '', account_status: '' }
const FAQ_SECTIONS: [string, string][] = [['solo_lecturer', 'Solo Lecturer'], ['student', 'Student Academic Companion'], ['postgraduate', 'Postgraduate Academic Tracker']]
const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }
const money = (n: unknown, cur: string) => `${SYMBOL[cur] ?? cur + ' '}${Number(n ?? 0).toLocaleString('en-NG')}`
const pct = (a: unknown, b: unknown) => (Number(b) > 0 ? `${Math.round((100 * Number(a ?? 0)) / Number(b))}%` : '-')

export default function PersonalAdminPage() {
  const supabase = createClient()
  const [form, setForm] = useState({ ...BLANK })
  const [applied, setApplied] = useState({ ...BLANK })
  const [ov, setOv] = useState<Row | null>(null)
  const [accounts, setAccounts] = useState<Row | null>(null)
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [accError, setAccError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [faqs, setFaqs] = useState<Record<string, Faq[]>>({})
  const [support, setSupport] = useState({ whatsapp: '', message: '', email: '' })
  const [busy, setBusy] = useState('')

  const filters = useCallback(() => Object.fromEntries(Object.entries(applied).filter(([, v]) => String(v).trim() !== '')), [applied])
  const loadOverview = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_personal_overview', { p_filters: filters() })
    if (e) setError(e.message); else { setError(null); setOv(data as Row) }
  }, [supabase, filters])
  const loadAccounts = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_personal_accounts', { p_filters: filters(), p_limit: 25, p_offset: offset })
    if (e) setAccError(e.message); else { setAccError(null); setAccounts(data as Row) }
  }, [supabase, filters, offset])
  const loadContent = useCallback(async () => {
    const { data } = await supabase.rpc('get_personal_site_content')
    const c = (data ?? {}) as Row
    setFaqs({ solo_lecturer: c.faqs?.solo_lecturer ?? [], student: c.faqs?.student ?? [], postgraduate: c.faqs?.postgraduate ?? [] })
    setSupport({ whatsapp: c.support?.whatsapp ?? '', message: c.support?.message ?? '', email: c.support?.email ?? '' })
  }, [supabase])

  useEffect(() => { void loadOverview().then(() => setLoading(false)) }, [loadOverview])
  useEffect(() => { void loadAccounts() }, [loadAccounts])
  useEffect(() => { void loadContent() }, [loadContent])

  async function saveContent(key: string, value: unknown, label: string) {
    setBusy(key)
    const { error: e } = await supabase.rpc('admin_set_personal_site_content', { p_key: key, p_value: value })
    setBusy('')
    if (e) toast.error(e.message); else { toast.success(`${label} saved`); await loadContent() }
  }

  if (loading) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={14} className="animate-spin" /> Loading</div>
  if (error) return <div className="max-w-xl p-6 text-sm text-red-600">{error === 'Not authorized' ? 'You do not have access to the personal products administration.' : error}</div>
  const o = (ov ?? {}) as Row
  const fl = (o.funnel?.solo_lecturer ?? {}) as Row
  const fs = (o.funnel?.student ?? {}) as Row
  const cell = 'px-3 py-1.5'

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="page-title mb-1">Solo Lecturer and Student accounts</h1>
        <p className="page-subtitle">Aggregate figures for the personal products. Private grades, scores and reports are never shown here.</p>
      </div>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Filters</h2>
        <div className="grid gap-2 sm:grid-cols-4">
          <select className="input" value={form.account_type} onChange={e => setForm({ ...form, account_type: e.target.value })} aria-label="Signup type"><option value="">All signup types</option><option value="solo_lecturer">Solo Lecturer</option><option value="student">Student</option></select>
          <input className="input" placeholder="Institution contains" value={form.institution} onChange={e => setForm({ ...form, institution: e.target.value })} />
          <input className="input" placeholder="Country code, e.g. NG" maxLength={2} value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} />
          <input className="input" placeholder="Referral ID" value={form.referral_code} onChange={e => setForm({ ...form, referral_code: e.target.value })} />
          <label className="text-xs text-ink-muted flex flex-col gap-1">Registered from<input type="date" className="input" value={form.from} onChange={e => setForm({ ...form, from: e.target.value })} /></label>
          <label className="text-xs text-ink-muted flex flex-col gap-1">Registered to<input type="date" className="input" value={form.to} onChange={e => setForm({ ...form, to: e.target.value })} /></label>
          <select className="input self-end" value={form.payment_status} onChange={e => setForm({ ...form, payment_status: e.target.value })} aria-label="Payment status"><option value="">Paid and unpaid</option><option value="paid">Has paid</option><option value="unpaid">Has not paid</option></select>
          <select className="input self-end" value={form.account_status} onChange={e => setForm({ ...form, account_status: e.target.value })} aria-label="Account status"><option value="">Active and inactive</option><option value="active">Signed in within 30 days</option><option value="inactive">Not signed in for 30 days</option></select>
        </div>
        <div className="flex gap-2"><button className="btn-primary btn btn-sm" onClick={() => { setOffset(0); setApplied({ ...form }) }}>Apply</button><button className="btn-secondary btn btn-sm" onClick={() => { setForm({ ...BLANK }); setOffset(0); setApplied({ ...BLANK }) }}>Clear</button></div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Accounts', o.accounts?.total], ['Solo Lecturers', o.accounts?.solo_lecturer], ['Students', o.accounts?.student], ['Active in 30 days', o.accounts?.active_30_days],
          ['Undergraduate students', o.students?.undergraduate], ['Postgraduate students', o.students?.postgraduate], ['Reports generated', Number(o.reports?.lecturer_generated ?? 0) + Number(o.reports?.student_generated ?? 0)], ['Paid terms and semesters', o.reports?.paid_periods]].map(([l, v]) => (
          <div key={String(l)} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-ink-muted">{l}</p><p className="text-2xl font-bold">{String(v ?? 0)}</p></div>
        ))}
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Conversion</h2>
        <div className="overflow-x-auto"><table className="table w-full text-sm">
          <thead><tr><th>Solo Lecturer step</th><th>Accounts</th><th>Of signups</th><th>Student step</th><th>Accounts</th><th>Of signups</th></tr></thead>
          <tbody>
            {[['Signed up', 'signed_up', 'Signed up', 'signed_up'], ['Added a course', 'added_a_course', 'Added a semester', 'added_a_semester'], ['Finalised a course', 'finalised_a_course', 'Added a course', 'added_a_course'], ['Generated a report', 'generated_a_report', 'Generated a report', 'generated_a_report'], ['Paid', 'paid', 'Paid', 'paid']].map(([ll, lk, sl, sk]) => (
              <tr key={ll}><td>{ll}</td><td>{fl[lk] ?? 0}</td><td>{pct(fl[lk], fl.signed_up)}</td><td>{sl}</td><td>{fs[sk] ?? 0}</td><td>{pct(fs[sk], fs.signed_up)}</td></tr>
            ))}
          </tbody></table></div>
        <p className="text-xs text-ink-muted">Report opportunities not yet paid: {o.reports?.ready_unpaid_lecturer_terms ?? 0} finalised lecturer term(s) and {o.reports?.ready_unpaid_student_semesters ?? 0} student semester(s) with courses and no payment. These are periods that could generate a report, not recorded payment attempts.</p>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Revenue</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div><p className="text-xs font-medium text-ink-muted mb-1">By product</p><ul className="text-sm">{((o.revenue?.by_product ?? []) as Row[]).map((r, i) => <li key={i}>{r.product === 'solo_lecturer_term' ? 'Solo Lecturer terms' : 'Student semesters'}: {money(r.total, r.currency)} ({r.n})</li>)}{(o.revenue?.by_product ?? []).length === 0 && <li className="text-ink-muted">No payments yet.</li>}</ul></div>
          <div><p className="text-xs font-medium text-ink-muted mb-1">By academic period</p><ul className="text-sm">{((o.revenue?.by_period ?? []) as Row[]).slice(0, 10).map((r, i) => <li key={i}>{r.period}: {money(r.total, r.currency)} ({r.n})</li>)}</ul></div>
          <div><p className="text-xs font-medium text-ink-muted mb-1">By month</p><ul className="text-sm">{((o.revenue?.by_month ?? []) as Row[]).map((r, i) => <li key={i}>{r.month}: {money(r.total, r.currency)} ({r.n})</li>)}</ul></div>
        </div>
        <p className="text-xs text-ink-muted">Currencies are never added together. Figures cover active entitlements of the accounts matching the filters.</p>
      </section>

      <section className="card p-5 grid gap-4 md:grid-cols-3">
        <div><p className="text-xs font-medium text-ink-muted mb-1">Students by institution</p><ul className="text-sm">{((o.students?.by_institution ?? []) as Row[]).map((r, i) => <li key={i}>{r.name}: {r.n}</li>)}</ul></div>
        <div><p className="text-xs font-medium text-ink-muted mb-1">Students by programme</p><ul className="text-sm">{((o.students?.by_programme ?? []) as Row[]).map((r, i) => <li key={i}>{r.name}: {r.n}</li>)}</ul></div>
        <div><p className="text-xs font-medium text-ink-muted mb-1">Referral attribution</p><ul className="text-sm">{((o.referrals?.by_code ?? []) as Row[]).map((r, i) => <li key={i}>{r.name}: {r.n}</li>)}</ul>
          <p className="text-xs text-ink-muted mt-2">{((o.referrals?.by_source ?? []) as Row[]).map(r => `${r.name}: ${r.n}`).join(' | ')}</p>
          <p className="text-xs font-medium text-ink-muted mt-3 mb-1">Countries</p><ul className="text-sm">{((o.by_country ?? []) as Row[]).map((r, i) => <li key={i}>{r.name}: {r.n}</li>)}</ul></div>
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Accounts</h2>
        {accError ? <p className="text-sm text-ink-muted">{accError === 'Not authorized' ? 'The account list is for super administrators only. Each time it is opened, the action is logged.' : accError}</p> : (
          <>
            <div className="overflow-x-auto"><table className="table w-full text-sm">
              <thead><tr><th>Name</th><th>Email</th><th>Type</th><th>Institution</th><th>Country</th><th>Registered</th><th>Last sign-in</th><th>Referral</th><th>Paid</th><th>Reports</th></tr></thead>
              <tbody>{((accounts?.rows ?? []) as Row[]).map(r => (
                <tr key={r.user_id}><td className={cell}>{r.name}</td><td className={cell}>{r.email}</td><td className={cell}>{r.account_type === 'solo_lecturer' ? 'Lecturer' : 'Student'}</td><td className={cell}>{r.institution ?? '-'}</td><td className={cell}>{r.country ?? '-'}</td>
                  <td className={cell}>{new Date(r.created_at).toLocaleDateString('en-NG')}</td><td className={cell}>{r.last_sign_in_at ? new Date(r.last_sign_in_at).toLocaleDateString('en-NG') : '-'}</td><td className={cell}>{r.referral_code ?? '-'}</td><td className={cell}>{r.paid_periods}</td><td className={cell}>{r.report_count}</td></tr>
              ))}{((accounts?.rows ?? []) as Row[]).length === 0 && <tr><td colSpan={10} className="text-ink-muted px-3 py-3">No accounts match.</td></tr>}</tbody>
            </table></div>
            <div className="flex items-center gap-3 text-sm"><button className="btn-secondary btn btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>Previous</button>
              <span className="text-xs text-ink-muted">{Number(accounts?.total ?? 0) === 0 ? 0 : offset + 1} to {Math.min(offset + 25, Number(accounts?.total ?? 0))} of {accounts?.total ?? 0}</span>
              <button className="btn-secondary btn btn-sm" disabled={offset + 25 >= Number(accounts?.total ?? 0)} onClick={() => setOffset(offset + 25)}>Next</button></div>
          </>
        )}
      </section>

      <section className="card p-5 flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-ink">Public pages: support contact</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className="input" placeholder="WhatsApp number, digits only e.g. 2348012345678" value={support.whatsapp} onChange={e => setSupport({ ...support, whatsapp: e.target.value })} />
          <input className="input" placeholder="Prefilled WhatsApp message" value={support.message} onChange={e => setSupport({ ...support, message: e.target.value })} />
          <input className="input" placeholder="Support email (optional)" value={support.email} onChange={e => setSupport({ ...support, email: e.target.value })} />
        </div>
        <p className="text-xs text-ink-muted">If the WhatsApp number is left empty, the Founding 500 campaign number is used.</p>
        <div><button className="btn-primary btn btn-sm" disabled={busy === 'support'} onClick={() => saveContent('support', support, 'Support details')}>Save support details</button></div>
      </section>

      {FAQ_SECTIONS.map(([key, label]) => (
        <section key={key} className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">FAQs: {label}</h2>
          {(faqs[key] ?? []).map((f, i) => (
            <div key={i} className="flex flex-col gap-1 border border-slate-200 rounded p-2">
              <input className="input" placeholder="Question" value={f.q} onChange={e => setFaqs({ ...faqs, [key]: faqs[key].map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
              <textarea className="input" rows={2} placeholder="Answer" value={f.a} onChange={e => setFaqs({ ...faqs, [key]: faqs[key].map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
              <button className="text-xs text-red-600 self-start hover:underline" onClick={() => setFaqs({ ...faqs, [key]: faqs[key].filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <div className="flex gap-2"><button className="btn-secondary btn btn-sm" onClick={() => setFaqs({ ...faqs, [key]: [...(faqs[key] ?? []), { q: '', a: '' }] })}>Add FAQ</button>
            <button className="btn-primary btn btn-sm" disabled={busy === `faqs_${key}`} onClick={() => saveContent(`faqs_${key}`, (faqs[key] ?? []).filter(f => f.q.trim() && f.a.trim()), `${label} FAQs`)}>Save FAQs</button></div>
        </section>
      ))}
    </div>
  )
}