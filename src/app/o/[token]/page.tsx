import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { verifyOptOutToken } from '@/lib/messaging/optout'
import { confirmOptOut } from './actions'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('optOutPage')
  return { title: t('metadataTitle'), robots: { index: false, follow: false } }
}

type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> }

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface-50 p-4">
      <div className="card p-6 max-w-md w-full space-y-4">{children}</div>
    </main>
  )
}

function mask(phone: string, endingLabel: string) {
  const digits = phone.replace(/\D/g, '')
  return digits.length > 4 ? endingLabel.replace('{last4}', digits.slice(-4)) : ''
}

export default async function OptOutPage({ params, searchParams }: Props) {
  const t = await getTranslations('optOutPage')
  const { token } = await params
  const sp = await searchParams

  const invalid = (
    <Shell>
      <h1 className="text-lg font-semibold text-ink">{t('invalidTitle')}</h1>
      <p className="text-sm text-ink-muted">{t('invalidBody')}</p>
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
  const school = String(org?.school_name || org?.name || t('schoolFallback'))
  const already = (blocked?.length ?? 0) > 0

  if (sp.done === '1') {
    return (
      <Shell>
        <h1 className="text-lg font-semibold text-ink">{t('doneTitle')}</h1>
        <p className="text-sm text-ink-muted">{t('doneBody', { school })}</p>
      </Shell>
    )
  }

  if (already) {
    return (
      <Shell>
        <h1 className="text-lg font-semibold text-ink">{t('alreadyTitle')}</h1>
        <p className="text-sm text-ink-muted">{t('alreadyBody', { school })}</p>
      </Shell>
    )
  }

  return (
    <Shell>
      <h1 className="text-lg font-semibold text-ink">{t('confirmTitle', { school })}</h1>
      <p className="text-sm text-ink-muted">
        {t('confirmBody', { school, mask: mask(contact.phone_e164, t('maskEnding')) })}
      </p>
      {sp.error === '1' && <p className="text-sm text-red-700">{t('errorMsg')}</p>}
      <form action={confirmOptOut}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className="btn btn-primary w-full">{t('submit')}</button>
      </form>
    </Shell>
  )
}