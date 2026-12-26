import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import type { Loose } from '@/lib/personal/ctx'

export const runtime = 'nodejs'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_student_evidence_path', { p_id: id })
  const info = data as { path?: string; name?: string; mime?: string } | null
  if (error || !info?.path) return new Response('Not found', { status: 404 })
  const { data: blob, error: dlErr } = await hrServiceClient().storage.from('personal-evidence').download(info.path)
  if (dlErr || !blob) return new Response('Not found', { status: 404 })
  return new Response(blob, {
    headers: {
      'Content-Type': info.mime || blob.type || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${String(info.name ?? 'evidence').replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      'Cache-Control': 'private, max-age=60',
    },
  })
}