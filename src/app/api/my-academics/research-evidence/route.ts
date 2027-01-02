import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import type { Loose } from '@/lib/personal/ctx'

export const runtime = 'nodejs'

const TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const milestoneId = String(form.get('milestone_id') ?? '')
  const rawBack = String(form.get('back') ?? '')
  const back = rawBack.startsWith('/my-academics/research') && !rawBack.startsWith('//') ? rawBack : '/my-academics/research/milestones'
  const to = (q: string) => NextResponse.redirect(new URL(`${back}${back.includes('?') ? '&' : '?'}${q}`, req.url), 303)

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.redirect(new URL('/login', req.url), 303)
  const file = form.get('file')
  if (!milestoneId || !(file instanceof File) || file.size === 0) return to(`err=${encodeURIComponent('Choose a file to upload.')}`)
  const ext = TYPES[file.type]
  if (!ext) return to(`err=${encodeURIComponent('Use a PDF, PNG, JPEG or WebP file.')}`)
  if (file.size > 10 * 1024 * 1024) return to(`err=${encodeURIComponent('The file must be 10 MB or smaller.')}`)

  const safe = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || `file.${ext}`
  const path = `${user.id}/research/${milestoneId}/${Date.now()}-${safe}`
  const admin = hrServiceClient()
  const { error: upErr } = await admin.storage.from('personal-evidence').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false })
  if (upErr) return to(`err=${encodeURIComponent('The file could not be stored.')}`)
  const c = supabase as unknown as Loose
  const { error } = await c.rpc('personal_pg_add_evidence', { p_milestone_id: milestoneId, p_path: path, p_name: file.name, p_mime: file.type, p_size: file.size })
  if (error) {
    await admin.storage.from('personal-evidence').remove([path])
    return to(`err=${encodeURIComponent(error.message.slice(0, 200))}`)
  }
  return to(`ok=${encodeURIComponent('File attached.')}`)
}