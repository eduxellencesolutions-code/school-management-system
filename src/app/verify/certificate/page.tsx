import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const fmt = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')

export default async function VerifyCertificatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const raw = sp.ref
  const ref = ((Array.isArray(raw) ? raw[0] : raw) ?? '').trim()
  let result: any = null
  if (ref) {
    const supabase = await createClient()
    const { data } = await (supabase as any).rpc('verify_graduation_certificate', { p_reference: ref })
    result = data
  }
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: '480px', width: '100%' }}>
        <h1 style={{ fontSize: '1.4rem', marginBottom: '0.75rem' }}>Verify a graduation certificate</h1>
        <form method="get" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <input name="ref" defaultValue={ref} placeholder="GC-XXXX-XXXX-XXXX-XXXX" style={{ flex: 1, padding: '0.5rem', border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="submit" style={{ padding: '0.5rem 1rem' }}>Check</button>
        </form>
        {ref && result && !result.found && <p style={{ color: '#b91c1c' }}>No certificate was found with that reference.</p>}
        {result?.found && (
          <div style={{ border: '1px solid #ddd', borderRadius: 6, padding: '1rem' }}>
            <p style={{ fontWeight: 600, color: result.status === 'issued' ? '#15803d' : '#b91c1c' }}>
              {result.status === 'issued' ? 'Valid certificate' : `Revoked on ${fmt(result.revoked_at)}`}
            </p>
            <p style={{ marginTop: 8 }}>{result.title}</p>
            <p><strong>{result.name}</strong></p>
            <p style={{ color: '#555', fontSize: '0.9rem' }}>
              {[result.class, result.session].filter(Boolean).join(' - ')}{result.graduated_on ? ` - graduated ${fmt(result.graduated_on)}` : ''}
            </p>
            <p style={{ color: '#555', fontSize: '0.9rem' }}>Issued by {result.institution} on {fmt(result.issued_at)}</p>
          </div>
        )}
      </div>
    </div>
  )
}
