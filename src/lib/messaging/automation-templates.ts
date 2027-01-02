// Shared (browser and server). Default wording and allowed merge fields for automatic messages.
// Keep the wording plain (no naira sign or accents) so each message stays in one SMS part.
export const TEMPLATE_KEYS = ['result', 'absence_parent', 'absence_staff', 'fee_before', 'fee_due', 'fee_overdue', 'homework', 'invoice_issued'] as const
export type TemplateKey = (typeof TEMPLATE_KEYS)[number]

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  result: "{school_name}: {student_name}'s {term} results are ready. View them at {link}",
  homework: '{school_name}: new {subject} homework for {student_name}: {title}. Due {due_date}.',
  invoice_issued: '{school_name}: a fee invoice of {amount} for {student_name} has been issued. Due {due_date}. Please log in to the parent portal to view it.',
  absence_parent: '{school_name}: {student_name} was marked absent on {date}. Please contact the school if this is unexpected.',
  absence_staff: '{school_name}: {count} learner(s) absent on {date}. {breakdown}',
  fee_before: '{school_name}: fees for {student_name} of {amount} are due on {due_date}. Please pay before then.',
  fee_due: '{school_name}: fees for {student_name} of {amount} are due today ({due_date}).',
  fee_overdue: '{school_name}: fees for {student_name} of {amount} were due on {due_date} and are still unpaid. Please pay or contact the school.',
}

export const TEMPLATE_FIELDS: Record<TemplateKey, string[]> = {
  result: ['parent_name', 'school_name', 'student_name', 'class', 'term', 'link'],
  homework: ['parent_name', 'school_name', 'student_name', 'class', 'subject', 'title', 'due_date'],
  invoice_issued: ['parent_name', 'school_name', 'student_name', 'class', 'amount', 'due_date'],
  absence_parent: ['parent_name', 'school_name', 'student_name', 'class', 'date'],
  absence_staff: ['school_name', 'count', 'date', 'breakdown'],
  fee_before: ['parent_name', 'school_name', 'student_name', 'class', 'amount', 'due_date'],
  fee_due: ['parent_name', 'school_name', 'student_name', 'class', 'amount', 'due_date'],
  fee_overdue: ['parent_name', 'school_name', 'student_name', 'class', 'amount', 'due_date'],
}

export const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  result: 'Results published (to parents)',
  homework: 'New homework (to parents)',
  invoice_issued: 'Invoice issued (to parents)',
  absence_parent: 'Absence (to parents)',
  absence_staff: 'Daily absence summary (to principal and proprietor)',
  fee_before: 'Fee reminder: 7 days before the due date',
  fee_due: 'Fee reminder: on the due date',
  fee_overdue: 'Fee reminder: 7 days after the due date',
}

export function templateFor(templates: unknown, key: TemplateKey): string {
  const t = templates && typeof templates === 'object' ? (templates as Record<string, unknown>)[key] : null
  return typeof t === 'string' && t.trim() ? t.trim() : DEFAULT_TEMPLATES[key]
}
