import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash } from '@/components/personal/ui'
import ReportView from '@/components/personal/ReportView'
import PrintButton from '@/components/personal/PrintButton'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerReportsIdPage')
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data, error } = await c.rpc('personal_get_report', { p_id: id })
  if (error || !data) notFound()
  return (
    <div className="flex flex-col gap-4 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/solo-lecturer/reports" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('reports')}</Link>
        <div className="flex items-center gap-2">
          <a href={`/api/personal/reports/${id}/pdf`} className="btn-primary btn-sm btn">{tx('downloadPdf')}</a>
          <a href={`/api/personal/reports/${id}/csv`} className="btn-secondary btn-sm btn">{tx('downloadCsv')}</a>
          <PrintButton />
        </div>
      </div>
      <div className="print:hidden"><Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} /></div>
      {(data as any)?.snapshot?.preview && (
        <div className="print:hidden rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>{tx('freePreviewThisReportShows')}</span>
          <Link href="/solo-lecturer/reports" className="btn-primary btn btn-sm">{tx('unlockFullReport')}</Link>
        </div>
      )}
      <ReportView report={data} />
    </div>
  )
}
