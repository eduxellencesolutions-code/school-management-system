'use client'

import { useTransition } from 'react'
import { setActiveCampus } from '@/app/campus-actions'
import { useTranslations as useTx } from 'next-intl'

export default function CampusSwitcher({ campuses, activeId, canSeeAll }: {
  campuses: { id: string; name: string; code: string | null }[]
  activeId: string | null
  canSeeAll: boolean
}) {
  const tx = useTx('auto.componentsCampusCampusSwitcher')
  const [pending, start] = useTransition()
  return (
    <select
      aria-label={tx('campus')}
      className="input max-w-[14rem] text-sm"
      value={activeId ?? ''}
      disabled={pending}
      onChange={(e) => start(async () => { await setActiveCampus(e.target.value || null) })}
    >
      {canSeeAll && <option value="">{tx('allCampuses')}</option>}
      {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )
}