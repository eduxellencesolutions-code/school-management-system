import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { Badge, fmtDate, termBadges } from '@/components/archive/ui'
import { closeSessionAction } from '../../../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const buildERRORS = (tx: (key: any) => string): Record<string, string> => ({
  confirm: tx('pleaseTickTheConfirmationBox'),
  open_terms: tx('everyTermInThisSession'),
  failed: tx('theSessionCouldNotBe'),
})

export default async function CloseSessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardArchiveSessionIdClosePage')
  const ERRORS = buildERRORS(tx)
  const { id } = await params
  const sp = await searchParams
  const err = Array.isArray(sp.error) ? sp.error[0] : sp.error
  const { supabase } = await requireSolo()

  const { data: overview } = await archiveRpc(supabase, 'solo_archive_overview')
  const session = (overview?.sessions ?? []).find((s: any) => s.id === id)
  if (!session) notFound()
  if (session.status === 'closed' || session.status === 'archived') redirect('/archive')
  const terms: any[] = session.terms ?? []
  const openTerms = terms.filter((t: any) => t.status !== 'closed' && t.status !== 'archived')

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('academicRecordsArchive')}</Link>
      <div>
        <h1 className="page-title">{tx('closeAcademicSession')} {session.name}</h1>
        <p className="page-subtitle">{tx('allTermsStudentsAndResults')}</p>
      </div>

      {err && ERRORS[err] && <p className="text-sm text-red-600">{ERRORS[err]}</p>}

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">{tx('termsInThisSession')}</h2>
        <ul className="divide-y divide-surface-100">
          {terms.map((t: any) => (
            <li key={t.id} className="py-2 flex items-center justify-between text-sm">
              <span className="text-ink">{t.name}</span>
              <span className="flex items-center gap-2">
                {termBadges(t).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}
                <span className="text-xs text-ink-muted">{t.closed_at ? `Closed ${fmtDate(t.closed_at)}` : ''}</span>
              </span>
            </li>
          ))}
          {terms.length === 0 && <li className="py-2 text-sm text-ink-faint">{tx('thisSessionHasNoTerms')}</li>}
        </ul>
      </div>

      {openTerms.length > 0 ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {tx('closeTheseTermsFirst')} {openTerms.map((t: any) => t.name).join(', ')}.
          <div className="mt-2 flex flex-wrap gap-3">
            {openTerms.map((t: any) => (
              <Link key={t.id} href={`/archive/term/${t.id}/close`} className="underline">{tx('close')} {t.name}</Link>
            ))}
          </div>
        </div>
      ) : (
        <form action={closeSessionAction} className="card p-5 flex flex-col gap-3">
          <input type="hidden" name="session_id" value={id} />
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-faint" htmlFor="reason">{tx('noteOptional')}</label>
            <textarea id="reason" name="reason" rows={2} className="input" />
          </div>
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" name="confirm" className="mt-1" />
            <span>{tx('iConfirmThatIWant')}</span>
          </label>
          <div className="flex items-center justify-end gap-3">
            <Link href="/archive" className="text-sm text-ink-muted hover:underline">{tx('cancel')}</Link>
            <button type="submit" className="btn-primary btn-sm btn">{tx('closeAcademicSession2')}</button>
          </div>
        </form>
      )}
    </div>
  )
}