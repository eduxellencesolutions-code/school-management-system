export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hrServiceClient } from '@/lib/hr/serviceClient'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID.test(id)) return new NextResponse('Not found', { status: 404 })
  const supabase = await createClient()
  const { data } = await (supabase as any).rpc('school_staff_photo_path', { p_id: id })
  if (!data?.path) return new NextResponse('Not found', { status: 404 })
  const file = await hrServiceClient().storage.from('school-staff-photos').download(data.path)
  if (file.error || !file.data) return new NextResponse('Not found', { status: 404 })
  return new NextResponse(await file.data.arrayBuffer(), {
    headers: {
      'Content-Type': file.data.type || 'image/jpeg',
      'Cache-Control': data.public ? 'public, max-age=300, s-maxage=300' : 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}