import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { archiveRpc } from '@/lib/archive/rpc'
import { hrServiceClient } from '@/lib/hr/serviceClient'

export const runtime = 'nodejs'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })

  const { data: path } = await archiveRpc<string>(supabase, 'directory_photo_path', { p_listing_id: id })
  if (!path) return new Response('Not found', { status: 404 })

  const { data: blob, error } = await hrServiceClient().storage.from('staff-photos').download(path)
  if (error || !blob) return new Response('Not found', { status: 404 })
  return new Response(blob, { headers: { 'Content-Type': blob.type || 'image/jpeg', 'Cache-Control': 'private, max-age=300' } })
}