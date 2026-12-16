import type { ReactNode } from 'react'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { verifyOptOutToken } from '@/lib/messaging/optout'
import { confirmOptOut } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Stop messages', robots: { index: false, follow: false } }

type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface-50 p-4">
      <div className="card p-6 max-w-md w-full space-y-4">{children}</div>
    </main>
  )
}

function mask(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return digits.length > 4 ? `ending ${digits.slice(-4)}` : ''
}

export default async function OptOutPage({ params, searchParams }: Props) {
  const { token } = await params
  const sp = await searchParams

  const invalid = (
    <Shell>
      <h1 className="text-lg font-semibold text-ink">This link is not valid</h1>
      <p className="text-sm text-ink-muted">It may have been copied incorrectly. Please use the link in your latest message.</p>
    </Shell>
  )

  const contactId = verifyOptOutToken(token)
  if (!contactId) return invalid

  const admin: any = messagingAdminClient()
  const { data: contact } = await admin.from('contacts').select('id, organization_id, phone_e164').eq('id', contactId).maybeSingle()
  if (!contact) return invalid

  const [{ data: org }, { data: blocked }] = await Promise.all([
    admin.from('organizations').select('name, school_name').eq('id', contact.organization_id).maybeSingle(),
    admin.from('contact_suppression').select('id').eq('contact_id', contactId).eq('channel', 'sms').limit(1),
  ])
  const school = String(org?.school_name || org?.name || 'your school')
  const already = (blocked?.length ?? 0) > 0

  if (sp.done === '1') {
    return (
      <Shell>
        <h1 className="text-lg font-semibold text-ink">You have been opted out.</h1>
        <p className="text-sm text-ink-muted">{school} will no longer send text messages to this number. This can take a moment to apply everywhere.</p>
      </Shell>
    )
  }

  if (already) {
    return (
      <Shell>
        <h1 className="text-lg font-semibold text-ink">You have already opted out.</h1>
        <p className="text-sm text-ink-muted">{school} does not send text messages to this number.</p>
      </Shell>
    )
  }

  return (
    <Shell>
      <h1 className="text-lg font-semibold text-ink">Stop messages from {school}?</h1>
      <p className="text-sm text-ink-muted">
        You will no longer get text messages from {school} on the number {mask(contact.phone_e164)}. This includes results, fees and notices.
      </p>
      {sp.error === '1' && <p className="text-sm text-red-700">Something went wrong. Please try again.</p>}
      <form action={confirmOptOut}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className="btn btn-primary w-full">Stop messages</button>
      </form>
    </Shell>
  )
}
