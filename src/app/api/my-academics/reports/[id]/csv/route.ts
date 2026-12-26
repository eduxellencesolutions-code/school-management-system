import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

function cell(v: unknown): string {
  const t = v == null ? '' : String(v)
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_student_get_report', { p_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  const report = data as { version_no: number; snapshot: any }
  const snap = report.snapshot
  const lines = [['Code', 'Title', 'Credit units', 'Score', 'Grade', 'Points', 'Outcome', 'Attempt', 'Source'].map(cell).join(',')]
  for (const x of snap.courses as any[]) {
    lines.push([x.code, x.title, x.credit_unit, x.score, x.grade_letter, x.grade_points, x.outcome, x.attempt_no, x.source].map(cell).join(','))
  }
  lines.push('')
  lines.push(['Semester GPA', snap.semester?.gpa, 'CGPA to date', snap.cumulative?.cgpa, 'Credits earned to date', snap.cumulative?.credits_earned].map(cell).join(','))
  const name = `semester-report-v${report.version_no}`
  return new Response('\uFEFF' + lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"` },
  })
}