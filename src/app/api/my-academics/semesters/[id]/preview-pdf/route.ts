import { renderToBuffer } from '@react-pdf/renderer'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { StudentReportDocument } from '@/lib/personal/reportPdf'
import type { Loose } from '@/lib/personal/ctx'

export const runtime = 'nodejs'

// How many courses the free preview shows. Change this one number to adjust the preview.
const PREVIEW_COURSES = 5

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const c = supabase as unknown as Loose

  const { data: sum, error } = await c.rpc('personal_student_summary')
  if (error || !sum) return new Response('Not found', { status: 404 })
  const sem = (((sum as any).semesters ?? []) as any[]).find(x => x?.term?.id === id)
  if (!sem) return new Response('Semester not found', { status: 404 })

  const { data: st } = await c.rpc('personal_entitlement_status', { p_product: 'student_semester', p_period: id })
  if ((st as any)?.entitled) return new Response('This semester is already unlocked. Generate the full report instead.', { status: 409 })

  const all = (sem.courses ?? []) as any[]
  if (all.length === 0) return new Response('Add this semester\'s courses first.', { status: 400 })
  const shown = Math.min(PREVIEW_COURSES, Math.max(1, all.length - 1))

  const { data: me } = await c.from('users').select('name').eq('id', user.id).maybeSingle()
  const snapshot = {
    version_no: 0, generated_at: new Date().toISOString(), engine_version: 'preview',
    preview: true, preview_total: all.length,
    header: { student: { name: me?.name }, session: sem.term?.session, semester: sem.term?.name, level: sem.term?.level },
    scale: { name: sem.term?.scale?.name },
    courses: all.slice(0, shown),
    semester: { gpa: sem.gpa, credits: sem.credits },
    cumulative: { cgpa: sem.cgpa_to_date, credits_earned: null, attempt_rule: 'all_attempts' },
    carryovers: [], mixed_scales: false,
  }
  const buf = await renderToBuffer(StudentReportDocument({ report: { snapshot, version_no: 0, hash: null } }))
  return new Response(new Uint8Array(buf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="semester-report-preview.pdf"', 'Cache-Control': 'private, no-store' },
  })
}