// Central source of truth for plan limits and features.
// Everything else in the app should read from here — never hardcode
// a limit or feature check anywhere else.

export type PlanKey = 'free' | 'solo_teacher_pro' | 'small_school' | 'standard_school' | 'premium_school' | 'founding_500'

export type ApprovalWorkflow = 'none' | 'principal' | 'multi_level'
export type AuditLogLevel = 'none' | 'basic' | 'advanced' | 'full'
export type SupportLevel = 'community' | 'email' | 'priority' | 'dedicated'
export type ResultHistory = 'current_session' | 'unlimited'
export type BrandingLevel = 'basic' | 'full'

export interface PlanConfig {
  label: string
  limits: {
    maxStudents: number
    maxTeachers: number
    maxAdmins: number | 'unlimited'
    maxAcademicSessions: number | 'unlimited'
    maxClasses: number | 'unlimited'
    maxSubjects: number | 'unlimited'
    maxCustomTemplates: number | 'unlimited'
    maxTeacherSignatures: number | 'unlimited'
  }
  features: {
    studentRegistration: boolean
    teacherManagement: boolean
    studentPromotion: boolean
    automaticResultComputation: boolean
    pdfReportCards: boolean
    broadsheetGeneration: boolean
    excelImportExport: boolean
    attendanceManagement: boolean
    behaviouralPsychomotorAssessment: boolean
    aiGeneratedRemarks: boolean
    studentPortal: boolean
    parentPortal: boolean
    teacherPortal: boolean
    onlineResultChecker: boolean
    schoolBranding: BrandingLevel
    principalSignature: boolean
    resultApprovalWorkflow: ApprovalWorkflow
    publishLockResults: boolean
    archiveAcademicSessions: boolean
    restoreArchivedReports: boolean
    auditLogs: AuditLogLevel
    emailNotifications: boolean
    resultHistory: ResultHistory
    priorityProcessing: boolean
    prioritySupport: SupportLevel
  }
}

