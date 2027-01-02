export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'

const BUCKET = 'school-staff-photos'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

function sniff(b: Buffer): string | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b.length > 12 && b.subarray(1, 4).toString() === 'PNG') return 'image/png'
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  return null
}

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const id = String(form.get('id') ?? '')
  const remove = form.get('remove') === '1'
  if (!UUID.test(id)) return NextResponse.json({ error: 'Save the profile first.' }, { status: 400 })
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const db = supabase as any
  const admin = hrServiceClient()

  if (remove) {
    const { data, error } = await db.rpc('school_staff_set_photo', { p_id: id, p_path: null, p_consent: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    if (data?.old_path) await admin.storage.from(BUCKET).remove([data.old_path])
    return NextResponse.json({ ok: true })
  }

  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Choose a photograph.' }, { status: 400 })
  if (file.size > 1024 * 1024) return NextResponse.json({ error: 'The photograph must be 1 MB or smaller.' }, { status: 400 })
  const buf = Buffer.from(await file.arrayBuffer())
  const mime = sniff(buf)
  if (!mime || !TYPES[mime]) return NextResponse.json({ error: 'Use a JPEG, PNG or WebP image.' }, { status: 400 })
  const { data: me } = await db.from('users').select('organization_id').eq('id', user.id).maybeSingle()
  if (!me?.organization_id) return NextResponse.json({ error: 'Not permitted.' }, { status: 403 })

  const path = `${me.organization_id}/${id}-${Date.now()}.${TYPES[mime]}`
  const up = await admin.storage.from(BUCKET).upload(path, buf, { contentType: mime, upsert: false })
  if (up.error) return NextResponse.json({ error: 'The photograph could not be stored.' }, { status: 500 })
  const { data, error } = await db.rpc('school_staff_set_photo', { p_id: id, p_path: path, p_consent: form.get('consent') === 'yes' })
  if (error) {
    await admin.storage.from(BUCKET).remove([path])
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  if (data?.old_path) await admin.storage.from(BUCKET).remove([data.old_path])
  return NextResponse.json({ ok: true })
}