import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { archiveRpc } from '@/lib/archive/rpc'

function esc(v: unknown): string {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function csvResponse(rows: unknown[][], filename: string) {
  const body = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n')
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^a-z0-9._-]+/gi, '-')}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })

  const { data, error } = await archiveRpc(supabase, 'solo_student_history', { p_learner_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  await archiveRpc(supabase, 'solo_log_archive_export', { p_kind: 'student_history', p_term_id: null, p_learner_id: id, p_format: 'csv' })

  const today = new Date().toISOString().slice(0, 10)
  const rows: unknown[][] = [['Student', 'Admission number', 'Session', 'Term', 'Class', 'Subject', 'Subject total', 'Grade', 'Term total', 'Average', 'Position', 'Class size', 'Generated on']]
  for (const h of data.history ?? []) {
    for (const x of h.subjects ?? []) {
      rows.push([data.learner.name, data.learner.admission_number ?? '', h.session, h.term, h.class, x.subject, x.total, x.grade ?? '', h.total, h.average, h.position ?? '', h.class_size ?? '', today])
    }
  }
  return csvResponse(rows, `academic-history-${data.learner.name}.csv`)
}