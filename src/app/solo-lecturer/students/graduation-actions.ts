'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requirePersonal } from '@/lib/personal/ctx'

const BASE = '/solo-lecturer/students'

function backOf(f: FormData): string {
  const b = String(f.get('back') ?? BASE)
  return b.startsWith('/solo-lecturer/') ? b : BASE
}

function go(path: string, key: 'ok' | 'err', msg: string): never {
  redirect(path + (path.includes('?') ? '&' : '?') + key + '=' + encodeURIComponent(msg))
}

export async function graduateStudentsAction(f: FormData) {
  const { c } = await requirePersonal('solo_lecturer')
  const back = backOf(f)
  const ids = f.getAll('ids').map(String).filter(Boolean)
  if (ids.length === 0) go(back, 'err', 'Tick at least one student to graduate.')
  const effective = String(f.get('effective') ?? '').trim()
  const { data, error } = await (c as any).rpc('personal_graduate_students', {
    p_ids: ids,
    p_effective: effective || null,
    p_reason: String(f.get('reason') ?? '').trim() || null,
  })
  revalidatePath(BASE)
  if (error) go(back, 'err', error.message)
  go(back, 'ok', String(data ?? ids.length) + ' student(s) marked as graduated.')
}

export async function reactivateGraduateAction(f: FormData) {
  const { c } = await requirePersonal('solo_lecturer')
  const back = backOf(f)
  const { error } = await (c as any).rpc('personal_reactivate_graduate', {
    p_id: String(f.get('id') ?? ''),
    p_reason: String(f.get('reason') ?? '').trim(),
  })
  revalidatePath(BASE)
  if (error) go(back, 'err', error.message)
  go(back, 'ok', 'Graduation corrected. The student is active again.')
}