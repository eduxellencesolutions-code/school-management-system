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

  const { data, error } = await archiveRpc(supabase, 'solo_archive_term', { p_term_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  await archiveRpc(supabase, 'solo_log_archive_export', { p_kind: 'term_results', p_term_id: id, p_learner_id: null, p_format: 'csv' })
  const { data: corr } = await archiveRpc(supabase, 'solo_term_corrections', { p_term_id: id })
  const corrected = (corr?.corrections ?? []).length > 0

  const status = (data.archived ? (data.closure?.had_exceptions ? 'Archived (closed with incomplete records)' : 'Archived') : 'Open term (not yet archived)') + (corrected ? ', includes corrected results' : '')
  const rows: unknown[][] = [['Session', 'Term', 'Status', 'Class', 'Position', 'Student', 'Admission number', 'Subject', 'Subject total', 'Grade', 'Student total', 'Average', 'Generated on']]
  const today = new Date().toISOString().slice(0, 10)
  for (const c of data.classes ?? []) {
    for (const s of c.students ?? []) {
      for (const x of s.subjects ?? []) {
        rows.push([data.term.session, data.term.name, status, c.class, s.position, s.name, s.admission_number ?? '', x.subject, x.total, x.grade ?? '', s.total, s.average, today])
      }
    }
  }
  return csvResponse(rows, `results-${data.term.session}-${data.term.name}.csv`)
}