export const PLANS: Record<PlanKey, PlanConfig> = {
  free: {
    label: 'Free',
    limits: {
      maxStudents: 30,
      maxTeachers: 1,
      maxAdmins: 1,
      maxAcademicSessions: 1,
      maxClasses: 1,
      maxSubjects: 10,
      maxCustomTemplates: 0,
      maxTeacherSignatures: 0,
    },
    features: {
      studentRegistration: true,
      teacherManagement: false,
      studentPromotion: false,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: false,
      excelImportExport: true,
      attendanceManagement: false,
      behaviouralPsychomotorAssessment: false,
      aiGeneratedRemarks: false,
      studentPortal: false,
      parentPortal: false,
      teacherPortal: false,
      onlineResultChecker: false,
      schoolBranding: 'basic',
      principalSignature: false,
      resultApprovalWorkflow: 'none',
      publishLockResults: false,
      archiveAcademicSessions: false,
      restoreArchivedReports: false,
      auditLogs: 'none',
      emailNotifications: false,
      resultHistory: 'current_session',
      priorityProcessing: false,
      prioritySupport: 'community',
    },
  },
  solo_teacher_pro: {
    label: 'Solo Teacher Pro',
    limits: {
      maxStudents: 150,
      maxTeachers: 1,
      maxAdmins: 1,
      maxAcademicSessions: 'unlimited',
      maxClasses: 'unlimited',
      maxSubjects: 'unlimited',
      maxCustomTemplates: 3,
      maxTeacherSignatures: 1,
    },
    features: {
      studentRegistration: true,
      teacherManagement: false,
      studentPromotion: true,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: true,
      excelImportExport: true,
      attendanceManagement: false,
      behaviouralPsychomotorAssessment: false,
      aiGeneratedRemarks: true,
      studentPortal: false,
      parentPortal: false,
      teacherPortal: false,
      onlineResultChecker: false,
      schoolBranding: 'basic',
      principalSignature: false,
      resultApprovalWorkflow: 'none',
      publishLockResults: false,
      archiveAcademicSessions: true,
      restoreArchivedReports: true,
      auditLogs: 'none',
      emailNotifications: false,
      resultHistory: 'unlimited',
      priorityProcessing: false,
      prioritySupport: 'email',
    },
  },
  small_school: {
    label: 'Small School',
    limits: {
      maxStudents: 100,
      maxTeachers: 25,
      maxAdmins: 2,
      maxAcademicSessions: 'unlimited',
      maxClasses: 'unlimited',
      maxSubjects: 'unlimited',
      maxCustomTemplates: 2,
      maxTeacherSignatures: 5,
    },
    features: {
      studentRegistration: true,
      teacherManagement: true,
      studentPromotion: true,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: true,
      excelImportExport: true,
      attendanceManagement: true,
      behaviouralPsychomotorAssessment: true,
      aiGeneratedRemarks: true,
      studentPortal: true,
      parentPortal: true,
      teacherPortal: true,
      onlineResultChecker: true,
      schoolBranding: 'full',
      principalSignature: true,
      resultApprovalWorkflow: 'principal',
      publishLockResults: true,
      archiveAcademicSessions: true,
      restoreArchivedReports: true,
      auditLogs: 'basic',
      emailNotifications: true,
      resultHistory: 'unlimited',
      priorityProcessing: false,
      prioritySupport: 'email',
    },
  },
  standard_school: {
    label: 'Standard School',
    limits: {
      maxStudents: 300,
      maxTeachers: 100,
      maxAdmins: 10,
      maxAcademicSessions: 'unlimited',
      maxClasses: 'unlimited',
      maxSubjects: 'unlimited',
      maxCustomTemplates: 5,
      maxTeacherSignatures: 'unlimited',
    },
    features: {
      studentRegistration: true,
      teacherManagement: true,
      studentPromotion: true,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: true,
      excelImportExport: true,
      attendanceManagement: true,
      behaviouralPsychomotorAssessment: true,
      aiGeneratedRemarks: true,
      studentPortal: true,
      parentPortal: true,
      teacherPortal: true,
      onlineResultChecker: true,
      schoolBranding: 'full',
      principalSignature: true,
      resultApprovalWorkflow: 'multi_level',
      publishLockResults: true,
      archiveAcademicSessions: true,
      restoreArchivedReports: true,
      auditLogs: 'advanced',
      emailNotifications: true,
      resultHistory: 'unlimited',
      priorityProcessing: true,
      prioritySupport: 'priority',
    },
  },
  premium_school: {
    label: 'Premium School',
    limits: {
      maxStudents: 500,
      maxTeachers: 300,
      maxAdmins: 'unlimited',
      maxAcademicSessions: 'unlimited',
      maxClasses: 'unlimited',
      maxSubjects: 'unlimited',
      maxCustomTemplates: 'unlimited',
      maxTeacherSignatures: 'unlimited',
    },
    features: {
      studentRegistration: true,
      teacherManagement: true,
      studentPromotion: true,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: true,
      excelImportExport: true,
      attendanceManagement: true,
      behaviouralPsychomotorAssessment: true,
      aiGeneratedRemarks: true,
      studentPortal: true,
      parentPortal: true,
      teacherPortal: true,
      onlineResultChecker: true,
      schoolBranding: 'full',
      principalSignature: true,
      resultApprovalWorkflow: 'multi_level',
      publishLockResults: true,
      archiveAcademicSessions: true,
      restoreArchivedReports: true,
      auditLogs: 'full',
      emailNotifications: true,
      resultHistory: 'unlimited',
      priorityProcessing: true,
      prioritySupport: 'dedicated',
    },
  },
  founding_500: {
    label: 'Founding 500 Promo',
    limits: {
      maxStudents: 500,
      maxTeachers: 300,
      maxAdmins: 'unlimited',
      maxAcademicSessions: 'unlimited',
      maxClasses: 'unlimited',
      maxSubjects: 'unlimited',
      maxCustomTemplates: 'unlimited',
      maxTeacherSignatures: 'unlimited',
    },
    features: {
      studentRegistration: true,
      teacherManagement: true,
      studentPromotion: true,
      automaticResultComputation: true,
      pdfReportCards: true,
      broadsheetGeneration: true,
      excelImportExport: true,
      attendanceManagement: true,
      behaviouralPsychomotorAssessment: true,
      aiGeneratedRemarks: true,
      studentPortal: true,
      parentPortal: true,
      teacherPortal: true,
      onlineResultChecker: true,
      schoolBranding: 'full',
      principalSignature: true,
      resultApprovalWorkflow: 'multi_level',
      publishLockResults: true,
      archiveAcademicSessions: true,
      restoreArchivedReports: true,
      auditLogs: 'full',
      emailNotifications: true,
      resultHistory: 'unlimited',
      priorityProcessing: true,
      prioritySupport: 'dedicated',
    },
  },
}

export const K12_ALL_FEATURES_PLAN_KEY = 'k12_all_features'

const allFeaturesOn = Object.fromEntries(
  Object.entries(PLANS.premium_school.features).map(([k, v]) => [k, typeof v === 'boolean' ? true : v])
) as PlanConfig['features']

const K12_ALL_FEATURES: PlanConfig = {
  ...PLANS.premium_school,
  label: 'Eduxellence Results',
  limits: {
    maxStudents: Number.MAX_SAFE_INTEGER,
    maxTeachers: Number.MAX_SAFE_INTEGER,
    maxAdmins: 'unlimited',
    maxAcademicSessions: 'unlimited',
    maxClasses: 'unlimited',
    maxSubjects: 'unlimited',
    maxCustomTemplates: 'unlimited',
    maxTeacherSignatures: 'unlimited',
  },
  features: allFeaturesOn,
}

// K-12 schools get every feature with no limits. Payment applies only at result generation.
export function effectivePlanFor(orgType: string | null | undefined, plan: string | null | undefined): string {
  return orgType === 'school' ? K12_ALL_FEATURES_PLAN_KEY : (plan ?? 'free')
}

export function getPlanConfig(plan: string | null | undefined): PlanConfig {
  if (plan === K12_ALL_FEATURES_PLAN_KEY) return K12_ALL_FEATURES
  const key = (plan ?? 'free') as PlanKey
  return PLANS[key] ?? PLANS.free
}
