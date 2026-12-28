'use client'

import { useEffect, useState } from 'react'

type Res = Record<string, any>

async function call(task: string, mode: string, params: Record<string, unknown> = {}, confirm = false): Promise<Res> {
  const res = await fetch('/api/ai-setup/tasks', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, mode, params, confirm }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.ok === false) throw new Error(json.error ?? 'Something went wrong.')
  return json
}

const box = 'rounded-lg border border-surface-200 bg-white p-4'
const btn = 'rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60'
const btn2 = 'rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-800 hover:bg-blue-50 disabled:opacity-60'
const inp = 'w-full rounded border border-surface-200 px-2 py-1.5 text-sm'

export default function SetupTasksPanel() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [domain, setDomain] = useState<Res | null>(null)
  const [roles, setRoles] = useState<Res | null>(null)
  const [profile, setProfile] = useState<Res | null>(null)
  const [site, setSite] = useState<Res | null>(null)
  const [pf, setPf] = useState<Record<string, string>>({})
  const [welcome, setWelcome] = useState({ welcomeBody: '', welcomeAuthor: '', welcomeRole: '' })

  useEffect(() => {
    void (async () => {
      try {
        const r = await call('prefill', 'preview')
        const e = r.extras ?? {}
        const keys = ['motto', 'address', 'phone', 'email', 'website', 'principal_name', 'principal_title', 'primary_color', 'secondary_color', 'established_year']
        const next: Record<string, string> = {}
        for (const k of keys) if (e[k]) next[k] = String(e[k])
        if (Object.keys(next).length) setPf((p) => ({ ...next, ...p }))
        setWelcome((w) => ({
          welcomeBody: w.welcomeBody || String(e.welcome_body ?? ''),
          welcomeAuthor: w.welcomeAuthor || String(e.welcome_author ?? ''),
          welcomeRole: w.welcomeRole || String(e.welcome_role ?? ''),
        }))
      } catch { /* prefill is optional */ }
    })()
  }, [])

  async function run(fn: () => Promise<void>, done?: string) {
    setBusy(true); setErr(null); setMsg(null)
    try {
      await fn()
      if (done) { setMsg(done); window.dispatchEvent(new Event('setupflow:save')) }
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.') }
    finally { setBusy(false) }
  }

  const pfInput = (k: string, label: string, type = 'text') => (
    <label className="block text-xs text-ink-muted">{label}
      <input type={type} className={inp} value={pf[k] ?? ''} onChange={(e) => setPf({ ...pf, [k]: e.target.value })} />
    </label>
  )

  return (
    <div className="flex flex-col gap-4">
      {msg && <div className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">{msg}</div>}
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

      <div className={box}>
        <h3 className="text-sm font-semibold">Free web address</h3>
        <p className="mt-1 text-xs text-ink-muted">Adding an address makes it live immediately.</p>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setDomain(await call('domain', 'suggest')))}>Suggest addresses</button>
        {domain?.status === 'already_done' && <p className="mt-2 text-sm">You already have an active address: {domain.hostname}</p>}
        {domain?.status === 'suggested' && (
          <div className="mt-2 flex flex-col gap-1">
            {domain.available.length === 0 && <p className="text-sm">No suggestions were free. Try a custom name on the domains page.</p>}
            {domain.available.map((h: string) => (
              <div key={h} className="flex items-center justify-between text-sm">
                <span>{h}</span>
                <button className={btn} disabled={busy} onClick={() => run(async () => { const r = await call('domain', 'apply', { hostname: h }, true); setDomain(r) }, `Added ${h}.`)}>Add this address</button>
              </div>
            ))}
          </div>
        )}
        {domain?.status === 'created' && domain.dry_run === false && <p className="mt-2 text-sm">{domain.hostname} is live.</p>}
        {domain?.status === 'unavailable' && <p className="mt-2 text-sm text-red-700">{domain.reason}</p>}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">Recommended roles</h3>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setRoles(await call('roles', 'preview')))}>Preview roles</button>
        {roles?.status === 'preview' && (
          <div className="mt-2">
            <ul className="space-y-1 text-sm">
              {roles.recommended.map((r: any) => (
                <li key={r.name}><b>{r.name}</b>{r.exists ? ' (already exists)' : ''}: {r.permissions.join(', ')}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">This only creates roles. It does not give them to anyone.</p>
            <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setRoles(await call('roles', 'apply', {}, true)), 'Recommended roles are ready. Review them, then mark the step as reviewed.')}>Create recommended roles</button>
          </div>
        )}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">Profile and colours</h3>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {pfInput('motto', 'Motto')}{pfInput('address', 'Address')}{pfInput('phone', 'Phone', 'tel')}{pfInput('email', 'Email', 'email')}
          {pfInput('website', 'Website')}{pfInput('principal_name', 'Head of institution')}{pfInput('primary_color', 'Primary colour (#1a56db)')}{pfInput('secondary_color', 'Secondary colour (#0f766e)')}
          {pfInput('established_year', 'Year established', 'number')}
        </div>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setProfile(await call('profile', 'preview', pf)))}>Preview changes</button>
        {profile?.status === 'preview' && (
          <div className="mt-2">
            {profile.changes.length === 0 ? <p className="text-sm">Nothing would change.</p> : (
              <ul className="space-y-1 text-sm">{profile.changes.map((c: any) => <li key={c.field}>{c.field}: {JSON.stringify(c.from)} to {JSON.stringify(c.to)}</li>)}</ul>
            )}
            {profile.changes.length > 0 && <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setProfile(await call('profile', 'apply', pf, true)), 'Profile saved.')}>Save these changes</button>}
          </div>
        )}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">Website draft</h3>
        <p className="mt-1 text-xs text-ink-muted">Only empty fields are filled. Nothing is published.</p>
        <div className="mt-2 grid gap-2">
          <label className="block text-xs text-ink-muted">Welcome message (optional)
            <textarea className={inp} rows={3} value={welcome.welcomeBody} onChange={(e) => setWelcome({ ...welcome, welcomeBody: e.target.value })} />
          </label>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="block text-xs text-ink-muted">Written by<input className={inp} value={welcome.welcomeAuthor} onChange={(e) => setWelcome({ ...welcome, welcomeAuthor: e.target.value })} /></label>
            <label className="block text-xs text-ink-muted">Their role<input className={inp} value={welcome.welcomeRole} onChange={(e) => setWelcome({ ...welcome, welcomeRole: e.target.value })} /></label>
          </div>
        </div>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setSite(await call('website', 'preview', welcome)))}>Preview draft</button>
        {site?.status === 'preview' && (
          <div className="mt-2">
            {site.changes.length === 0 ? <p className="text-sm">Your draft already has all of these fields.</p> : <p className="text-sm">Fields to fill: {site.changes.join(', ')}</p>}
            {site.changes.length > 0 && <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setSite(await call('website', 'apply', welcome, true)), 'Draft saved. Review and publish it from the website page.')}>Save draft</button>}
          </div>
        )}
      </div>
    </div>
  )
}
