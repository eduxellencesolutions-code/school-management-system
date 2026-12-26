import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { createSessionAction, createTermAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function SessionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: sessions } = await c.from('personal_sessions').select('id, name, start_date, end_date, status').order('created_at', { ascending: false })
  const { data: terms } = await c.from('personal_terms').select('id, session_id, name, semester_no, scale_id, status').order('created_at')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('name')
  const B = '/solo-lecturer/sessions'
  const list = (sessions ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Academic sessions and terms</h1><p className="page-subtitle">A term (or semester) is the period you pay for when you generate reports.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title="New session">
        <form action={createSessionAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="name" required placeholder="e.g. 2026/2027" className="input input-sm" />
          <input name="start" type="date" className="input input-sm" title="Start date" />
          <input name="end" type="date" className="input input-sm" title="End date" />
          <button type="submit" className="btn-primary btn-sm btn">Create session</button>
        </form>
      </Section>
      {list.map(s => (
        <Section key={s.id} title={s.name} hint={[s.start_date, s.end_date].filter(Boolean).join(' to ') || undefined}>
          <ul className="text-sm flex flex-col gap-1">
            {((terms ?? []) as any[]).filter(t => t.session_id === s.id).map(t => (
              <li key={t.id}>{t.name}{t.semester_no ? ` (semester ${t.semester_no})` : ''} <Pill tone={t.status === 'open' ? 'green' : 'gray'}>{t.status}</Pill></li>
            ))}
            {((terms ?? []) as any[]).filter(t => t.session_id === s.id).length === 0 && <li className="text-ink-faint">No terms yet.</li>}
          </ul>
          <form action={createTermAction} className="flex flex-wrap gap-2 items-end border-t border-surface-100 pt-3">
            <input type="hidden" name="back" value={B} /><input type="hidden" name="session_id" value={s.id} />
            <input name="name" required placeholder="e.g. First semester" className="input input-sm" />
            <select name="semester_no" className="input input-sm"><option value="">Semester no.</option>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select>
            <select name="scale_id" className="input input-sm"><option value="">Default grading scale</option>{((scales ?? []) as any[]).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <button type="submit" className="btn-secondary btn-sm btn">Add term</button>
          </form>
        </Section>
      ))}
      {list.length === 0 && <p className="text-sm text-ink-faint">Create your first session to begin. Add a grading scale first under Grading rules if you have not already.</p>}
    </div>
  )
}