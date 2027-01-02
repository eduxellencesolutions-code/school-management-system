export const QUALIFICATIONS: [string, string][] = [
  ['pgd', 'Postgraduate diploma (PGD)'], ['masters', "Master's"], ['mphil', 'MPhil'], ['phd', 'PhD or other doctorate'], ['other', 'Other postgraduate qualification'],
]
export const PROGRAMME_TYPES: { value: string; title: string; text: string }[] = [
  { value: 'coursework', title: 'Coursework', text: 'You take taught courses and earn a GPA. Any project is small.' },
  { value: 'mixed', title: 'Coursework and research', text: 'You take courses (with a GPA) and also do a thesis or dissertation.' },
  { value: 'research', title: 'Research only', text: 'Your programme is a thesis or dissertation. No GPA is calculated, because there are no graded courses.' },
]
export const STUDY_MODES: [string, string][] = [['full_time', 'Full-time'], ['part_time', 'Part-time'], ['distance', 'Distance learning']]
export const STATUS_LABELS: Record<string, string> = {
  not_started: 'Not started', in_progress: 'In progress', submitted: 'Submitted', awaiting_feedback: 'Awaiting feedback',
  revision_required: 'Revision required', approved: 'Approved', completed: 'Completed', delayed: 'Delayed',
}
export const ROLE_LABELS: Record<string, string> = {
  principal: 'Principal supervisor', co_supervisor: 'Co-supervisor', research_adviser: 'Research adviser', programme_coordinator: 'Programme coordinator', other: 'Other',
}
export function statusTone(status: string): 'green' | 'amber' | 'blue' | 'gray' | 'red' {
  if (status === 'approved' || status === 'completed') return 'green'
  if (status === 'revision_required' || status === 'delayed') return 'amber'
  if (status === 'in_progress' || status === 'submitted' || status === 'awaiting_feedback') return 'blue'
  return 'gray'
}
export function fmtDate(d?: string | null): string {
  if (!d) return '-'
  const dt = new Date(d.length === 10 ? `${d}T00:00:00Z` : d)
  return Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
export function fmtDateTime(d?: string | null): string {
  if (!d) return '-'
  const dt = new Date(d)
  return Number.isNaN(dt.getTime()) ? '-' : dt.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
}
export function toLocalInput(d?: string | null): string {
  if (!d) return ''
  const dt = new Date(d)
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 16)
}