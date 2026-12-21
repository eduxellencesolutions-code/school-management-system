import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { archiveRpc } from '@/lib/archive/rpc'
import { hrServiceClient } from '@/lib/hr/serviceClient'

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const userId = String(form.get('user_id') ?? '')
  const back = `/hr/directory/${userId}`
  const fail = (msg: string) => NextResponse.redirect(new URL(`${back}?err=${encodeURIComponent(msg)}`, req.url), 303)

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.redirect(new URL('/login', req.url), 303)
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (!profile?.organization_id || !userId) return fail('Not permitted.')

  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return fail('Choose a photograph to upload.')
  const ext = TYPES[file.type]
  if (!ext) return fail('Use a PNG, JPEG or WebP image.')
  if (file.size > 2 * 1024 * 1024) return fail('The photograph must be 2 MB or smaller.')

  const path = `${profile.organization_id}/${userId}-${Date.now()}.${ext}`
  const admin = hrServiceClient()
  const { error: upErr } = await admin.storage.from('staff-photos').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false })
  if (upErr) return fail('The photograph could not be stored.')

  const { error } = await archiveRpc(supabase, 'directory_set_photo', { p_user_id: userId, p_path: path })
  if (error) {
    await admin.storage.from('staff-photos').remove([path])
    return fail(error.message.slice(0, 200))
  }
  return NextResponse.redirect(new URL(`${back}?ok=${encodeURIComponent('Photograph saved.')}`, req.url), 303)
}