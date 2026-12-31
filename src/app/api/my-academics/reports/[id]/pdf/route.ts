import { loadPdfLabels } from '@/lib/pdf/pdfLabels'
import { getLocale } from 'next-intl/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { StudentReportDocument } from '@/lib/personal/reportPdf'
import type { Loose } from '@/lib/personal/ctx'

export const runtime = 'nodejs'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_student_get_report', { p_id: id })
  if (error || !data) return new Response('Not found', { status: 404 })
  const report = data as { version_no: number; snapshot: any }
  const buf = await renderToBuffer(StudentReportDocument({ report, labels: await loadPdfLabels(await getLocale().catch(() => 'en')) }))
  return new Response(new Uint8Array(buf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="semester-report-v${report.version_no}.pdf"`, 'Cache-Control': 'private, no-store' },
  })
}