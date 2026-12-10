'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

interface Props {
  groups: { id: string; name: string; code?: string | null }[]
  subjects: { id: string; name: string; code?: string | null; template_id?: string | null }[]
  selectedGroupId: string
  selectedSubjectId: string
  userRole?: 'admin' | 'class_teacher' | 'subject_teacher' | 'solo'
  lockSubject?: boolean
}

export default function ScoreSelectors({
  groups,
  subjects,
  selectedGroupId,
  selectedSubjectId,
  userRole,
  lockSubject = false
}: Props) {
  const t = useTranslations('comp')
  const router = useRouter()

  const handleGroupChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    router.push(`/scores?class=${e.target.value}`)
  }

  const handleSubjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    router.push(`/scores?class=${selectedGroupId}&subject=${e.target.value}`)
  }

  const isSubjectLocked = lockSubject || (userRole === 'subject_teacher' && subjects.length === 1)

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-ink">{t('class')}</label>
        <select
          value={selectedGroupId}
          onChange={handleGroupChange}
          className="input min-w-[180px]"
        >
          <option value="">{t('selectClass')}</option>
          {groups.map(g => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
      </div>

      {selectedGroupId && (
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-ink">{t('subject')}</label>
          <select
            value={selectedSubjectId}
            onChange={handleSubjectChange}
            className="input min-w-[180px]"
            disabled={!selectedGroupId || subjects.length === 0 || isSubjectLocked}
          >
            <option value="">{t('selectSubject')}</option>
            {subjects.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          {isSubjectLocked && (
            <span className="text-xs text-ink-muted">{t('yourSubject')}</span>
          )}
        </div>
      )}

      {userRole && (
        <span className="text-xs text-ink-muted bg-surface-50 px-2 py-1 rounded-full">
          {userRole === 'admin' && '\uD83C\uDFEB ' + t('roleAdmin')}
          {userRole === 'class_teacher' && '\uD83D\uDC68\u200D\uD83C\uDFEB ' + t('roleClassTeacher')}
          {userRole === 'subject_teacher' && '\uD83D\uDCDA ' + t('roleSubjectTeacher')}
          {userRole === 'solo' && '\uD83D\uDC64 ' + t('roleSolo')}
        </span>
      )}
    </div>
  )
}