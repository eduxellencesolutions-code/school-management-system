'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { changeStaffRole } from '@/app/(dashboard)/settings/teachers/role-actions'

const ROLES = [
  { value: 'teacher', label: 'Teacher' },
  { value: 'lecturer', label: 'Lecturer' },
  { value: 'assistant', label: 'Assistant' },
  { value: 'principal', label: 'Principal' },
]

const labelOf = (v: string) => ROLES.find(r => r.value === v)?.label ?? v

export default function StaffRoleSelect({
  teacherId,
  teacherName,
  role,
}: {
  teacherId: string
  teacherName: string
  role: string
}) {
  const router = useRouter()
  const [value, setValue] = useState(role)
  const [busy, setBusy] = useState(false)

  async function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value
    if (next === value) return

    let warning = ''
    if (value === 'principal') warning = '\n\nThey will lose Principal permissions, including approving results.'
    else if (next === 'principal') warning = '\n\nThey will gain Principal permissions, including approving results.'

    if (!confirm(`Change ${teacherName} from ${labelOf(value)} to ${labelOf(next)}?${warning}`)) return

    const sync = next === 'principal'
      ? confirm(`Also show ${teacherName} as the principal on report cards (School profile)?`)
      : false

    setBusy(true)
    const res = await changeStaffRole({ teacherId, newRole: next, syncSchoolProfile: sync })
    setBusy(false)

    if (!res.ok) {
      toast.error(res.error ?? 'Could not change the role')
      return
    }
    setValue(next)
    toast.success('Role updated. The person may need to sign in again for it to take full effect.')
    if (res.otherPrincipals && res.otherPrincipals.length > 0) {
      toast(`Still set as Principal: ${res.otherPrincipals.join(', ')}`, { duration: 9000 })
    }
    router.refresh()
  }

  return (
    <select
      className="input text-xs py-1 w-auto"
      value={value}
      onChange={onChange}
      disabled={busy}
      aria-label={`Role of ${teacherName}`}
    >
      {ROLES.map(r => (
        <option key={r.value} value={r.value}>{r.label}</option>
      ))}
    </select>
  )
}
