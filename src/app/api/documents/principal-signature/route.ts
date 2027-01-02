import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getPrincipalSignatory } from '@/lib/media/signatories'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { error } = await (supabase as any).rpc('list_signatories')
  if (error) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data: prof } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  const sig = await getPrincipalSignatory(prof?.organization_id)
  return NextResponse.json({ signatureUrl: sig.signatureUrl ?? null })
}
