import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function GET() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ href: null })
  const c = supabase as unknown as { from: (t: string) => any }
  const { data } = await c.from('users').select('role').eq('id', user.id).maybeSingle()
  const role = String(data?.role ?? '')
  const href = role === 'solo_lecturer' ? '/solo-lecturer' : role === 'student' ? '/my-academics' : null
  return NextResponse.json({ href })
}