import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import SubmitClassPanel from '@/components/reports/SubmitClassPanel'
import { getTranslations, getLocale } from 'next-intl/server'
import { Plus, FileText, Download, Archive, Trash2, AlertCircle } from 'lucide-react'
import DeleteReportButton from '@/components/reports/DeleteReportButton'
import ApproveButton from '@/components/reports/ApproveButton'
import NeedHelp from '@/components/support/NeedHelp'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { checkResultGenerationAccess } from '@/lib/billing/resultGate'

export const runtime = 'nodejs'

export default async function ReportsPage() {
  const t = await getTranslations('reportsPage')
  const locale = await getLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale

  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  // FIX: Added !users_organization_id_fkey to resolve ambiguous relation
  const { data: profile } = await supabase
    .from('users').select('*, organization:organizations!users_organization_id_fkey(*)')
    .eq('id', authUser.id).single()

  const orgId = profile?.organization_id

  // Both 'admin' and 'school_admin' are valid roles in the enum
  const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'
  const isPrincipal = profile?.role === 'principal'
  const isSolo = !profile?.organization_id

  // Check active paid subscription + quote for organizations
  let subActive = true
  let quote: {
    active_student_count?: number
    local_currency?: string
    local_amount?: number
  } | null = null

  if (orgId) {
    const access = await checkResultGenerationAccess(supabase, orgId)
    subActive = access.allowed
    quote = access.allowed ? null : (access.quote ?? null)
    if (!access.allowed) {
      const { count: coveredClasses } = await supabase
        .from('class_result_entitlements')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .in('status', ['covered', 'generated', 'published'])
      if ((coveredClasses ?? 0) > 0) {
        subActive = true
        quote = null
      }
    }
  }

  // Permission check for results.view
  const { data: hasResultsViewData } = orgId
    ? await supabase.rpc('has_permission', { p_user_id: authUser.id, p_permission_key: 'results.view' })
    : { data: false }
  const hasResultsView = !!hasResultsViewData

  let myClassTeacherOf: string[] = []
  // Only fetch class teacher assignments if not admin, not solo, and not principal
  if (!isSolo && !isAdmin && !isPrincipal) {
    const { data: assignments } = await supabase
      .from('teacher_assignments')
      .select('class_id')
      .eq('teacher_id', authUser.id)
      .eq('role', 'class_teacher')
    myClassTeacherOf = (assignments ?? []).map(a => a.class_id).filter(Boolean)
  }

  // Subject teacher assignments too
  let mySubjectClassIds: string[] = []
  if (!isSolo && (isPrincipal || !isAdmin)) {
    const { data: subjectAssignments } = await supabase
      .from('teacher_assignments')
      .select('class_id')
      .eq('teacher_id', authUser.id)
      .eq('role', 'subject_teacher')
    mySubjectClassIds = (subjectAssignments ?? []).map(a => a.class_id).filter(Boolean)
  }

  // Combine both for "My Reports"
  const myOwnClassIds = [...new Set([...myClassTeacherOf, ...mySubjectClassIds])]

  // Reports fetch
  let myReports: any[] = []
  let pendingApprovalReports: any[] = []
  let reportsError = null

  if (orgId && (isAdmin || hasResultsView)) {
    // Admin (or staff with results.view) sees all reports in the organization
    const res = await supabase.from('reports')
      .select('*, group:groups(name, id), learner:learners(first_name, last_name), created_by_user:users!reports_created_by_fkey(name)')
      .eq('organization_id', orgId)
      .eq('deleted', false)
      .neq('report_status', 'archived')
      .order('created_at', { ascending: false })
    myReports = res.data ?? []
    reportsError = res.error
  } else if (orgId && isPrincipal) {
    // "My Reports": reports the principal created OR in their assigned classes
    const myRes = await supabase.from('reports')
      .select('*, group:groups(name, id), learner:learners(first_name, last_name), created_by_user:users!reports_created_by_fkey(name)')
      .eq('organization_id', orgId)
      .eq('deleted', false)
      .neq('report_status', 'archived')
      .or(`created_by.eq.${authUser.id},group_id.in.(${myOwnClassIds.length > 0 ? myOwnClassIds.join(',') : '00000000-0000-0000-0000-000000000000'})`)
      .order('created_at', { ascending: false })

    // "Pending Approval": org-wide, anything awaiting principal action (excluding their own)
    const pendingRes = await supabase.from('reports')
      .select('*, group:groups(name, id), learner:learners(first_name, last_name), created_by_user:users!reports_created_by_fkey(name)')
      .eq('organization_id', orgId)
      .eq('deleted', false)
      .in('report_status', ['submitted', 'approved'])
      .neq('created_by', authUser.id)
      .order('created_at', { ascending: false })

    myReports = myRes.data ?? []
    pendingApprovalReports = pendingRes.data ?? []
    reportsError = myRes.error || pendingRes.error
  } else if (orgId && !isAdmin && !isPrincipal) {
    // Institution teacher: reports they created, plus reports for their assigned classes
    const res = await supabase.from('reports')
      .select('*, group:groups(name, id), learner:learners(first_name, last_name), created_by_user:users!reports_created_by_fkey(name)')
      .eq('organization_id', orgId)
      .eq('deleted', false)
      .neq('report_status', 'archived')
      .or(`created_by.eq.${authUser.id},group_id.in.(${myOwnClassIds.length > 0 ? myOwnClassIds.join(',') : '00000000-0000-0000-0000-000000000000'})`)
      .order('created_at', { ascending: false })
    myReports = res.data ?? []
    reportsError = res.error
  } else {
    // Solo teacher: only their own reports (excluding archived)
    const res = await supabase.from('reports')
      .select('*, group:groups(name, id), learner:learners(first_name, last_name), created_by_user:users!reports_created_by_fkey(name)')
      .eq('created_by', authUser.id)
      .eq('deleted', false)
      .neq('report_status', 'archived')
      .order('created_at', { ascending: false })
    myReports = res.data ?? []
    reportsError = res.error
  }

  if (reportsError) {
    console.error('Error fetching reports:', reportsError)
  }

  // Classes (no !inner on either query)
  const { data: classes, error: classesError } = await (orgId
    ? supabase.from('groups').select(`
        id,
        name,
        session:academic_sessions(name),
        term:terms(name)
      `)
        .eq('organization_id', orgId).eq('is_active', true).order('name')
    : supabase.from('groups').select(`
        id,
        name,
        session:academic_sessions(name),
        term:terms(name)
      `)
        .eq('instructor_id', authUser.id).eq('is_active', true).order('name')
  )

  if (classesError) {
    console.error('Error fetching classes:', classesError)
  }

  // Statistics
  const totalReports = myReports?.length ?? 0
  const completedReports = myReports?.filter(r => r.status === 'ready').length ?? 0
  const processingReports = myReports?.filter(r => r.status === 'processing' || r.status === 'pending').length ?? 0
  const failedReports = myReports?.filter(r => r.status === 'failed').length ?? 0

  // Badge functions
  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      ready: 'bg-green-100 text-green-800',
      processing: 'bg-amber-100 text-amber-800',
      failed: 'bg-red-100 text-red-800',
      pending: 'bg-gray-100 text-gray-800',
    }
    const key = status && styles[status] ? status : 'pending'
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[key]}`}>
        {t(`status.${key}`)}
      </span>
    )
  }

  const getReportStatusBadge = (reportStatus: string) => {
    const styles: Record<string, string> = {
      draft: 'bg-gray-100 text-gray-700',
      submitted: 'bg-amber-100 text-amber-800',
      approved: 'bg-blue-100 text-blue-800',
      published: 'bg-green-100 text-green-800',
      archived: 'bg-surface-200 text-ink-faint',
    }
    const prefix: Record<string, string> = {
      submitted: '\uD83D\uDFE8 ',
      published: '\uD83D\uDFE9 ',
    }
    const key = reportStatus && styles[reportStatus] ? reportStatus : 'draft'
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[key]}`}>
        {prefix[key] ?? ''}{t(`reportStatus.${key}`)}
      </span>
    )
  }

  const dash = '\u2014'

  // Render helper
  function renderReportList(reports: any[], isAdmin: boolean, isSolo: boolean, isPrincipal: boolean = false) {
    if (!reports || reports.length === 0) {
      return (
        <div className="px-5 py-8 text-center text-sm text-ink-muted">
          {t('noReports')}
        </div>
      )
    }

    return (
      <div className="divide-y divide-surface-200">
        {reports.map((report) => {
          const groupName = (report.group as { name: string } | null)?.name || dash
          const createdBy = (report.created_by_user as { name: string } | null)?.name || dash
          const canDelete = isAdmin || isSolo

          return (
            <div key={report.id} className="px-5 py-4 flex items-center justify-between hover:bg-surface-50 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded bg-brand-50 text-brand-600 flex items-center justify-center">
                  <FileText size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-ink">{groupName}</p>
                    {getStatusBadge(report.status)}
                    {getReportStatusBadge(report.report_status)}
                  </div>
                  <p className="text-xs text-ink-muted">{t('createdBy', { name: createdBy })}</p>
                  <p className="text-xs text-ink-faint">
                    {report.created_at ? new Date(report.created_at).toLocaleDateString(dateLocale, {
                      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                    }) : dash}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {report.status === 'ready' && report.download_url && (
                  <a href={report.download_url} download className="btn-secondary btn-sm btn flex items-center gap-1">
                    <Download size={14} /> {t('download')}
                  </a>
                )}

                {/* Approve button: only for principals on submitted reports */}
                {isPrincipal && report.report_status === 'submitted' && (
                  <ApproveButton reportId={report.id} />
                )}

                <Link href={`/reports/${report.id}`} className="btn-primary btn-sm btn">{t('view')}</Link>
                <DeleteReportButton
                  reportId={report.id}
                  reportName={groupName}
                  canDelete={canDelete}
                />
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="page-title">{t('title')}</h1>
            <NeedHelp text={t('help')} />
          </div>
          <p className="page-subtitle">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          {classes && classes.length > 0 && ((isAdmin || isPrincipal || isSolo || String(profile?.role) === 'proprietor') || myClassTeacherOf.length > 0) && (
            <Link href="/reports/generate" className="btn-primary btn">
              <Plus size={15} /> {t('generate')}
            </Link>
          )}
          {!(isAdmin || isPrincipal || isSolo || String(profile?.role) === 'proprietor') && myClassTeacherOf.length === 0 && (
              <span className="text-xs text-ink-muted max-w-xs">You are not assigned as a class teacher. Please talk to your school admin if you should generate results.</span>
            )}
            <Link href="/reports/archive" className="btn-secondary btn">
            <Archive size={15} /> {t('archive')}
          </Link>
          <Link href="/reports/trash" className="btn-secondary btn">
            <Trash2 size={15} /> {t('trash')}
          </Link>
        </div>
      </div>

      {!subActive && quote && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-4 mb-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-amber-900">{isAdmin || isPrincipal ? 'Payment required to generate results' : 'Waiting for your school administration to pay before results can be generated. Please tell them your class is ready.'}</p>
              <p className="text-sm text-amber-800 mt-1">
                You have <strong>{quote.active_student_count} active students</strong> this term.
                Total: <strong>{quote.local_currency === 'NGN' ? '₦' : ''}{quote.local_amount?.toLocaleString()}</strong>
              </p>
              <Link
                href="/settings/billing/upgrade"
                className={isAdmin || isPrincipal ? 'inline-flex items-center gap-2 mt-3 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700' : 'hidden'}
              >
                Pay Now to Generate Results
              </Link>
            </div>
          </div>
        </div>
      )}

      {!(isAdmin || isPrincipal || isSolo || String(profile?.role) === 'proprietor') && myClassTeacherOf.length > 0 && !subActive && (
          <SubmitClassPanel classes={(classes ?? []).filter((c: any) => myClassTeacherOf.includes(c.id)).map((c: any) => ({ id: c.id, name: c.name }))} />
        )}

        {/* Statistics cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card"><div className="stat-value">{totalReports}</div><div className="stat-label">{t('total')}</div></div>
        <div className="stat-card border-green-200"><div className="stat-value text-green-600">{completedReports}</div><div className="stat-label">{t('ready')}</div></div>
        <div className="stat-card border-amber-200"><div className="stat-value text-amber-600">{processingReports}</div><div className="stat-label">{t('processing')}</div></div>
        <div className="stat-card border-red-200"><div className="stat-value text-red-600">{failedReports}</div><div className="stat-label">{t('failed')}</div></div>
      </div>

      {/* PRINCIPAL VIEW: two sections */}
      {isPrincipal ? (
        <>
          <div className="card">
            <div className="card-header flex items-center justify-between">
              <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
                {'\uD83D\uDCCB'} {t('myReports')}
              </h2>
              <span className="text-xs text-ink-muted">{t('count', { count: myReports.length })}</span>
            </div>
            {renderReportList(myReports, isAdmin, isSolo, isPrincipal)}
          </div>

          <div className="card">
            <div className="card-header flex items-center justify-between">
              <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
                {'\uD83D\uDFE8'} {t('pending')}
              </h2>
              <span className="text-xs text-ink-muted">
                {t('awaitingCount', { count: pendingApprovalReports.length })}
              </span>
            </div>
            {pendingApprovalReports.length > 0 ? (
              renderReportList(pendingApprovalReports, isAdmin, isSolo, isPrincipal)
            ) : (
              <div className="px-5 py-8 text-center text-sm text-ink-muted">
                {t('noPending')}
              </div>
            )}
          </div>
        </>
      ) : (
        /* NON-PRINCIPAL VIEW: single list */
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="font-semibold text-sm text-ink">{t('allReports')}</h2>
            <span className="text-xs text-ink-muted">{t('count', { count: myReports.length })}</span>
          </div>
          {renderReportList(myReports, isAdmin, isSolo, false)}
        </div>
      )}
    </div>
  )
}
