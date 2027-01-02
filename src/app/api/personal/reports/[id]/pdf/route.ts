import { loadPdfLabels } from '@/lib/pdf/pdfLabels'
import { getLocale } from 'next-intl/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { LecturerReportDocument } from '@/lib/personal/reportPdf'
import type { Loose } from '@/lib/personal/ctx'

export const runtime = 'nodejs'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_get_report', { p_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  const report = data as { version_no: number; snapshot: any }
  const buf = await renderToBuffer(LecturerReportDocument({ report, labels: await loadPdfLabels(await getLocale().catch(() => 'en')) }))
  const name = report.snapshot?.kind === 'term_summary' ? `term-summary-v${report.version_no}` : `${report.snapshot?.course?.code ?? 'course'}-v${report.version_no}`
  return new Response(new Uint8Array(buf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name.replace(/[^A-Za-z0-9_.-]/g, '_')}.pdf"`, 'Cache-Control': 'private, no-store' },
  })
}