import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash } from '@/components/personal/ui'
import StudentReportView from '@/components/personal/StudentReportView'
import PrintButton from '@/components/personal/PrintButton'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function StudentReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsReportsIdPage')
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data, error } = await c.rpc('personal_student_get_report', { p_id: id })
  if (error || !data) notFound()
  return (
    <div className="flex flex-col gap-4 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/my-academics/reports" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('reports')}</Link>
        <div className="flex items-center gap-2"><a href={`/api/my-academics/reports/${id}/pdf`} className="btn-primary btn-sm btn">{tx('downloadPdf')}</a><a href={`/api/my-academics/reports/${id}/csv`} className="btn-secondary btn-sm btn">{tx('downloadCsv')}</a><PrintButton /></div>
      </div>
      <div className="print:hidden"><Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} /></div>
      <StudentReportView report={data} />
    </div>
  )
}