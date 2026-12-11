// src/app/(dashboard)/attendance/reports/page.tsx
'use client'
import { useState, useEffect } from 'react'
import { useTranslations, useLocale, useMessages } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { pdf } from '@react-pdf/renderer'
import { saveAs } from 'file-saver'
import * as XLSX from 'xlsx'
import toast from 'react-hot-toast'
import { Loader2, FileDown, FileSpreadsheet } from 'lucide-react'
import { AttendanceReportPDF } from '@/components/attendance/AttendanceReportPDF'
import { DailyRegisterPDF } from '@/components/attendance/DailyRegisterPDF'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

interface ClassOption { id: string; name: string }
interface TermOption { id: string; name: string; session_name?: string }

export default function AttendanceReportsPage() {
  const t = useTranslations('attRep')
  const locale = useLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale
  // Plain strings for the PDFs (the PDF renderer has no access to next-intl hooks)
  const pdfLabels = useMessages().attPdf as unknown as Record<string, string>

  const supabase = createClient()
  const [classes, setClasses] = useState<ClassOption[]>([])
  const [terms, setTerms] = useState<TermOption[]>([])
  const [groupId, setGroupId] = useState('')
  const [termId, setTermId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0])
  const [generating, setGenerating] = useState<'report' | 'register' | 'excel' | null>(null)
  const [userName, setUserName] = useState('')
  const [userRole, setUserRole] = useState('')

  useEffect(() => {
    async function load() {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return
      const { data: profile } = await supabase.from('users').select('organization_id, role, name').eq('id', user.id).single()
      setUserName(profile?.name ?? '')
      setUserRole(profile?.role ?? '')

      const groupsQuery = supabase.from('groups').select('id, name').eq('type', 'class').eq('is_active', true).order('name')
      const { data: groupData } = profile?.organization_id
        ? await groupsQuery.eq('organization_id', profile.organization_id)
        : await groupsQuery.eq('instructor_id', user.id)
      setClasses(groupData ?? [])
      if (groupData && groupData.length > 0) setGroupId(groupData[0].id)

      const sessionsQuery = profile?.organization_id
        ? supabase.from('academic_sessions').select('id').eq('organization_id', profile.organization_id)
        : supabase.from('academic_sessions').select('id').eq('instructor_id', user.id)
      const { data: sessions } = await sessionsQuery
      const sessionIds = (sessions ?? []).map(s => s.id)
      if (sessionIds.length > 0) {
        const { data: termsData } = await supabase
          .from('terms').select('id, name, session_id, session:academic_sessions(name)')
          .in('session_id', sessionIds).order('name')
        const enriched = (termsData ?? []).map((tm: any) => ({ id: tm.id, name: tm.name, session_name: tm.session?.name }))
        setTerms(enriched)
        if (enriched.length > 0) setTermId(enriched[0].id)
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function fetchReportData(): Promise<any> {
    const params = new URLSearchParams({ groupId, termId, startDate, endDate })
    const res = await fetch(`/api/attendance/report?${params}`)
    const data = await res.json()
    if (data.error) throw new Error(data.error)
    return data
  }

  async function generateReport() {
    if (!groupId || !termId || !startDate || !endDate) { toast.error(t('selectErr')); return }
    setGenerating('report')
    try {
      const data = await fetchReportData()
      const doc = (
        <AttendanceReportPDF
          school={data.school} classInfo={data.class} term={data.term} period={data.period}
          schoolDays={data.school_days} students={data.students}
          preparedByName={userName} preparedByTitle={userRole === 'admin' ? t('prepAdmin') : t('prepTeacher')}
          labels={pdfLabels} locale={dateLocale}
        />
      )
      const blob = await pdf(doc).toBlob()
      saveAs(blob, `${data.class.name}_Attendance_Report_${startDate}_to_${endDate}.pdf`)
      toast.success(t('reportDone'))
    } catch (e) {
      console.error(e)
      toast.error(t('failReport'))
    } finally {
      setGenerating(null)
    }
  }

  async function generateRegister() {
    if (!groupId || !termId || !startDate || !endDate) { toast.error(t('selectErr')); return }
    setGenerating('register')
    try {
      const data = await fetchReportData()
      const doc = (
        <DailyRegisterPDF school={data.school} classInfo={data.class} term={data.term}
          students={data.students} dailyRegister={data.daily_register}
          labels={pdfLabels} locale={dateLocale} />
      )
      const blob = await pdf(doc).toBlob()
      saveAs(blob, `${data.class.name}_Daily_Register_${startDate}_to_${endDate}.pdf`)
      toast.success(t('registerDone'))
    } catch (e) {
      console.error(e)
      toast.error(t('failRegister'))
    } finally {
      setGenerating(null)
    }
  }

  async function generateExcel() {
    if (!groupId || !termId || !startDate || !endDate) { toast.error(t('selectErr')); return }
    setGenerating('excel')
    try {
      const data = await fetchReportData()
      const headers = [t('colNum'), t('colStudent'), t('colAdm'), t('colPresent'), t('colAbsent'), t('colLate'), t('colPct')]
      const rows = data.students.map((s: any, i: number) => [
        i + 1, `${s.last_name} ${s.first_name}`, s.admission_number ?? '',
        s.days_present, s.days_absent, s.days_late, s.attendance_percentage ?? '',
      ])
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet([[t('excelTitle', { name: data.class.name })], [], headers, ...rows])
      XLSX.utils.book_append_sheet(wb, ws, t('sheet').slice(0, 31))
      XLSX.writeFile(wb, `${data.class.name}_Attendance_${startDate}_to_${endDate}.xlsx`)
      toast.success(t('excelDone'))
    } catch (e) {
      console.error(e)
      toast.error(t('failExcel'))
    } finally {
      setGenerating(null)
    }
  }

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      <div className="card p-5 flex flex-col gap-3">
        <div>
          <label className="block text-xs font-medium text-ink mb-1">{t('class')}</label>
          <select value={groupId} onChange={e => setGroupId(e.target.value)} className="input">
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-ink mb-1">{t('term')}</label>
          <select value={termId} onChange={e => setTermId(e.target.value)} className="input">
            {terms.map(tm => <option key={tm.id} value={tm.id}>{tm.session_name} {'\u2014'} {tm.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('startDate')}</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{t('endDate')}</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="input" />
          </div>
        </div>

        <div className="flex gap-2 flex-wrap pt-2 border-t border-surface-100">
          <button onClick={generateReport} disabled={generating !== null} className="btn-primary btn-sm btn flex items-center gap-1.5">
            {generating === 'report' ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />} {t('btnReport')}
          </button>
          <button onClick={generateRegister} disabled={generating !== null} className="btn-secondary btn-sm btn flex items-center gap-1.5">
            {generating === 'register' ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />} {t('btnRegister')}
          </button>
          <button onClick={generateExcel} disabled={generating !== null} className="btn-secondary btn-sm btn flex items-center gap-1.5">
            {generating === 'excel' ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />} {t('btnExcel')}
          </button>
        </div>
      </div>
    </div>
  )
}