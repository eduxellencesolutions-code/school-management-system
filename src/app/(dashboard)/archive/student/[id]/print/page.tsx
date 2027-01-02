import { notFound } from 'next/navigation'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { fmtDate } from '@/components/archive/ui'
import PrintButton from '@/components/archive/PrintButton'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export default async function StudentPrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardArchiveStudentIdPrintPage')
  const { id } = await params
  const sp = await searchParams
  const termParam = Array.isArray(sp.term) ? sp.term[0] : sp.term
  const { supabase, user } = await requireSolo()

  const { data, error } = await archiveRpc(supabase, 'solo_student_history', { p_learner_id: id })
  if (error || !data) notFound()
  const learner = data.learner
  let entries: any[] = data.history ?? []
  if (termParam) entries = entries.filter((h: any) => h.term_id === termParam)

  const correctedTerms = new Set<string>()
  for (const tid of Array.from(new Set<string>(entries.map((h: any) => String(h.term_id))))) {
    const { data: corr } = await archiveRpc(supabase, 'solo_term_corrections', { p_term_id: tid })
    if ((corr?.corrections ?? []).some((c: any) => c.learner_id === id)) correctedTerms.add(tid)
  }
  await archiveRpc(supabase, 'solo_log_archive_export', { p_kind: termParam ? 'report_card' : 'student_history', p_term_id: termParam ?? null, p_learner_id: id, p_format: 'print' })
  const { data: profile } = await supabase.from('users').select('name').eq('id', user.id).single()

  return (
    <div className="max-w-3xl mx-auto bg-white p-6 text-sm">
      <style>{'@media print { aside, nav { display: none !important; } main { overflow: visible !important; } }'}</style>
      <div className="flex justify-between items-start mb-4">
        <div>
          <h1 className="text-lg font-bold">{termParam ? tx('reportCard') : tx('academicHistory')}</h1>
          <p className="font-medium">{learner.name}{learner.admission_number ? ` \u00b7 Adm. ${learner.admission_number}` : ''}</p>
          <p className="text-xs text-gray-600">{tx('teacher')} {profile?.name ?? ''} {tx('generated')} {fmtDate(new Date().toISOString())}</p>
        </div>
        <PrintButton />
      </div>
      {entries.map((h: any) => (
        <div key={`${h.term_id}-${h.class_id}`} className="mb-5">
          <h2 className="font-semibold">{h.session} / {h.term} &middot; {h.class}</h2>
          <p className="text-xs text-gray-600">
            {tx('archivedRecord')}{correctedTerms.has(String(h.term_id)) ? ' \u00b7 includes corrected results' : ''}
          </p>
          <table className="w-full border-collapse text-xs mt-1">
            <thead>
              <tr><th className="border px-2 py-1 text-left">{tx('subject')}</th><th className="border px-2 py-1">{tx('score')}</th><th className="border px-2 py-1">{tx('grade')}</th></tr>
            </thead>
            <tbody>
              {(h.subjects ?? []).map((s: any) => (
                <tr key={s.subject_id}>
                  <td className="border px-2 py-1">{s.subject}</td>
                  <td className="border px-2 py-1 text-center">{s.total}</td>
                  <td className="border px-2 py-1 text-center">{s.grade ?? '-'}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="border px-2 py-1">{tx('totalAverage')}</td>
                <td className="border px-2 py-1 text-center" colSpan={2}>{h.total} / {h.average}{h.position ? ` \u00b7 Position ${h.position} of ${h.class_size}` : ''}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}
      {entries.length === 0 && <p className="text-gray-600">{tx('noRecordedResults')}</p>}
    </div>
  )
}