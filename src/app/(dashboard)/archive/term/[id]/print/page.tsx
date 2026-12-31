import { notFound } from 'next/navigation'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { fmtDate } from '@/components/archive/ui'
import PrintButton from '@/components/archive/PrintButton'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function TermPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const tx = await getTx('auto.dashboardArchiveTermIdPrintPage')
  const { id } = await params
  const { supabase, user } = await requireSolo()
  const { data, error } = await archiveRpc(supabase, 'solo_archive_term', { p_term_id: id })
  if (error || !data) notFound()
  const { data: corr } = await archiveRpc(supabase, 'solo_term_corrections', { p_term_id: id })
  await archiveRpc(supabase, 'solo_log_archive_export', { p_kind: 'term_sheet', p_term_id: id, p_learner_id: null, p_format: 'print' })
  const { data: profile } = await supabase.from('users').select('name').eq('id', user.id).single()
  const corrected = (corr?.corrections ?? []).length > 0
  const status = data.archived ? (data.closure?.had_exceptions ? 'Archived (closed with incomplete records)' : 'Archived') : 'Open term (not yet archived)'

  return (
    <div className="max-w-4xl mx-auto bg-white p-6 text-sm">
      <style>{'@media print { aside, nav { display: none !important; } main { overflow: visible !important; } }'}</style>
      <div className="flex justify-between items-start mb-4">
        <div>
          <h1 className="text-lg font-bold">{tx('termResultSheet')}</h1>
          <p>{data.term.session} / {data.term.name}</p>
          <p className="text-xs text-gray-600">{tx('teacher')} {profile?.name ?? ''} {tx('generated')} {fmtDate(new Date().toISOString())}</p>
          <p className="text-xs text-gray-600">{tx('status')} {status}{corrected ? ' \u00b7 includes corrected results' : ''}</p>
        </div>
        <PrintButton />
      </div>
      {(data.classes ?? []).map((c: any) => {
        const subjects: string[] = Array.from(new Set<string>((c.students ?? []).flatMap((s: any) => (s.subjects ?? []).map((x: any) => String(x.subject))))).sort()
        return (
          <div key={c.class_id} className="mb-6">
            <h2 className="font-semibold mb-1">{c.class}</h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="border px-2 py-1 text-left">{tx('pos')}</th>
                  <th className="border px-2 py-1 text-left">{tx('student')}</th>
                  {subjects.map(sj => <th key={sj} className="border px-2 py-1">{sj}</th>)}
                  <th className="border px-2 py-1">{tx('total')}</th>
                  <th className="border px-2 py-1">{tx('average')}</th>
                </tr>
              </thead>
              <tbody>
                {(c.students ?? []).map((s: any) => (
                  <tr key={s.learner_id}>
                    <td className="border px-2 py-1">{s.position}</td>
                    <td className="border px-2 py-1">{s.name}</td>
                    {subjects.map(sj => {
                      const x = (s.subjects ?? []).find((y: any) => y.subject === sj)
                      return <td key={sj} className="border px-2 py-1 text-center">{x ? `${x.total}${x.grade ? ` (${x.grade})` : ''}` : '-'}</td>
                    })}
                    <td className="border px-2 py-1 text-center">{s.total}</td>
                    <td className="border px-2 py-1 text-center">{s.average}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}