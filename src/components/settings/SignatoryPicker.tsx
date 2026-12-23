'use client'

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

type Staff = { id: string; name: string | null; role: string | null; signature_url: string | null }

export default function SignatoryPicker({ organizationId }: { organizationId: string }) {
  const supabase: any = createClient()
  const [staff, setStaff] = useState<Staff[]>([])
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      const [{ data: users }, { data: org }] = await Promise.all([
        supabase.from('users').select('id, name, role, signature_url')
          .eq('organization_id', organizationId)
          .in('role', ['admin', 'school_admin', 'principal', 'proprietor', 'teacher'])
          .eq('is_active', true)
          .order('name'),
        supabase.from('organizations').select('principal_signatory_user_id').eq('id', organizationId).maybeSingle(),
      ])
      if (!live) return
      setStaff((users ?? []) as Staff[])
      setValue(org?.principal_signatory_user_id ?? '')
    })()
    return () => { live = false }
  }, [organizationId])

  async function save(next: string) {
    setSaving(true)
    const { error } = await supabase.rpc('update_organization_profile', { p_patch: { principal_signatory_user_id: next } })
    setSaving(false)
    if (error) { toast.error(error.message); return }
    setValue(next)
    toast.success('School signatory saved')
  }

  const chosen = staff.find((s) => s.id === value)

  return (
    <div className="mb-2">
      <label className="block text-xs font-medium text-ink mb-1">Who signs report cards as principal or head?</label>
      <select
        value={value}
        disabled={saving}
        onChange={(e) => save(e.target.value)}
        className="border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white"
      >
        <option value="">Not chosen (use the school's uploaded signature, if any)</option>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>{s.name ?? 'Unnamed'} ({s.role})</option>
        ))}
      </select>
      <p className="text-xs text-ink-muted mt-1">
        The report card uses this person's own signature. They upload it once under Settings, then Account. Class teachers' signatures are picked up automatically from each class.
      </p>
      {chosen && (
        <p className={`text-xs mt-1 ${chosen.signature_url ? 'text-green-700' : 'text-amber-700'}`}>
          {chosen.signature_url
            ? `${chosen.name ?? 'This person'} has uploaded a signature.`
            : `${chosen.name ?? 'This person'} has not uploaded a signature yet.`}
        </p>
      )}
    </div>
  )
}