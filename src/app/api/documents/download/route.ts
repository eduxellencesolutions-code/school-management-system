import { NextRequest, NextResponse } from 'next/server'
import { createClient as createAdmin } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await (supabase as any).rpc('authorize_document_download', { p_document_id: id })
  if (error || !data?.path) return NextResponse.json({ error: error?.message ?? 'This document is not available for download.' }, { status: 403 })
  const admin = createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: signed } = await admin.storage.from('issued-documents').createSignedUrl(data.path, 60, { download: data.filename ?? 'document.pdf' })
  if (!signed?.signedUrl) return NextResponse.json({ error: 'The file is not ready.' }, { status: 404 })
  return NextResponse.redirect(signed.signedUrl, 302)
}
