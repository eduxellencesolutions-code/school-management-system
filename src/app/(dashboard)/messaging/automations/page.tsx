import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { DEFAULT_TEMPLATES, TEMPLATE_FIELDS, TEMPLATE_LABELS, templateFor } from '@/lib/messaging/automation-templates'
import type { TemplateKey } from '@/lib/messaging/automation-templates'
import { runAutomationsNow, saveAutomations } from './actions'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type SearchParams = Promise<Record<string, string | undefined>>

const TRIGGER_LABEL: Record<string, string> = { result_published: 'Results', absence: 'Absence', fee_reminder: 'Fee reminder', homework: 'Homework', invoice: 'Invoice issued' }
const GROUPS: { title: string; flag: string; help: string; keys: TemplateKey[] }[] = [
  { title: 'Invoice issued', flag: 'invoice_enabled', help: 'Parents get a text when a fee invoice is issued for their child, with the amount and due date.', keys: ['invoice_issued'] },
  { title: 'New homework', flag: 'homework_enabled', help: 'Parents are told when a teacher sets homework for their child\u2019s class: subject, title and due date.', keys: ['homework'] },
  { title: 'Results published', flag: 'results_enabled', help: 'Parents are told when their child\u2019s results are released. The message gives a link, never the scores.', keys: ['result'] },
  { title: 'Absence alerts to parents', flag: 'absence_parent_enabled', help: 'Sent in the afternoon for learners marked absent that day.', keys: ['absence_parent'] },
  { title: 'Daily absence summary', flag: 'absence_staff_enabled', help: 'One message a day to the people chosen below, with the number of absent learners.', keys: ['absence_staff'] },
  { title: 'Fee reminders', flag: 'fee_enabled', help: 'Sent for unpaid balances, at most three times per fee record.', keys: ['fee_before', 'fee_due', 'fee_overdue'] },
]

export default async function AutomationsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const { supabase, orgId } = await requireMessagingAdmin()
  const admin: any = messagingAdminClient()

  const [{ data: settings }, { data: events }, { data: staff }] = await Promise.all([
    (supabase as any).from('message_automation_settings').select('*').eq('organization_id', orgId).maybeSingle(),
    admin.from('message_automation_events').select('id, trigger_type, status, queued_count, note, created_at').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(20),
    admin.from('users').select('role, phone').eq('organization_id', orgId).in('role', ['principal', 'proprietor']).eq('is_active', true),
  ])
  const s: any = settings ?? {}
  const roles: string[] = s.absence_staff_roles ?? ['principal', 'proprietor']
  const noPhone = ((staff ?? []) as any[]).filter((u) => !String(u.phone ?? '').trim())

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Automatic messages</h1>
          <p className="text-sm text-ink-muted mt-0.5">Everything is off until you switch it on. Each message is charged to your messaging wallet and follows the same consent and opt-out rules as manual messages.</p>
        </div>
        <form action={runAutomationsNow}><button type="submit" className="btn btn-sm border border-surface-200">Send pending now</button></form>
      </div>

      {sp.ok && <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sp.error}</div>}
      {s.paused_reason && <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{s.paused_reason} <a href="/messaging/wallet" className="underline">Top up your wallet</a>.</div>}

      <form action={saveAutomations} className="space-y-4">
        {GROUPS.map((g) => (
          <div key={g.flag} className="card p-4 space-y-3">
            <label className="flex items-start gap-3">
              <input type="checkbox" name={g.flag} defaultChecked={!!s[g.flag]} className="mt-1" />
              <span>
                <span className="block text-sm font-semibold text-ink">{g.title}</span>
                <span className="block text-xs text-ink-muted">{g.help}</span>
              </span>
            </label>
            {g.flag === 'absence_staff_enabled' && (
              <div className="text-sm space-y-1">
                <div className="flex gap-4">
                  <label className="flex items-center gap-1"><input type="checkbox" name="staff_roles" value="principal" defaultChecked={roles.includes('principal')} /> Principal</label>
                  <label className="flex items-center gap-1"><input type="checkbox" name="staff_roles" value="proprietor" defaultChecked={roles.includes('proprietor')} /> Proprietor</label>
                </div>
                {noPhone.length > 0 && <p className="text-xs text-amber-700">{noPhone.length} principal/proprietor account{noPhone.length === 1 ? ' has' : 's have'} no phone number on their profile and cannot be messaged.</p>}
              </div>
            )}
            {g.keys.map((k) => (
              <label key={k} className="block text-xs text-ink-muted">
                {TEMPLATE_LABELS[k]}
                <textarea name={`tpl_${k}`} rows={2} defaultValue={templateFor(s.templates, k)} className="mt-1 border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white" />
                <span className="block mt-0.5 text-ink-faint">Fields: {TEMPLATE_FIELDS[k].map((f) => `{${f}}`).join(' ')}. Leave empty to use the standard wording.</span>
                {DEFAULT_TEMPLATES[k] === templateFor(s.templates, k) ? null : <span className="block text-ink-faint">Standard: {DEFAULT_TEMPLATES[k]}</span>}
              </label>
            ))}
          </div>
        ))}
        <button type="submit" className="btn btn-primary">Save settings</button>
      </form>

      <div className="card overflow-x-auto">
        <h2 className="text-sm font-semibold text-ink p-3">Recent automatic activity</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="p-3">When</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Messages</th><th className="p-3">Note</th></tr></thead>
          <tbody>
            {(events ?? []).length === 0 && <tr><td colSpan={5} className="p-6 text-center text-ink-faint">Nothing yet.</td></tr>}
            {((events ?? []) as any[]).map((e) => (
              <tr key={e.id} className="border-b border-surface-100">
                <td className="p-3 whitespace-nowrap text-xs">{new Date(e.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-3">{TRIGGER_LABEL[e.trigger_type] ?? e.trigger_type}</td>
                <td className="p-3">{e.status}</td>
                <td className="p-3">{e.queued_count}</td>
                <td className="p-3 text-xs text-ink-muted">{e.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
