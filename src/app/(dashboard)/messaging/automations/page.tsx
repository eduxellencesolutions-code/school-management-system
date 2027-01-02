import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { DEFAULT_TEMPLATES, TEMPLATE_FIELDS, TEMPLATE_LABELS, templateFor } from '@/lib/messaging/automation-templates'
import type { TemplateKey } from '@/lib/messaging/automation-templates'
import { runAutomationsNow, saveAutomations } from './actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type SearchParams = Promise<Record<string, string | undefined>>

const buildTRIGGER_LABEL = (tx: (key: any) => string): Record<string, string> => ({ result_published: tx('results'), absence: tx('absence'), fee_reminder: tx('feeReminder'), homework: tx('homework'), invoice: tx('invoiceIssued') })
const buildGROUPS = (tx: (key: any) => string): { title: string; flag: string; help: string; keys: TemplateKey[] }[] => ([
  { title: tx('invoiceIssued'), flag: 'invoice_enabled', help: tx('parentsGetATextWhen'), keys: ['invoice_issued'] },
  { title: tx('newHomework'), flag: 'homework_enabled', help: tx('parentsAreToldWhenA'), keys: ['homework'] },
  { title: tx('resultsPublished'), flag: 'results_enabled', help: tx('parentsAreToldWhenTheir'), keys: ['result'] },
  { title: tx('absenceAlertsToParents'), flag: 'absence_parent_enabled', help: tx('sentInTheAfternoonFor'), keys: ['absence_parent'] },
  { title: tx('dailyAbsenceSummary'), flag: 'absence_staff_enabled', help: tx('oneMessageADayTo'), keys: ['absence_staff'] },
  { title: tx('feeReminders'), flag: 'fee_enabled', help: tx('sentForUnpaidBalancesAt'), keys: ['fee_before', 'fee_due', 'fee_overdue'] },
])

export default async function AutomationsPage({ searchParams }: { searchParams: SearchParams }) {
  const tx = await getTx('auto.dashboardMessagingAutomationsPage')
  const TRIGGER_LABEL = buildTRIGGER_LABEL(tx)
  const GROUPS = buildGROUPS(tx)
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
          <h1 className="text-xl font-bold text-ink">{tx('automaticMessages')}</h1>
          <p className="text-sm text-ink-muted mt-0.5">{tx('everythingIsOffUntilYou')}</p>
        </div>
        <form action={runAutomationsNow}><button type="submit" className="btn btn-sm border border-surface-200">{tx('sendPendingNow')}</button></form>
      </div>

      {sp.ok && <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sp.error}</div>}
      {s.paused_reason && <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{s.paused_reason} <a href="/messaging/wallet" className="underline">{tx('topUpYourWallet')}</a>.</div>}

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
                  <label className="flex items-center gap-1"><input type="checkbox" name="staff_roles" value="principal" defaultChecked={roles.includes('principal')} /> {tx('principal')}</label>
                  <label className="flex items-center gap-1"><input type="checkbox" name="staff_roles" value="proprietor" defaultChecked={roles.includes('proprietor')} /> {tx('proprietor')}</label>
                </div>
                {noPhone.length > 0 && <p className="text-xs text-amber-700">{noPhone.length} {tx('principalProprietorAccount')}{noPhone.length === 1 ? ' has' : 's have'} {tx('noPhoneNumberOnTheir')}</p>}
              </div>
            )}
            {g.keys.map((k) => (
              <label key={k} className="block text-xs text-ink-muted">
                {TEMPLATE_LABELS[k]}
                <textarea name={`tpl_${k}`} rows={2} defaultValue={templateFor(s.templates, k)} className="mt-1 border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white" />
                <span className="block mt-0.5 text-ink-faint">{tx('fields')} {TEMPLATE_FIELDS[k].map((f) => `{${f}}`).join(' ')}{tx('leaveEmptyToUseThe')}</span>
                {DEFAULT_TEMPLATES[k] === templateFor(s.templates, k) ? null : <span className="block text-ink-faint">{tx('standard')} {DEFAULT_TEMPLATES[k]}</span>}
              </label>
            ))}
          </div>
        ))}
        <button type="submit" className="btn btn-primary">{tx('saveSettings')}</button>
      </form>

      <div className="card overflow-x-auto">
        <h2 className="text-sm font-semibold text-ink p-3">{tx('recentAutomaticActivity')}</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="p-3">{tx('when')}</th><th className="p-3">{tx('type')}</th><th className="p-3">{tx('status')}</th><th className="p-3">{tx('messages')}</th><th className="p-3">{tx('note')}</th></tr></thead>
          <tbody>
            {(events ?? []).length === 0 && <tr><td colSpan={5} className="p-6 text-center text-ink-faint">{tx('nothingYet')}</td></tr>}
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
