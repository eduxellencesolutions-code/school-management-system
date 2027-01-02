'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { ACTIVE_CAMPUS_COOKIE } from '@/lib/campus/constants'

export async function setActiveCampus(campusId: string | null): Promise<{ ok: boolean }> {
  const supabase: any = await createClient()
  const jar = await cookies()
  if (!campusId) {
    const { data: wide } = await supabase.rpc('i_am_org_wide')
    if (wide !== true) return { ok: false }
    jar.delete(ACTIVE_CAMPUS_COOKIE)
  } else {
    const { data: list } = await supabase.rpc('my_campuses')
    if (!(list ?? []).some((c: { id: string }) => c.id === campusId)) return { ok: false }
    jar.set(ACTIVE_CAMPUS_COOKIE, campusId, { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 180 })
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}