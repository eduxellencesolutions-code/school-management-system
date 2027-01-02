import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { ACTIVE_CAMPUS_COOKIE, getActiveCampusId } from '@/lib/campus/active'

export default async function CampusSwitcher() {
  const t = await getTranslations('campusSwitcher')
  const supabase = await createClient()
  const { data } = await supabase.rpc('my_campuses')
  const campuses = (data ?? []) as { id: string; name: string }[]
  if (campuses.length < 2) return null
  const active = await getActiveCampusId(supabase)

  async function setCampus(f: FormData) {
    'use server'
    const id = String(f.get('campus') ?? '')
    const store = await cookies()
    if (id) store.set(ACTIVE_CAMPUS_COOKIE, id, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 30 })
    else store.delete(ACTIVE_CAMPUS_COOKIE)
    revalidatePath('/', 'layout')
  }

  return (
    <form action={setCampus} className="flex items-center gap-2">
      <select name="campus" defaultValue={active ?? ''} className="input input-sm">
        <option value="">{t('allCampuses')}</option>
        {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button type="submit" className="btn btn-secondary btn-sm">{t('switch')}</button>
    </form>
  )
}