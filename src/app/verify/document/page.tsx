import { getLocale, getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const fmt = (v: any, locale: string) =>
  v ? new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : ''

export default async function VerifyDocumentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations('verifyDocument')
  const locale = await getLocale()
  const sp = await searchParams
  const raw = sp.ref
  const ref = ((Array.isArray(raw) ? raw[0] : raw) ?? '').trim()
  let result: any = null
  if (ref) {
    const supabase = await createClient()
    const { data } = await (supabase as any).rpc('verify_document', { p_reference: ref })
    result = data
  }
  const status: string = result?.status ?? ''
  const valid = status === 'issued'
  const label = valid ? t('valid')
    : status === 'revoked' ? t('revokedOn', { date: fmt(result?.revoked_at, locale) })
    : status === 'superseded' ? t('superseded')
    : status === 'reissued' ? t('reissued')
    : t('notValid')
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: '480px', width: '100%' }}>
        <h1 style={{ fontSize: '1.4rem', marginBottom: '0.75rem' }}>{t('heading')}</h1>
        <form method="get" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <input name="ref" defaultValue={ref} placeholder={t('placeholder')} style={{ flex: 1, padding: '0.5rem', border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="submit" style={{ padding: '0.5rem 1rem' }}>{t('check')}</button>
        </form>
        {ref && result && !result.found && <p style={{ color: '#b91c1c' }}>{t('notFound')}</p>}
        {result?.found && (
          <div style={{ border: '1px solid #ddd', borderRadius: 6, padding: '1rem' }}>
            <p style={{ fontWeight: 600, color: valid ? '#15803d' : '#b91c1c' }}>{label}</p>
            <p style={{ marginTop: 8 }}>{result.title}{result.label && result.label !== 'official' ? ` (${String(result.label).replace('_', ' ')})` : ''}</p>
            <p><strong>{result.name}</strong></p>
            {result.qualification && <p style={{ color: '#555', fontSize: '0.9rem' }}>{result.qualification}</p>}
            <p style={{ color: '#555', fontSize: '0.9rem' }}>
              {result.issued_at
                ? t('issuedByOn', { institution: result.institution, date: fmt(result.issued_at, locale) })
                : t('issuedBy', { institution: result.institution })}
            </p>
            {result.replaced_by_reference && (
              <p style={{ color: '#555', fontSize: '0.9rem', marginTop: 6 }}>
                {t('replacement', { ref: result.replaced_by_reference })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}