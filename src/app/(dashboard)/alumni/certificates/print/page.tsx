import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import PrintCertificateButton from '@/components/alumni/PrintCertificateButton'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const fmt = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

export default async function CertificatePrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.dashboardAlumniCertificatesPrintPage')
  const sp = await searchParams
  const raw = sp.id
  const id = Array.isArray(raw) ? raw[0] : raw
  if (!id) redirect('/alumni/certificates')
  const supabase = await createClient()
  const { data } = await (supabase as any).rpc('get_graduation_certificate', { p_certificate_id: id })
  const c = data as any
  if (!c) redirect('/alumni/certificates')
  const s = c.snapshot ?? {}
  const h = await headers()
  const host = h.get('host') ?? ''
  const proto = host.startsWith('localhost') ? 'http' : 'https'
  const verifyUrl = `${proto}://${host}/verify/certificate?ref=${encodeURIComponent(c.reference)}`
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <style>{`@media print { aside, .print-hide { display: none !important; } body { background: #fff !important; } }`}</style>
      <div className="print-hide flex items-center justify-between">
        <a href="/alumni/certificates" className="text-sm text-ink-muted hover:text-ink">{tx('backToCertificates')}</a>
        <PrintCertificateButton />
      </div>
      <div className="relative border-4 border-double border-ink p-10 text-center bg-white">
        {c.status === 'revoked' && <p className="absolute inset-0 flex items-center justify-center text-6xl font-bold text-red-300 rotate-[-20deg] pointer-events-none">{tx('revoked')}</p>}
        <p className="text-sm uppercase tracking-widest text-ink-muted">{s.institution}</p>
        <h1 className="text-3xl font-bold mt-6">{c.title}</h1>
        <p className="mt-8 text-sm text-ink-muted">{tx('thisIsToCertifyThat')}</p>
        <p className="mt-2 text-2xl font-semibold">{s.name}</p>
        {s.admission_number && <p className="text-xs text-ink-faint mt-1">{tx('admissionNumber')} {s.admission_number}</p>}
        <p className="mt-6 text-sm text-ink">
          {tx('hasCompletedTheRequirements')}{s.class ? ` of ${s.class}` : ''}{s.session ? ` in the ${s.session} academic session` : ''}
          {s.graduated_on ? ` and graduated on ${fmt(s.graduated_on)}` : ''}.
        </p>
        <div className="mt-10 text-xs text-ink-muted">
          <p>{tx('issued')} {fmt(c.issued_at)}{s.issued_by_name ? ` by ${s.issued_by_name}` : ''}</p>
          <p className="mt-1">{tx('certificateReference')} <strong>{c.reference}</strong></p>
          <p className="mt-1">{tx('verifyAt')} {verifyUrl}</p>
        </div>
      </div>
    </div>
  )
}
