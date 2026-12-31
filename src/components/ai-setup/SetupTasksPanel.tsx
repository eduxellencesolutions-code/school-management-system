'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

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
  const t = useTranslations('setupTasksPanel')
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
    } catch (e) { setErr(e instanceof Error ? e.message : t('errorSomethingWrong')) }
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
        <h3 className="text-sm font-semibold">{t('freeWebAddress')}</h3>
        <p className="mt-1 text-xs text-ink-muted">{t('addingMakesLive')}</p>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setDomain(await call('domain', 'suggest')))}>{t('suggestAddresses')}</button>
        {domain?.status === 'already_done' && <p className="mt-2 text-sm">{t('alreadyActiveAddress')} {domain.hostname}</p>}
        {domain?.status === 'suggested' && (
          <div className="mt-2 flex flex-col gap-1">
            {domain.available.length === 0 && <p className="text-sm">{t('noSuggestionsFree')}</p>}
            {domain.available.map((h: string) => (
              <div key={h} className="flex items-center justify-between text-sm">
                <span>{h}</span>
                <button className={btn} disabled={busy} onClick={() => run(async () => { const r = await call('domain', 'apply', { hostname: h }, true); setDomain(r) }, t('addedHostname', { host: h }))}>{t('addThisAddress')}</button>
              </div>
            ))}
          </div>
        )}
        {domain?.status === 'created' && domain.dry_run === false && <p className="mt-2 text-sm">{domain.hostname} {t('isLive')}</p>}
        {domain?.status === 'unavailable' && <p className="mt-2 text-sm text-red-700">{domain.reason}</p>}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">{t('recommendedRoles')}</h3>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setRoles(await call('roles', 'preview')))}>{t('previewRoles')}</button>
        {roles?.status === 'preview' && (
          <div className="mt-2">
            <ul className="space-y-1 text-sm">
              {roles.recommended.map((r: any) => (
                <li key={r.name}><b>{r.name}</b>{r.exists ? ` ${t('alreadyExists')}` : ''}: {r.permissions.join(', ')}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">{t('rolesCreatesOnly')}</p>
            <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setRoles(await call('roles', 'apply', {}, true)), t('rolesReady'))}>{t('createRecommendedRoles')}</button>
          </div>
        )}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">{t('profileAndColours')}</h3>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {pfInput('motto', t('fieldMotto'))}{pfInput('address', t('fieldAddress'))}{pfInput('phone', t('fieldPhone'), 'tel')}{pfInput('email', t('fieldEmail'), 'email')}
          {pfInput('website', t('fieldWebsite'))}{pfInput('principal_name', t('fieldPrincipal'))}{pfInput('primary_color', t('fieldPrimaryColor'))}{pfInput('secondary_color', t('fieldSecondaryColor'))}
          {pfInput('established_year', t('fieldEstablished'), 'number')}
        </div>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setProfile(await call('profile', 'preview', pf)))}>{t('previewChanges')}</button>
        {profile?.status === 'preview' && (
          <div className="mt-2">
            {profile.changes.length === 0 ? <p className="text-sm">{t('nothingWouldChange')}</p> : (
              <ul className="space-y-1 text-sm">{profile.changes.map((c: any) => <li key={c.field}>{c.field}: {JSON.stringify(c.from)} {t('to')} {JSON.stringify(c.to)}</li>)}</ul>
            )}
            {profile.changes.length > 0 && <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setProfile(await call('profile', 'apply', pf, true)), t('profileSaved'))}>{t('saveTheseChanges')}</button>}
          </div>
        )}
      </div>

      <div className={box}>
        <h3 className="text-sm font-semibold">{t('websiteDraft')}</h3>
        <p className="mt-1 text-xs text-ink-muted">{t('onlyEmptyFilled')}</p>
        <div className="mt-2 grid gap-2">
          <label className="block text-xs text-ink-muted">{t('welcomeMessageOptional')}
            <textarea className={inp} rows={3} value={welcome.welcomeBody} onChange={(e) => setWelcome({ ...welcome, welcomeBody: e.target.value })} />
          </label>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="block text-xs text-ink-muted">{t('writtenBy')}<input className={inp} value={welcome.welcomeAuthor} onChange={(e) => setWelcome({ ...welcome, welcomeAuthor: e.target.value })} /></label>
            <label className="block text-xs text-ink-muted">{t('theirRole')}<input className={inp} value={welcome.welcomeRole} onChange={(e) => setWelcome({ ...welcome, welcomeRole: e.target.value })} /></label>
          </div>
        </div>
        <button className={`${btn2} mt-2`} disabled={busy} onClick={() => run(async () => setSite(await call('website', 'preview', welcome)))}>{t('previewDraft')}</button>
        {site?.status === 'preview' && (
          <div className="mt-2">
            {site.changes.length === 0 ? <p className="text-sm">{t('draftHasAll')}</p> : <p className="text-sm">{t('fieldsToFill')} {site.changes.join(', ')}</p>}
            {site.changes.length > 0 && <button className={`${btn} mt-2`} disabled={busy} onClick={() => run(async () => setSite(await call('website', 'apply', welcome, true)), t('draftSaved'))}>{t('saveDraft')}</button>}
          </div>
        )}
      </div>
    </div>
  )
}