import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requireOrgUser, orgLists, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Section, Pill, HrNav, label, statusTone } from '@/components/hr/ui'
import { saveListingAction, listingStatusAction, publishListingAction, discardDraftAction } from '../../actions'

export const dynamic = 'force-dynamic'

function Check({ name, checked, text }: { name: string; checked: boolean; text: string }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={checked} /> {text}</label>
}

export default async function DirectoryListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params
  const sp = await searchParams
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'directory_admin_list', { p_search: null })
  if (isDenied(error)) return <NoAccess />
  const row = ((data ?? []) as any[]).find(r => r.user_id === id)
  if (!row) notFound()
  const { faculties, departments } = await orgLists(supabase)
  const l = row.listing ?? {}
  const B = `/hr/directory/${id}`
  const pending = l.draft_fields as Record<string, unknown> | null | undefined

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <Link href="/hr/directory" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Directory</Link>
      <div>
        <h1 className="page-title flex items-center gap-2">{row.name} {l.status && <Pill tone={statusTone(l.status)}>{label(l.status)}</Pill>}</h1>
        <p className="page-subtitle">{[row.state?.grade, row.state?.designation, row.state?.department, row.state?.unit].filter(Boolean).join(' \u00b7 ') || 'No career record yet'}. Rank, designation and posts update here automatically.</p>
      </div>
      <HrNav current="directory" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />
      {row.left_institution && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">This person has left the institution, so the listing is hidden from students.</p>}

      {pending && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Changes waiting for a publisher</p>
          <p className="text-xs">{Object.entries(pending).map(([k, v]) => `${label(k)}: ${String(v)}`).join('; ')}</p>
          <form action={discardDraftAction} className="mt-2"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={l.id} /><button type="submit" className="text-xs text-red-700 underline">Discard pending changes</button></form>
        </div>
      )}

      <Section title="Listing details" hint="Contact details are never published automatically. Use official institutional contact details only.">
        <form action={saveListingAction} className="grid gap-3 md:grid-cols-2">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">What students see</label>
            <select name="profile_level" defaultValue={l.profile_level ?? 'full'} className="input input-sm"><option value="full">Full profile</option><option value="name_designation">Name and designation only</option></select></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Who sees it</label>
            <select name="audience" defaultValue={l.audience ?? 'institution'} className="input input-sm"><option value="institution">All students of the institution</option><option value="faculty">Students of one faculty</option><option value="department">Students of one department</option></select></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Faculty (for a faculty audience; blank uses the staff member's own)</label>
            <select name="audience_faculty_id" defaultValue={l.audience_faculty_id ?? ''} className="input input-sm"><option value="">Staff member's faculty</option>{faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Department (for a department audience; blank uses the staff member's own)</label>
            <select name="audience_department_id" defaultValue={l.audience_department_id ?? ''} className="input input-sm"><option value="">Staff member's department</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <input name="official_email" defaultValue={l.official_email ?? ''} placeholder="Official email" className="input input-sm" />
          <input name="office_phone" defaultValue={l.office_phone ?? ''} placeholder="Office phone or extension" className="input input-sm" />
          <input name="office_location" defaultValue={l.office_location ?? ''} placeholder="Office location" className="input input-sm" />
          <input name="office_hours" defaultValue={l.office_hours ?? ''} placeholder="Office hours" className="input input-sm" />
          <textarea name="biography" rows={3} defaultValue={l.biography ?? ''} placeholder="Short professional profile (approved)" className="input md:col-span-2" />
          <input name="display_order" type="number" defaultValue={l.display_order ?? 0} className="input input-sm w-28" title="Order among colleagues" />
          <div className="md:col-span-2 grid gap-1 md:grid-cols-2">
            <Check name="show_email" checked={!!l.show_email} text="Show official email" />
            <Check name="show_phone" checked={!!l.show_phone} text="Show office phone" />
            <Check name="show_location" checked={!!l.show_location} text="Show office location" />
            <Check name="show_hours" checked={!!l.show_hours} text="Show office hours" />
            <Check name="show_biography" checked={!!l.show_biography} text="Show biography" />
            <Check name="show_photo" checked={!!l.show_photo} text="Show photograph" />
            <Check name="show_course_link" checked={!!l.show_course_link} text="Show as lecturer on students' registered courses" />
          </div>
          <div className="md:col-span-2"><button type="submit" className="btn-primary btn-sm btn">Save listing</button></div>
        </form>
      </Section>

      <Section title="Photograph" hint="PNG, JPEG or WebP, up to 2 MB. Stored privately and only shown to students when the photograph option above is on and the listing is published.">
        <form action="/api/hr/directory/photo" method="post" encType="multipart/form-data" className="flex flex-wrap gap-2 items-center">
          <input type="hidden" name="user_id" value={id} />
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
          <button type="submit" className="btn-secondary btn-sm btn">Upload photograph</button>
          {l.photo_path ? <span className="text-xs text-green-700">A photograph is on file.</span> : <span className="text-xs text-ink-faint">No photograph yet.</span>}
        </form>
      </Section>

      {l.id && (
        <Section title="Publication" hint="Publish now or choose a date and time. Editing a published listing without the publish right sends the change to a publisher.">
          <div className="flex flex-wrap gap-2">
            {l.status !== 'pending_approval' && <form action={listingStatusAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value="pending_approval" /><button type="submit" className="btn-secondary btn-sm btn">Submit for approval</button></form>}
            {l.status !== 'draft' && <form action={listingStatusAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value="draft" /><button type="submit" className="btn-secondary btn-sm btn">Move to draft</button></form>}
            {l.status !== 'archived' && <form action={listingStatusAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value="archived" /><button type="submit" className="btn-secondary btn-sm btn">Archive</button></form>}
          </div>
          <form action={publishListingAction} className="flex flex-wrap gap-2 items-end">
            <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={l.id} />
            <input name="publish_at" type="datetime-local" className="input input-sm" title="Leave empty to publish now" />
            <button type="submit" className="btn-primary btn-sm btn">Publish{pending ? ' with pending changes' : ''}</button>
          </form>
        </Section>
      )}
    </div>
  )
}