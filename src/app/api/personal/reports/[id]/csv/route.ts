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
  const { data, error } = await c.rpc('personal_get_report', { p_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  const report = data as { version_no: number; snapshot: any }
  const snap = report.snapshot
  const lines: string[] = []
  let name = 'report'
  if (snap.kind === 'term_summary') {
    name = `term-summary-v${report.version_no}`
    lines.push(['Course code', 'Title', 'Credit units', 'Students', 'Graded', 'Mean', 'Median', 'Highest', 'Lowest', 'Pass rate'].map(cell).join(','))
    for (const x of snap.courses as any[]) {
      const s = x.stats ?? {}
      lines.push([x.code, x.title, x.credit_unit, s.count, s.graded, s.mean, s.median, s.highest, s.lowest, s.pass_rate].map(cell).join(','))
    }
  } else {
    name = `${snap.course?.code ?? 'course'}-v${report.version_no}`
    const comps = (snap.components ?? []) as any[]
    lines.push(['Matric', 'Name', ...comps.map(x => x.name), 'Total', 'Grade', 'Points', 'Outcome'].map(cell).join(','))
    for (const r of snap.rows as any[]) {
      lines.push([r.matric, r.name, ...comps.map(x => r.scores?.[x.name]), r.total, r.letter, r.points, r.outcome].map(cell).join(','))
    }
  }
  return new Response('\uFEFF' + lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name.replace(/[^A-Za-z0-9_.-]/g, '_')}.csv"` },
  })
}