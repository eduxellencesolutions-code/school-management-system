"use client"

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Created = { id: string; name: string; staffNumber: string; role: string; code: string; expiresAt: string }
type Problem = { row: number; name: string; reason: string }
type Summary = { received: number; created: number; duplicates: number; rejected: number }
type Invite = {
  id: string; full_name: string; staff_number: string; email: string | null; phone: string | null
  intended_role: string; effective_status: 'pending' | 'redeemed' | 'revoked' | 'expired'
  expires_at: string; created_at: string; redeemed_at: string | null
}
type Rec = { name: string; email: string; phone: string; staffNumber: string; role: string }

const ROLES = ['teacher', 'lecturer', 'assistant', 'principal']
const HEAD_TITLES: Record<string, string> = { university: 'Vice-Chancellor', polytechnic: 'Rector', college_of_education: 'Provost', monotechnic: 'Rector / Provost', institute: 'Director', other: 'Head of institution' }
const ROLE_ALIASES: Record<string, string> = { 'vice-chancellor': 'principal', 'vice chancellor': 'principal', vc: 'principal', rector: 'principal', provost: 'principal', director: 'principal', 'assistant lecturer': 'assistant', 'graduate assistant': 'assistant', 'teaching assistant': 'assistant', 'senior lecturer': 'lecturer', professor: 'lecturer', reader: 'lecturer', instructor: 'teacher' }
function normaliseRole(v: string): string { const k = v.trim().toLowerCase(); return ROLE_ALIASES[k] ?? k }
function roleLabel(role: string, higher: boolean, category: string): string {
  if (!higher) return role
  if (role === 'principal') return HEAD_TITLES[category] ?? 'Head of institution'
  if (role === 'lecturer') return 'Lecturer'
  if (role === 'assistant') return 'Assistant lecturer'
  if (role === 'teacher') return 'Teaching staff'
  return role
}
const TEMPLATE = 'name,staff_id,role,email,phone\nAmina Yusuf,T-001,teacher,amina@example.com,+2348012345678\nJohn Okoro,T-002,lecturer,,\n'
const HIGHER_TEMPLATE = 'name,staff_id,role,email,phone\nAmina Yusuf,S-001,lecturer,amina@example.com,+2348012345678\nJohn Okoro,S-002,assistant lecturer,,\nGrace Bello,S-003,senior lecturer,grace@example.com,\n'

function parseCsv(input: string): string[][] {
  const t = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => { row.push(cell); cell = ''; if (row.some(x => x.trim())) rows.push(row); row = [] }
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; endRow() }
    else cell += c
  }
  endRow()
  return rows
}

function toRecords(text: string, defaultRole: string): { records: Rec[]; error?: string } {
  const rows = parseCsv(text)
  if (rows.length < 2) return { records: [], error: 'The file has no staff rows.' }
  const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '')
  const idx: Record<string, number> = {}
  rows[0].forEach((h, i) => {
    const k = key(h)
    if (['name', 'fullname', 'staffname'].includes(k)) idx.name = i
    else if (['staffid', 'staffnumber', 'staffno', 'id', 'employeeid'].includes(k)) idx.staffNumber = i
    else if (['role', 'position'].includes(k)) idx.role = i
    else if (['email', 'emailaddress'].includes(k)) idx.email = i
    else if (['phone', 'mobile', 'telephone', 'phonenumber'].includes(k)) idx.phone = i
  })
  if (idx.name === undefined || idx.staffNumber === undefined) {
    return { records: [], error: 'The file needs "name" and "staff_id" columns. Download the template to see the layout.' }
  }
  const get = (r: string[], k: string) => (idx[k] === undefined ? '' : (r[idx[k]] ?? '').trim())
  const records = rows.slice(1).map(r => ({
    name: get(r, 'name'), staffNumber: get(r, 'staffNumber'),
    role: normaliseRole(get(r, 'role') || defaultRole), email: get(r, 'email'), phone: get(r, 'phone'),
  }))
  const bad = records.findIndex(r => /^\d(\.\d+)?e\+?\d+$/i.test(r.phone.trim()))
  if (bad >= 0) return { records: [], error: `Row ${bad + 2}: the phone number "${records[bad].phone}" was changed by Excel. Format the phone column as Text, type the numbers again, and save as CSV.` }
  return { records }
}

