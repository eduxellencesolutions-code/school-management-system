import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { saveCampusAction, setCampusActiveAction, setCampusModeAction } from './actions'

export const dynamic = 'force-dynamic'

function Fields({ c }: { c?: any }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input name="name" required placeholder="Campus name" defaultValue={c?.name ?? ''} className="input input-sm" />
      <input name="code" required maxLength={12} placeholder="Short code, e.g. AZR" defaultValue={c?.code ?? ''} className="input input-sm" />
      <input name="city" placeholder="City or town" defaultValue={c?.city ?? ''} className="input input-sm" />
      <input name="country" placeholder="Country" defaultValue={c?.country ?? ''} className="input input-sm" />
      <input name="address" placeholder="Address" defaultValue={c?.address ?? ''} className="input input-sm sm:col-span-2" />
      <input name="phone" placeholder="Phone" defaultValue={c?.phone ?? ''} className="input input-sm" />
      <input name="email" type="email" placeholder="Email" defaultValue={c?.email ?? ''} className="input input-sm" />
      <input name="timezone" placeholder="Time zone" defaultValue={c?.timezone ?? 'Africa/Lagos'} className="input input-sm" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_main" defaultChecked={!!c?.is_main} /> Main (headquarters) campus</label>
    </div>
  )
}

export default async function CampusesPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!me?.organization_id || me.role !== 'admin') redirect('/settings')
  const orgId = me.organization_id as string

  const [{ data: org }, { data: rows }, unL, unG] = await Promise.all([
    supabase.from('organizations').select('name, campus_mode').eq('id', orgId).maybeSingle(),
    supabase.from('campuses').select('id, name, code, city, country, address, phone, email, timezone, is_main, is_active').eq('organization_id', orgId).is('archived_at', null).order('is_main', { ascending: false }).order('name'),
    supabase.from('learners').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
    supabase.from('groups').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
  ])
  const campuses: any[] = rows ?? []
  const counts = new Map<string, { students: number; classes: number }>()
  await Promise.all(campuses.map(async (c: any) => {
    const [l, g] = await Promise.all([
      supabase.from('learners').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
      supabase.from('groups').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
    ])
    counts.set(c.id, { students: l.count ?? 0, classes: g.count ?? 0 })
  }))
  const multi = org?.campus_mode === 'multi'
  const active = campuses.filter((c) => c.is_active).length

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings" className="text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Settings</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">Campuses</span>
      </div>
      <div>
        <h1 className="page-title">Campuses</h1>
        <p className="page-subtitle">{multi ? 'Your institution operates multiple campuses under one identity.' : 'Your institution currently operates from one campus. You can add campuses at any time.'}</p>
        {sp.err && <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
        {sp.ok && <p className="mt-2 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</p>}
      </div>

      <div className="card p-5 flex flex-col gap-2">
        <h2 className="font-semibold text-sm text-ink">Operating mode</h2>
        <p className="text-sm text-ink-muted">{multi ? 'Multiple campuses: campus-level scope applies to staff roles and records.' : 'Single campus: everything works as it does today. Add at least two campuses to switch to multiple-campus operation.'}</p>
        <form action={setCampusModeAction}>
          <input type="hidden" name="mode" value={multi ? 'single' : 'multi'} />
          <button type="submit" className="btn-secondary btn-sm btn" disabled={!multi && active < 2}>{multi ? 'Return to a single campus' : 'Switch to multiple campuses'}</button>
        </form>
      </div>

      <div className="flex flex-col gap-3">
        {campuses.map((c) => {
          const n = counts.get(c.id) ?? { students: 0, classes: 0 }
          return (
            <div key={c.id} className="card p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{c.name} <span className="text-ink-faint font-normal">({c.code ?? 'no code'})</span>{c.is_main && <span className="badge badge-green text-[10px] ml-2">Main</span>}{!c.is_active && <span className="badge text-[10px] ml-2">Inactive</span>}</h3>
                <form action={setCampusActiveAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={c.is_active ? 'false' : 'true'} />
                  <button type="submit" className="text-xs text-brand-600 hover:underline">{c.is_active ? 'Deactivate' : 'Reactivate'}</button>
                </form>
              </div>
              <p className="text-xs text-ink-muted">{[c.city, c.country].filter(Boolean).join(', ') || 'No location yet'} | {n.students} student(s), {n.classes} class(es)</p>
              <details>
                <summary className="cursor-pointer text-xs text-brand-600">Edit details</summary>
                <form action={saveCampusAction} className="mt-2 flex flex-col gap-2">
                  <Fields c={c} />
                  <div><button type="submit" className="btn-primary btn-sm btn">Save changes</button></div>
                </form>
              </details>
            </div>
          )
        })}
        {campuses.length === 0 && <p className="text-sm text-ink-faint text-center py-6">No campuses have been added yet.</p>}
      </div>

      {multi && ((unL.count ?? 0) > 0 || (unG.count ?? 0) > 0) && (
        <p className="text-xs text-amber-700">{unL.count ?? 0} student(s) and {unG.count ?? 0} class(es) are not assigned to a campus yet. Until they are assigned, only institution-wide administrators can see them.</p>
      )}

      <div className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Add a campus</h2>
        <form action={saveCampusAction} className="flex flex-col gap-2">
          <Fields />
          <div><button type="submit" className="btn-primary btn-sm btn">Add campus</button></div>
        </form>
      </div>
    </div>
  )
}