'use client'
// FILE: src/components/layout/Sidebar.tsx

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { cn, getInitials } from '@/lib/utils'
import type { User, Organization } from '@/types'
import {
  LayoutDashboard, Users, BookOpen, ClipboardList,
  FileText, Settings, LogOut, ChevronRight,
  CalendarCheck, Smile, ClipboardCheck, Wallet,
  Lock, TrendingUp, Megaphone, ShieldCheck,
  TicketIcon, LineChart, Receipt, FilePlus2, CreditCard,
  Menu, X, AlertCircle,
  Building2, Building, GraduationCap, Layers, BookMarked,
  UserCog, CheckSquare, Workflow, Award, MessageSquare, History, Bell, Archive,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

interface Props {
  user: User
  org?: Organization | null
  features: string[]
  isSchoolAdmin: boolean
  permissions: string[]
}

type NavEntry = { key: string; href: string; icon: any; label?: string }

export default function Sidebar({ user, org, features, isSchoolAdmin, permissions }: Props) {
  const tx = useTx('auto.componentsLayoutSidebar')
  const t = useTranslations('nav')
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  // Mobile drawer state: closed by default. On desktop this is irrelevant
  // because CSS (md:translate-x-0, md:static) overrides it regardless.
  const [isOpen, setIsOpen] = useState(false)

  // Close the drawer automatically whenever the route changes.
  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

  async function signOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const plan = org?.subscription_plan ?? 'free'
  const isSoloTeacher = !org
  const isAdmin = user?.role === 'admin'

  // Institution-type awareness. A solo teacher (org === null) has no
  // institution type, so they fall through to the school-style nav.
  const orgType = org?.type ?? 'school'
  const isTertiary = orgType === 'university'
  const isCentre = orgType === 'centre'

  const MESSAGING_ROLES = ['proprietor', 'admin', 'school_admin', 'principal']
  const canMessage = !isSoloTeacher && !isTertiary && !isCentre && MESSAGING_ROLES.includes(String(user?.role))
  const messagingNav: NavEntry[] = canMessage
    ? [
        { key: 'messagingSend', href: '/messaging/send', icon: Megaphone, label: tx('sendMessage') },
        { key: 'messagingHistory', href: '/messaging/history', icon: History, label: tx('messageHistory') },
        { key: 'messagingAutomations', href: '/messaging/automations', icon: Bell, label: tx('automaticMessages') },
        { key: 'contacts', href: '/messaging/contacts', icon: MessageSquare, label: tx('contacts') },
        { key: 'messagingWallet', href: '/messaging/wallet', icon: Wallet, label: tx('messagingWallet') },
      ]
    : []

  const canManageAddons = !isSoloTeacher && !isCentre && MESSAGING_ROLES.includes(String(user?.role))

  const planName = t.has(`plans.${plan}`) ? t(`plans.${plan}`) : plan
  const roleKey = user?.role ?? 'teacher'
  const roleName = t.has(`roles.${roleKey}`) ? t(`roles.${roleKey}`) : roleKey

  const has = (key: string) => !isSoloTeacher && features.includes(key)
  const canDo = (permissionKey: string) => isSchoolAdmin || permissions.includes(permissionKey)

  const coreNav: NavEntry[] = [
    { key: 'dashboard', href: '/dashboard', icon: LayoutDashboard },
    ...(isSchoolAdmin && !isTertiary && !isCentre && !isSoloTeacher ? [{ key: 'termClosure', href: '/term-closure', icon: Workflow, label: tx('termClosure') }] : []),
    ...(!isTertiary && !isCentre ? [{ key: 'classes', href: '/classes', icon: BookOpen }] : []),
    ...(!isTertiary && !isCentre && (isSoloTeacher || isAdmin || isSchoolAdmin) ? [{ key: 'subjects', href: '/settings/subjects', icon: BookMarked, label: tx('subjects') }] : []),
    ...(!isSoloTeacher && !isTertiary && !isCentre && isAdmin ? [{ key: 'schoolLevels', href: '/settings/school-levels', icon: Layers, label: tx('schoolLevels') }] : []),
    { key: 'students', href: '/students', icon: Users },
    ...(!isTertiary && !isCentre ? [{ key: 'scores', href: '/scores', icon: ClipboardList }] : []),
    ...(!isTertiary ? [{ key: 'reports', href: '/reports', icon: FileText }] : []),
    ...(isSoloTeacher && !isTertiary && !isCentre ? [{ key: 'classWorkspace', href: '/class-workspace', icon: ClipboardCheck, label: tx('classTeacherWorkspace') }] : []),
    ...(!isSoloTeacher && !isTertiary && !isCentre && MESSAGING_ROLES.includes(String(user?.role)) ? [{ key: 'resultRequests', href: '/reports/requests', icon: ClipboardCheck, label: tx('resultsReady') }] : []),
    ...((isAdmin || canDo('announcements.post')) ? [{ key: 'announcements', href: '/announcements', icon: Megaphone }] : []),
    ...(!isSoloTeacher && !isTertiary && !isCentre && (isAdmin || canDo('directory.manage')) ? [{ key: 'schoolStaffDirectory', href: '/settings/staff-directory', icon: Users, label: tx('staffDirectory') }] : []),
    ...(!isSoloTeacher && !isTertiary && !isCentre ? [{ key: 'myDirectoryProfile', href: '/my-directory-profile', icon: UserCog, label: tx('myDirectoryProfile') }] : []),
    /* solo archive links removed */
  ]

  const tertiaryNav: NavEntry[] = isTertiary ? [
    { key: 'faculties', href: '/faculties', icon: Building2 },
    { key: 'departments', href: '/departments', icon: Building },
    { key: 'programmes', href: '/programmes', icon: GraduationCap },
    { key: 'cohorts', href: '/cohorts', icon: Layers },
    { key: 'courses', href: '/courses', icon: BookMarked },
    { key: 'catalogue', href: '/tertiary/catalogue', icon: BookMarked },
    { key: 'transcripts', href: '/tertiary/transcripts', icon: GraduationCap },
    { key: 'graduation', href: '/tertiary/graduation', icon: GraduationCap },
    { key: 'tertiaryCertificates', href: '/tertiary/certificates', icon: Award, label: tx('certificates') },
    { key: 'templatesTertiary', href: '/alumni/templates', icon: Layers, label: tx('certificateTemplates') },
    { key: 'myCourses', href: '/lecturer/courses', icon: UserCog },
    { key: 'resultReview', href: '/results/review', icon: CheckSquare },
    ...(isAdmin || canDo('students.manage') ? [{ key: 'admissions', href: '/tertiary/admissions', icon: ClipboardList, label: tx('admissions') }] : []),
    ...(isAdmin || canDo('students.manage') ? [{ key: 'courseRegistration', href: '/registration', icon: ClipboardCheck, label: tx('courseRegistration') }] : []),
    { key: 'registrationRequests', href: '/registration/requests', icon: CheckSquare, label: tx('registrationRequests') },
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'registrationSettings', href: '/registration/settings', icon: Settings, label: tx('registrationSettings') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'registrySetup', href: '/tertiary/registry-setup', icon: Settings, label: tx('registrySetup') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'readiness', href: '/settings/readiness', icon: Settings, label: tx('readinessReport') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'resultApproval', href: '/settings/result-approval', icon: Settings, label: tx('resultApproval') }] : []),
    ...(isAdmin && !isSoloTeacher && !isTertiary && !isCentre ? [{ key: 'resultsWorkflow', href: '/settings/results-workflow', icon: Settings, label: tx('resultsWorkflow') }] : []),
    ...(isAdmin || canDo('academic.registry_review') || canDo('research.supervise') ? [{ key: 'research', href: '/tertiary/research', icon: Settings, label: tx('postgraduateResearch') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'courseImport', href: '/tertiary/catalogue/import', icon: Settings, label: tx('importCourses') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'offeringImport', href: '/courses/import', icon: Settings, label: tx('importCourseOfferings') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'importFollowup', href: '/students/import/finalise', icon: Settings, label: tx('importFollowUp') }] : []),
    ...(isAdmin || canDo('academic.registry_review') ? [{ key: 'gradingSim', href: '/settings/grading-simulator', icon: Settings, label: tx('gradingSimulator') }] : []),
    ...(isAdmin || canDo('staff.career.view') || canDo('staff.career.manage') ? [{ key: 'hrStaff', href: '/hr', icon: UserCog, label: tx('staffAndCareerRecords') }] : []),
    ...(isAdmin || canDo('staff.career.manage') || canDo('staff.promotion.recommend') || canDo('staff.promotion.approve') ? [{ key: 'hrPromotions', href: '/hr/promotions', icon: Award, label: tx('promotions') }] : []),
    ...(isAdmin || canDo('directory.manage') || canDo('directory.publish') ? [{ key: 'hrDirectory', href: '/hr/directory', icon: Users, label: tx('personnelDirectory') }] : []),
    { key: 'hrMyCareer', href: '/hr/my-career', icon: Award, label: tx('myCareer') },
  ] : []

  // Training Centre nav group. Admin-only items are gated on permissions;
  // "My Modules" is shown to everyone in a centre org (RLS does the scoping).
  const trainingCentreNav: NavEntry[] = isCentre ? [
    ...(canDo('training.manage_programmes') ? [{ key: 'centreSetup', href: '/settings/centre-setup', icon: Settings, label: tx('centreSetup') }] : []),
    ...(canDo('training.manage_programmes') ? [{ key: 'trainingProgrammes', href: '/training/programmes', icon: Workflow }] : []),
    ...(canDo('training.manage_programmes') ? [{ key: 'trainingModules', href: '/training/modules', icon: BookMarked }] : []),
    ...(canDo('training.manage_programmes') ? [{ key: 'batches', href: '/training/batches', icon: Layers }] : []),
    ...(canDo('training.manage_enrolments') ? [{ key: 'learners', href: '/training/learners/new', icon: Users }] : []),
    ...(canDo('training.manage_enrolments') ? [{ key: 'enrolments', href: '/training/enrolments', icon: Users }] : []),
    { key: 'myModules', href: '/training/my-modules', icon: UserCog },
    ...(canDo('training.confirm_completion') ? [{ key: 'completionsReview', href: '/training/completions', icon: Award }] : []),
  ] : []

  const studentLifeNav: NavEntry[] = [
    ...(isTertiary || (has('basic_attendance') && (isAdmin || canDo('attendance.view'))) ? [{ key: 'attendance', href: isTertiary ? '/lecturer/attendance' : '/attendance', icon: CalendarCheck }] : []),
    ...(isTertiary || has('basic_attendance') ? [{ key: 'attendanceReports', href: isTertiary ? '/attendance/course-reports' : '/attendance/reports', icon: FileText }] : []),
    ...(!isTertiary && has('affective_psychomotor') ? [{ key: 'psychomotor', href: '/psychomotor', icon: Smile }] : []),
    ...(!isTertiary && has('homework') && (isAdmin || canDo('homework.view')) ? [{ key: 'homework', href: '/homework', icon: ClipboardCheck }] : []),
    ...(has('fees') && (isAdmin || canDo('fees.view')) ? [{ key: 'fees', href: '/fees', icon: Wallet }] : []),
    ...(has('fees') && canDo('fees.manage_structures') ? [{ key: 'feeStructures', href: '/fees/structures', icon: Receipt }] : []),
    ...(has('fees') && canDo('finance.issue_invoices') ? [{ key: 'issueInvoices', href: '/fees/issue-invoices', icon: FilePlus2 }] : []),
    ...(has('fees') && canDo('fees.record_payment') ? [{ key: 'recordPayments', href: '/fees/payments', icon: CreditCard }] : []),
    ...(isAdmin && has('advanced_finance_analytics') ? [{ key: 'financialAnalytics', href: '/finance-analytics', icon: LineChart }] : []),
  ]

  const governanceNav: NavEntry[] = [
    ...(isAdmin || canDo('executive.view_overview') ? [{ key: 'executive', href: '/executive', icon: TrendingUp }] : []),
    ...(isAdmin || canDo('executive.view_overview') ? [{ key: 'executiveNotifications', href: '/executive/notifications', icon: Megaphone }] : []),
    ...((isAdmin || canDo('results.lock')) && !isTertiary && !isCentre ? [{ key: 'lockResults', href: '/reports/lock', icon: Lock }] : []),
    ...(isAdmin && !isTertiary ? [{ key: 'parentManagement', href: '/parents', icon: Users }] : []),
    ...((isAdmin || canDo('promotion.view')) && !isTertiary && !isCentre && has('promotion_wizard') ? [{ key: 'promotionCenter', href: '/promotion', icon: TrendingUp }] : []),
    ...((isAdmin || canDo('promotion.configure_rules')) && !isTertiary && !isCentre && has('promotion_wizard') ? [{ key: 'promotionRules', href: '/promotion/rules', icon: Settings }] : []),
    ...(isAdmin ? [{ key: 'roles', href: '/roles', icon: ShieldCheck }] : []),
    ...((isAdmin || isSchoolAdmin) && !isSoloTeacher && !isTertiary && !isCentre ? [{ key: 'alumni', href: '/alumni', icon: GraduationCap, label: tx('alumni') }, { key: 'alumniCertificates', href: '/alumni/certificates', icon: Award, label: tx('certificates') }, { key: 'k12TranscriptsSchool', href: '/alumni/transcripts', icon: FileText, label: tx('transcripts') }, { key: 'templatesSchool', href: '/alumni/templates', icon: Layers, label: tx('templates') }] : []),
    ...(isTertiary && (isAdmin || canDo('academic.level_view')) ? [{ key: 'levelResults', href: '/level-results', icon: ClipboardList, label: tx('levelResults') }] : []),
    ...(isTertiary && (isAdmin || canDo('academic.level_submit') || canDo('academic.registry_review') || canDo('academic.department_review')) ? [{ key: 'levelSubmissions', href: '/level-results/submissions', icon: ClipboardCheck, label: tx('levelSheetSubmissions') }] : []),
    ...(isAdmin && isTertiary ? [{ key: 'levelCoordinators', href: '/settings/level-coordinators', icon: Settings, label: tx('levelCoordinators') }] : []),
    ...(!isSoloTeacher && (isAdmin || canDo('students.manage')) ? [{ key: 'parentLinks', href: '/settings/parent-links', icon: Users, label: tx('parentLinks') }] : []),
    ...(isAdmin && isTertiary ? [{ key: 'setupStatus', href: '/settings/setup-wizard', icon: AlertCircle }] : []),
    ...((isAdmin || isSchoolAdmin) && !isSoloTeacher && !isCentre ? [{ key: 'aiSetup', href: '/settings/ai-setup', icon: Workflow, label: tx('aiSetup') }] : []),
    ...(isSoloTeacher ? [{ key: 'aiSetup', href: '/settings/ai-setup/solo', icon: Workflow, label: tx('aiSetup') }] : []),
    { key: 'support', href: '/school-support', icon: TicketIcon },
  ]

  const renderLink = ({ key, href, icon: Icon, label }: NavEntry) => {
    const active = pathname === href || pathname.startsWith(href + '/')
    return (
      <Link
        key={href}
        href={href}
        prefetch={false}
        className={cn(
          'flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium transition-colors',
          active
            ? 'bg-brand-50 text-brand-700'
            : 'text-ink-muted hover:bg-surface-50 hover:text-ink'
        )}
      >
        <Icon size={15} className="shrink-0" />
        {label ?? t(`items.${key}`)}
        {active && <ChevronRight size={12} className="ml-auto text-brand-400" />}
      </Link>
    )
  }

  const userName = user?.name ?? user?.email ?? t('common.userFallback')

  return (
    <>
      {/* Mobile top bar with hamburger: only visible below md breakpoint. */}
      <div className="md:hidden w-full shrink-0 flex items-center justify-between px-4 h-12 border-b border-surface-200 bg-white sticky top-0 z-30">
        <span className="font-bold text-sm text-ink">
          {tx('eduxellence')} <span className="text-brand-500">{tx('results')}</span>
        </span>
        <button
          onClick={() => setIsOpen(true)}
          aria-label={t('common.openMenu')}
          className="p-2 -mr-2 text-ink-muted"
        >
          <Menu size={20} />
        </button>
      </div>

      {/* Backdrop: only rendered on mobile when drawer is open */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-white',
          'transition-transform duration-200 ease-in-out',
          isOpen ? 'translate-x-0' : '-translate-x-full',
          'md:static md:translate-x-0 md:w-56 md:shrink-0 md:h-screen md:sticky md:top-0',
          'border-r border-surface-200'
        )}
      >
        <div className="hidden md:flex px-4 py-4 border-b border-surface-200 items-center justify-between">
          <span className="font-bold text-sm text-ink">
            {tx('eduxellence')} <span className="text-brand-500">{tx('results')}</span>
          </span>
        </div>

        <div className="md:hidden flex justify-end px-3 pt-3">
          <button
            onClick={() => setIsOpen(false)}
            aria-label={t('common.closeMenu')}
            className="p-2 text-ink-muted"
          >
            <X size={20} />
          </button>
        </div>

        {org && (
          <div className="px-4 py-3 border-b border-surface-200">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded bg-brand-100 text-brand-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                {getInitials(org.name)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">{org.name}</p>
                {org.type !== 'school' && <span className="badge badge-blue text-[10px]">{planName}</span>}
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 px-2 py-3 flex flex-col gap-3 overflow-y-auto">
          <div className="flex flex-col gap-0.5">
            {coreNav.map(renderLink)}
          </div>

          {tertiaryNav.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-ink-faint uppercase tracking-wider">
                {t('sections.tertiary')}
              </p>
              {tertiaryNav.map(renderLink)}
            </div>
          )}

          {trainingCentreNav.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-ink-faint uppercase tracking-wider">
                {t('sections.training')}
              </p>
              {trainingCentreNav.map(renderLink)}
            </div>
          )}

          {studentLifeNav.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-ink-faint uppercase tracking-wider">
                {t('sections.studentLife')}
              </p>
              {studentLifeNav.map(renderLink)}
            </div>
          )}

          {governanceNav.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-ink-faint uppercase tracking-wider">
                {t('sections.governance')}
              </p>
              {governanceNav.map(renderLink)}
            </div>
          )}

          {messagingNav.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <p className="px-3 pt-2 pb-1 text-[10px] font-semibold text-ink-faint uppercase tracking-wider">
                {tx('messaging')}
              </p>
              {messagingNav.map(renderLink)}
            </div>
          )}

          <div className="flex flex-col gap-0.5 mt-auto">
            {canManageAddons && renderLink({ key: 'addons', href: '/settings/billing/addons', icon: CreditCard, label: 'Add-ons' })}
            {renderLink({ key: 'settings', href: '/settings', icon: Settings })}
          </div>
        </nav>

        <div className="border-t border-surface-200 p-3 flex flex-col gap-1">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <div className="w-7 h-7 rounded-full bg-ink text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
              {getInitials(userName)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate">{userName}</p>
              <p className="text-[10px] text-ink-faint truncate">{roleName}</p>
            </div>
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-2 px-3 py-2 rounded text-xs font-medium text-ink-muted hover:bg-red-50 hover:text-red-600 transition-colors w-full"
          >
            <LogOut size={13} />
            {t('common.signOut')}
          </button>
        </div>
      </aside>
    </>
  )
}
