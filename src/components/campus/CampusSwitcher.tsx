'use client'

import { useTransition } from 'react'
import { setActiveCampus } from '@/app/campus-actions'

export default function CampusSwitcher({ campuses, activeId, canSeeAll }: {
  campuses: { id: string; name: string; code: string | null }[]
  activeId: string | null
  canSeeAll: boolean
}) {
  const [pending, start] = useTransition()
  return (
    <select
      aria-label="Campus"
      className="input max-w-[14rem] text-sm"
      value={activeId ?? ''}
      disabled={pending}
      onChange={(e) => start(async () => { await setActiveCampus(e.target.value || null) })}
    >
      {canSeeAll && <option value="">All campuses</option>}
      {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )
}