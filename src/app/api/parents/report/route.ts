import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

interface StudentRemarkEntry { teacher_remark?: string; principal_remark?: string }

type Found = {
  entry: any
  classSize: number
  classAverageTotal: number | null
  termName: string | null
  sessionName: string | null
  remarks: StudentRemarkEntry | null
  publishedAt: string | null
  groupId: string
  termId: string | null
  reportId: string | null
  publicationId: string | null
}

const at = (iso: string | null) => (iso ? new Date(iso).getTime() || 0 : 0)

export async function GET(request: Request) {
  const supabase = await createClient()

  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: parentAccount, error: parentError } = await supabase
    .from('parent_accounts').select('id').eq('auth_user_id', user.id).single()
  if (parentError || !parentAccount) return NextResponse.json({ error: 'No parent account found for this user' }, { status: 404 })

  const { searchParams } = new URL(request.url)
  const learnerId = searchParams.get('learnerId')
  if (!learnerId) return NextResponse.json({ error: 'Missing learnerId' }, { status: 400 })

  const { data: link, error: linkError } = await supabase
    .from('parent_learner_links').select('learner_id').eq('parent_id', parentAccount.id).eq('learner_id', learnerId).maybeSingle()
  if (linkError || !link) return NextResponse.json({ error: 'This student is not linked to your account' }, { status: 403 })

  const { data: learner, error: learnerError } = await supabase
    .from('learners').select('id, first_name, last_name, admission_number, gender, group_id, organization_id').eq('id', learnerId).single()
  if (learnerError || !learner) return NextResponse.json({ error: 'Student not found' }, { status: 404 })

  const { data: currentGroup } = learner.group_id
    ? await supabase.from('groups').select('name').eq('id', learner.group_id).single()
    : { data: null }

  const admin = createAdminClient()
  let found: Found | null = null

  // 1. The locked per-learner copy written when results are published. The database limits it to this parent's linked children.
  const { data: snaps } = await (supabase as any)
    .from('published_learner_results').select('publication_id, group_id, term_id, data')
    .eq('learner_id', learnerId).is('superseded_at', null)
  for (const s of (snaps ?? []) as any[]) {
    const d = s.data ?? {}
    if (!d.entry) continue
    const published = d.published_at ? String(d.published_at) : null
    if (!found || at(published) > at(found.publishedAt)) {
      found = {
        entry: d.entry,
        classSize: Number(d.class_size ?? 0),
        classAverageTotal: d.class_average_total == null ? null : Number(d.class_average_total),
        termName: d.term_name ?? null,
        sessionName: d.session_name ?? null,
        remarks: (d.remarks ?? null) as StudentRemarkEntry | null,
        publishedAt: published,
        groupId: s.group_id,
        termId: s.term_id ?? null,
        reportId: null,
        publicationId: s.publication_id ?? null,
      }
    }
  }

  // 2. Schools not on the results workflow: the published report, read on the server only after the link check above.
  const { data: candidateReports, error: reportError } = await admin
    .from('reports')
    .select('id, group_id, term_id, session_id, report_data, student_remarks, published_at')
    .eq('type', 'broadsheet')
    .eq('report_status', 'published')
    .eq('deleted', false)
    .or(learner.organization_id ? 'organization_id.eq.' + learner.organization_id : 'organization_id.is.null')
    .order('published_at', { ascending: false })
  if (reportError) return NextResponse.json({ error: reportError.message }, { status: 500 })

  const legacy = (candidateReports ?? []).find((r: any) => {
    const data = r.report_data as { learners?: Array<{ learner_id: string }> }
    return (data?.learners ?? []).some((l) => l.learner_id === learnerId)
  }) as any
  if (legacy && (!found || at(legacy.published_at) > at(found.publishedAt))) {
    const list = ((legacy.report_data as any)?.learners ?? []) as any[]
    const entry = list.find((rl) => rl.learner_id === learnerId)
    if (entry) {
      const remarksMap = (legacy.student_remarks ?? {}) as Record<string, StudentRemarkEntry>
      found = {
        entry,
        classSize: list.length,
        classAverageTotal: list.length > 0 ? list.reduce((sum, l) => sum + (l.overall_total ?? 0), 0) / list.length : null,
        termName: null,
        sessionName: null,
        remarks: remarksMap[learnerId] ?? null,
        publishedAt: legacy.published_at ?? null,
        groupId: legacy.group_id,
        termId: legacy.term_id ?? null,
        reportId: legacy.id,
        publicationId: null,
      }
    }
  }

  if (!found) {
    return NextResponse.json({
      learner: { name: `${learner.first_name} ${learner.last_name}`, className: currentGroup?.name ?? null },
      report: null,
      message: 'No published result is available for this student yet.',
    })
  }

  if (found.publicationId && !found.reportId) {
    const { data: pub } = await (admin as any).from('result_publications').select('report_id').eq('id', found.publicationId).maybeSingle()
    found.reportId = pub?.report_id ?? null
  }

  const { data: reportGroup } = await supabase.from('groups').select('name, instructor_id').eq('id', found.groupId).single()
  const { data: teacher } = reportGroup?.instructor_id
    ? await supabase.from('users').select('name').eq('id', reportGroup.instructor_id).single()
    : { data: null }

  let termName = found.termName
  let sessionName = found.sessionName
  if ((!termName || !sessionName) && found.termId) {
    const { data: term } = await supabase.from('terms').select('name, session_id').eq('id', found.termId).single()
    termName = termName ?? term?.name ?? null
    if (!sessionName && term?.session_id) {
      const { data: session } = await supabase.from('academic_sessions').select('name').eq('id', term.session_id).single()
      sessionName = session?.name ?? null
    }
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('name, motto, address, logo_url, principal_name, principal_title, principal_signature_url, teacher_signature_url')
    .eq('id', learner.organization_id)
    .single()

  let teacherSignatureUrl: string | null = null
  let principalSignatureUrl: string | null = null
  if (org?.teacher_signature_url) {
    const { data: signed } = await supabase.storage.from('signatures').createSignedUrl(org.teacher_signature_url, 3600)
    teacherSignatureUrl = signed?.signedUrl ?? null
  }
  if (org?.principal_signature_url) {
    const { data: signed } = await supabase.storage.from('signatures').createSignedUrl(org.principal_signature_url, 3600)
    principalSignatureUrl = signed?.signedUrl ?? null
  }

  const { getPrincipalSignatory, getClassTeacherSignatory } = await import('@/lib/media/signatories')
  const principalSig = (learner.organization_id ? await getPrincipalSignatory(learner.organization_id) : { name: null, signatureUrl: null }) as { name?: string | null; signatureUrl?: string | null }
  principalSignatureUrl = principalSig.signatureUrl ?? null
  const classTeacherSig = await getClassTeacherSignatory(found.groupId)
  if (classTeacherSig.name) teacherSignatureUrl = classTeacherSig.signatureUrl ?? null

  const entry = found.entry
  return NextResponse.json({
    school: { name: org?.name ?? null, motto: org?.motto ?? null, logoUrl: org?.logo_url ?? null },
    learner: {
      name: `${learner.first_name} ${learner.last_name}`,
      admissionNumber: learner.admission_number,
      gender: learner.gender,
      className: reportGroup?.name ?? currentGroup?.name ?? null,
    },
    term: { name: termName, sessionName },
    report: {
      average: entry.average,
      grandTotal: entry.overall_total,
      position: entry.position,
      classSize: found.classSize,
      classAverageTotal: found.classAverageTotal,
      grade: entry.grade,
      remark: entry.remark,
      publishedAt: found.publishedAt,
      subjects: entry.subject_details,
    },
    remarks: { teacher: found.remarks?.teacher_remark ?? null, principal: found.remarks?.principal_remark ?? null },
    signatories: {
      teacherName: classTeacherSig.name ?? teacher?.name ?? null,
      teacherSignatureUrl,
      principalName: principalSig.name ?? org?.principal_name ?? null,
      principalTitle: org?.principal_title ?? 'Head Teacher',
      isSolo: !learner.organization_id,
      principalSignatureUrl,
    },
    reportId: found.reportId,
  })
}
