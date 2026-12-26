import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const fmt = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

export default async function VerifyDocumentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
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
  const label = valid ? 'Valid document'
    : status === 'revoked' ? `Revoked on ${fmt(result?.revoked_at)}`
    : status === 'superseded' ? 'Superseded by a corrected document'
    : status === 'reissued' ? 'Reissued' : 'Not currently valid'
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: '480px', width: '100%' }}>
        <h1 style={{ fontSize: '1.4rem', marginBottom: '0.75rem' }}>Verify a certificate or transcript</h1>
        <form method="get" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <input name="ref" defaultValue={ref} placeholder="DC-XXXX-XXXX-XXXX-XXXX" style={{ flex: 1, padding: '0.5rem', border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="submit" style={{ padding: '0.5rem 1rem' }}>Check</button>
        </form>
        {ref && result && !result.found && <p style={{ color: '#b91c1c' }}>No document was found with that reference.</p>}
        {result?.found && (
          <div style={{ border: '1px solid #ddd', borderRadius: 6, padding: '1rem' }}>
            <p style={{ fontWeight: 600, color: valid ? '#15803d' : '#b91c1c' }}>{label}</p>
            <p style={{ marginTop: 8 }}>{result.title}{result.label && result.label !== 'official' ? ` (${String(result.label).replace('_', ' ')})` : ''}</p>
            <p><strong>{result.name}</strong></p>
            {result.qualification && <p style={{ color: '#555', fontSize: '0.9rem' }}>{result.qualification}</p>}
            <p style={{ color: '#555', fontSize: '0.9rem' }}>Issued by {result.institution}{result.issued_at ? ` on ${fmt(result.issued_at)}` : ''}</p>
            {result.replaced_by_reference && <p style={{ color: '#555', fontSize: '0.9rem', marginTop: 6 }}>A replacement document exists: {result.replaced_by_reference}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