export default function StaffInvitationsPage() {
  const [orgName, setOrgName] = useState('')
  const [higher, setHigher] = useState(false)
  const [category, setCategory] = useState('')
  const [logo, setLogo] = useState<string | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [defaultRole, setDefaultRole] = useState('teacher')
  const [days, setDays] = useState(7)
  const [emailIt, setEmailIt] = useState(true)
  const [smsIt, setSmsIt] = useState(false)
  const [delivery, setDelivery] = useState<{ name: string; ok: boolean; note: string }[]>([])
  const [parsed, setParsed] = useState<Rec[]>([])
  const [fileName, setFileName] = useState('')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [duplicates, setDuplicates] = useState<Problem[]>([])
  const [rejected, setRejected] = useState<Problem[]>([])
  const [generated, setGenerated] = useState<Created[]>([])
  const [single, setSingle] = useState<Rec>({ name: '', email: '', phone: '', staffNumber: '', role: 'teacher' })

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/staff-invitations', { cache: 'no-store' })
    if (res.ok) setInvites((await res.json()).invitations ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const supabase = createClient()
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: me } = await supabase.from('users').select('organization_id').eq('id', user.id).maybeSingle()
      if (!me?.organization_id) return
      const { data: org } = await supabase.from('organizations').select('*').eq('id', me.organization_id).maybeSingle()
      const o = (org ?? {}) as Record<string, unknown>
      setOrgName(String(o.name ?? ''))
      const { data: setup, error: setupErr } = await supabase.rpc('get_institution_setup')
      if (!setupErr && setup) {
        setHigher(true); setCategory(String((setup as any).profile?.category ?? ''))
        setDefaultRole('lecturer'); setSingle(s => ({ ...s, role: 'lecturer' }))
      }
      const l = o.logo_url ?? o.logo
      setLogo(typeof l === 'string' && l ? l : null)
    })()
  }, [load])

  async function generate(records: Rec[]) {
    setBusy(true); setMessage(null)
    try {
      const res = await fetch('/api/admin/staff-invitations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records, expiresInDays: days, send: { email: emailIt, sms: smsIt } }),
      })
      const data = await res.json()
      if (!res.ok) { setMessage(data.error ?? 'Something went wrong.'); return }
      setSummary(data.summary); setDelivery(data.delivery ?? []); setDuplicates(data.duplicates ?? []); setRejected(data.rejected ?? [])
      setGenerated(prev => [...(data.created ?? []), ...prev])
      setParsed([]); setFileName('')
      await load()
    } finally { setBusy(false) }
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setMessage(null); setSummary(null)
    const { records, error } = toRecords(await file.text(), defaultRole)
    if (error) { setMessage(error); setParsed([]); return }
    setParsed(records); setFileName(file.name)
  }

  async function act(id: string, action: 'revoke' | 'reissue') {
    if (action === 'revoke' && !confirm('Cancel this invitation? The code will stop working.')) return
    setBusy(true); setMessage(null)
    try {
      const res = await fetch(`/api/admin/staff-invitations/${id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, expiresInDays: days, send: { email: emailIt, sms: smsIt } }),
      })
      const data = await res.json()
      if (!res.ok) { setMessage(data.error ?? 'Something went wrong.'); return }
      if (data.created) setGenerated(prev => [data.created, ...prev])
      setDelivery(data.delivery ?? [])
      await load()
    } finally { setBusy(false) }
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([higher ? HIGHER_TEMPLATE : TEMPLATE], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'staff-invitation-template.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  const link = typeof window !== 'undefined' ? `${window.location.origin}/staff/activate` : '/staff/activate'
  const counts = useMemo(() => ({
    pending: invites.filter(i => i.effective_status === 'pending').length,
    redeemed: invites.filter(i => i.effective_status === 'redeemed').length,
  }), [invites])
  const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #slips, #slips * { visibility: visible !important; }
          #slips { position: absolute; left: 0; top: 0; width: 100%; }
          .slip { break-inside: avoid; }
        }
      `}</style>

      <header>
        <h1 className="text-2xl font-semibold">Staff Account Invitations</h1>
        <p className="mt-1 text-sm text-gray-600">
          Give each teacher or lecturer a one-time code. They use it once to set their own password.
          {' '}{counts.pending} waiting, {counts.redeemed} activated.
        </p>
      </header>

      {message && <div role="status" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{message}</div>}

      <section className="space-y-4 rounded border p-4">
        <h2 className="font-medium">1. Import staff list</h2>
        <div className="flex flex-wrap items-end gap-4 text-sm">
          <button type="button" onClick={downloadTemplate} className="rounded border px-3 py-2">Download CSV template</button>
          <label className="flex flex-col gap-1">Role when the file leaves it blank
            <select value={defaultRole} onChange={e => setDefaultRole(e.target.value)} className="rounded border px-2 py-2">
              {ROLES.map(r => <option key={r} value={r}>{roleLabel(r, higher, category)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Valid for (days)
            <input type="number" min={1} max={30} value={days} onChange={e => setDays(Number(e.target.value) || 7)} className="w-24 rounded border px-2 py-2" />
          </label>
          <label className="flex items-center gap-2">
            <input data-testid="email-toggle" type="checkbox" checked={emailIt} onChange={e => setEmailIt(e.target.checked)} />
            Email the code to staff who have an email address
          </label>
          <label className="flex items-center gap-2">
            <input data-testid="sms-toggle" type="checkbox" checked={smsIt} onChange={e => setSmsIt(e.target.checked)} />
            Also text it to staff who have a phone number (charged to your wallet)
          </label>
          <label className="flex flex-col gap-1">Staff file (CSV)
            <input data-testid="staff-file" type="file" accept=".csv,text/csv" onChange={e => onFile(e.target.files?.[0])} />
            <span className="max-w-md text-xs text-gray-600">
              Columns: name, staff_id, role, email, phone. Only name and staff_id are required.
              {' '}Role can be {higher ? 'lecturer, assistant lecturer, senior lecturer, professor, vice-chancellor, rector or provost' : 'teacher, lecturer, assistant or principal'}.
              {' '}<button type="button" onClick={downloadTemplate} className="underline">Download the template</button>
            </span>
          </label>
        </div>
        {parsed.length > 0 && (
          <div className="flex items-center gap-4 text-sm">
            <span>{fileName}: {parsed.length} staff found.</span>
            <button type="button" disabled={busy} onClick={() => generate(parsed)} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
              {busy ? 'Working...' : `Generate ${parsed.length} codes`}
            </button>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded border p-4">
        <h2 className="font-medium">Or add one person</h2>
        <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-3">
          <input placeholder="Full name" value={single.name} onChange={e => setSingle({ ...single, name: e.target.value })} className="rounded border px-2 py-2" />
          <input placeholder="Staff ID" value={single.staffNumber} onChange={e => setSingle({ ...single, staffNumber: e.target.value })} className="rounded border px-2 py-2" />
          <select value={single.role} onChange={e => setSingle({ ...single, role: e.target.value })} className="rounded border px-2 py-2">
            {ROLES.map(r => <option key={r} value={r}>{roleLabel(r, higher, category)}</option>)}
          </select>
          <input placeholder="Email (optional)" value={single.email} onChange={e => setSingle({ ...single, email: e.target.value })} className="rounded border px-2 py-2" />
          <input placeholder="Phone (optional)" value={single.phone} onChange={e => setSingle({ ...single, phone: e.target.value })} className="rounded border px-2 py-2" />
          <button type="button" disabled={busy} onClick={async () => { await generate([single]); setSingle({ name: '', email: '', phone: '', staffNumber: '', role: single.role }) }}
            className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">Generate code</button>
        </div>
      </section>

      {summary && (
        <section className="space-y-2 rounded border p-4 text-sm" data-testid="invite-summary">
          <h2 className="font-medium">Result</h2>
          <p>{summary.received} received: <b>{summary.created} created</b>, {summary.duplicates} duplicates, {summary.rejected} rejected.</p>
          {[...duplicates.map(p => ({ ...p, kind: 'Duplicate' })), ...rejected.map(p => ({ ...p, kind: 'Rejected' }))].length > 0 && (
            <table className="w-full text-left">
              <thead><tr><th className="py-1">Row</th><th>Name</th><th>Type</th><th>Reason</th></tr></thead>
              <tbody>
                {[...duplicates.map(p => ({ ...p, kind: 'Duplicate' })), ...rejected.map(p => ({ ...p, kind: 'Rejected' }))].map((p, i) => (
                  <tr key={i} className="border-t"><td className="py-1">{p.row}</td><td>{p.name}</td><td>{p.kind}</td><td>{p.reason}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {delivery.length > 0 && (
        <section className="space-y-2 rounded border p-4 text-sm" data-testid="invite-delivery">
          <h2 className="font-medium">Delivery</h2>
          <p>{delivery.filter(d => d.ok).length} sent, {delivery.filter(d => !d.ok).length} not sent.</p>
          <ul className="list-disc pl-5">
            {delivery.filter(d => !d.ok).map((d, i) => <li key={i}>{d.name}: {d.note}</li>)}
          </ul>
        </section>
      )}

      {generated.length > 0 && (
        <section className="space-y-3 rounded border border-amber-400 bg-amber-50 p-4 text-sm">
          <h2 className="font-medium">New codes ({generated.length})</h2>
          <p>These codes are shown only now and cannot be looked up later. Print the slips before you leave this page.</p>
          <div className="flex gap-3">
            <button type="button" onClick={() => window.print()} className="rounded bg-blue-600 px-4 py-2 text-white">Print slips / Save as PDF</button>
            <button type="button" onClick={() => setGenerated([])} className="rounded border px-3 py-2">I have saved them, clear</button>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-medium">All invitations</h2>
        {loading ? <p className="text-sm">Loading...</p> : invites.length === 0 ? <p className="text-sm text-gray-600">No invitations yet.</p> : (
          <table className="w-full text-left text-sm" data-testid="invite-list">
            <thead><tr><th className="py-1">Name</th><th>Staff ID</th><th>Role</th><th>Status</th><th>Expires</th><th /></tr></thead>
            <tbody>
              {invites.map(i => (
                <tr key={i.id} className="border-t">
                  <td className="py-2">{i.full_name}</td><td>{i.staff_number}</td><td>{roleLabel(i.intended_role, higher, category)}</td>
                  <td>{i.effective_status}</td><td>{i.effective_status === 'redeemed' ? '' : fmt(i.expires_at)}</td>
                  <td className="space-x-2 text-right">
                    {i.effective_status !== 'redeemed' && (
                      <button type="button" disabled={busy} onClick={() => act(i.id, 'reissue')} className="rounded border px-2 py-1">
                        {i.effective_status === 'pending' ? 'New code' : 'Regenerate'}
                      </button>
                    )}
                    {i.effective_status === 'pending' && (
                      <button type="button" disabled={busy} onClick={() => act(i.id, 'revoke')} className="rounded border px-2 py-1 text-red-700">Revoke</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div id="slips" className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-hidden={generated.length === 0}>
        {generated.map(g => (
          <div key={g.id || g.code} className="slip rounded border-2 border-dashed p-4 text-sm">
            <div className="mb-2 flex items-center gap-3">
              {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt="" className="h-10 w-10 object-contain" />}
              <div className="font-semibold">{orgName || (higher ? 'Your institution' : 'Your school')}</div>
            </div>
            <div className="text-xs uppercase tracking-wide text-gray-500">Staff account invitation</div>
            <div className="mt-1 text-lg font-semibold">{g.name}</div>
            <div>Staff ID: <b>{g.staffNumber}</b> &nbsp; Role: {roleLabel(g.role, higher, category)}</div>
            <div className="mt-2">Go to: <b>{link}</b></div>
            <div className="my-2 rounded bg-gray-100 p-2 text-center font-mono text-2xl tracking-widest">{g.code}</div>
            <div>Valid until {fmt(g.expiresAt)}. The code works once.</div>
            <ol className="mt-2 list-decimal pl-5 text-xs text-gray-700">
              <li>Open the link above on a phone or computer.</li>
              <li>Enter this code and your Staff ID.</li>
              <li>Choose your own password.</li>
            </ol>
            <div className="mt-2 text-xs text-gray-500">Keep this slip private. Do not share the code.</div>
          </div>
        ))}
      </div>
    </div>
  )
}
