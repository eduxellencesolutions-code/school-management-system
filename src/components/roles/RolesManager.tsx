'use client'

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Plus, ChevronDown, ChevronUp, Sparkles, UserPlus, X } from 'lucide-react'

interface Role {
  id: string
  name: string
  description: string | null
  is_system_default: boolean
  permissions: string[]
  staffCount: number
}

interface Permission {
  key: string
  category: string
}

interface StaffMember {
  id: string
  name: string
  email: string
  role: string
  assignedRoles: Array<{ assignmentId: string; roleId: string; roleName: string }>
}

// `key` and `category` are stored values (keep as is). Text is looked up from translations.
const PERMISSION_CATALOG: Permission[] = [
  { key: 'fees.view', category: 'fees' },
  { key: 'fees.record_payment', category: 'fees' },
  { key: 'fees.manage_structures', category: 'fees' },
  { key: 'fees.void_payment', category: 'fees' },
  { key: 'finance.issue_invoices', category: 'fees' },
  { key: 'finance.manual_allocation', category: 'fees' },
  { key: 'finance.override_duplicate_invoice', category: 'fees' },
  { key: 'results.view', category: 'results' },
  { key: 'results.enter_scores', category: 'results' },
  { key: 'results.review_completeness', category: 'results' },
  { key: 'results.lock', category: 'results' },
  { key: 'results.generate_reports', category: 'results' },
  { key: 'promotion.view', category: 'promotion' },
  { key: 'promotion.confirm', category: 'promotion' },
  { key: 'promotion.configure_rules', category: 'promotion' },
  { key: 'attendance.view', category: 'attendance' },
  { key: 'attendance.mark', category: 'attendance' },
  { key: 'students.view', category: 'students' },
  { key: 'students.manage', category: 'students' },
  { key: 'students.admit', category: 'students' },
  { key: 'staff.view', category: 'staff' },
  { key: 'staff.manage', category: 'staff' },
  { key: 'staff.manage_roles', category: 'staff' },
  { key: 'parents.view', category: 'parents' },
  { key: 'parents.manage_access', category: 'parents' },
  { key: 'announcements.view', category: 'announcements' },
  { key: 'announcements.post', category: 'announcements' },
]

const CATEGORIES = [...new Set(PERMISSION_CATALOG.map((p) => p.category))]

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

export default function RolesManager() {
  const t = useTranslations('roles')
  const [roles, setRoles] = useState<Role[]>([])
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null)
  const [showNewRoleForm, setShowNewRoleForm] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleDesc, setNewRoleDesc] = useState('')
  const [seeding, setSeeding] = useState(false)

  // Suggested (system) roles are translated when a translation exists; custom roles show as typed.
  function roleName(r: Role) {
    const k = `roleNames.${slug(r.name)}`
    return r.is_system_default && t.has(k) ? t(k) : r.name
  }
  function roleDesc(r: Role) {
    const k = `roleDescs.${slug(r.name)}`
    if (r.is_system_default && t.has(k)) return t(k)
    return r.description ?? t('noDesc')
  }
  const permLabel = (key: string) => t(`perm.${key.replace(/\./g, '_')}`)

  async function loadAll() {
    setLoading(true)
    const [rolesRes, staffRes] = await Promise.all([
      fetch('/api/admin/roles').then((r) => r.json()),
      fetch('/api/admin/staff').then((r) => r.json()),
    ])
    if (rolesRes.error) { console.error(rolesRes.error); setError(t('errLoad')) }
    else setRoles(rolesRes.roles ?? [])
    if (!staffRes.error) setStaff(staffRes.staff ?? [])
    setLoading(false)
  }

  useEffect(() => { loadAll() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function seedDefaults() {
    setSeeding(true)
    const res = await fetch('/api/admin/roles/seed-defaults', { method: 'POST' })
    const data = await res.json()
    if (data.success) await loadAll()
    else { if (data.error) console.error(data.error); setError(t('errSeed')) }
    setSeeding(false)
  }

  async function createRole() {
    if (!newRoleName) return
    const res = await fetch('/api/admin/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newRoleName, description: newRoleDesc || null }),
    })
    const data = await res.json()
    if (data.success) {
      setNewRoleName(''); setNewRoleDesc(''); setShowNewRoleForm(false)
      await loadAll()
    } else {
      if (data.error) console.error(data.error)
      setError(t('errCreate'))
    }
  }

  async function togglePermission(roleId: string, permissionKey: string, currentlyEnabled: boolean) {
    setRoles((prev) => prev.map((r) => r.id === roleId
      ? { ...r, permissions: currentlyEnabled ? r.permissions.filter((p) => p !== permissionKey) : [...r.permissions, permissionKey] }
      : r
    ))
    const res = await fetch(`/api/admin/roles/${roleId}/permissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ permissionKey, enabled: !currentlyEnabled }),
    })
    const data = await res.json()
    if (data.error) {
      console.error(data.error)
      setError(t('errPerm'))
      loadAll() // revert on failure
    }
  }

  async function assignRole(userId: string, roleId: string) {
    if (!roleId) return
    const res = await fetch('/api/admin/staff/assign-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, roleId }),
    })
    const data = await res.json()
    if (data.success) await loadAll()
    else { if (data.error) console.error(data.error); setError(t('errAssign')) }
  }

  async function unassignRole(assignmentId: string) {
    const res = await fetch(`/api/admin/staff/assign-role?assignmentId=${assignmentId}`, { method: 'DELETE' })
    const data = await res.json()
    if (data.success) await loadAll()
    else { if (data.error) console.error(data.error); setError(t('errRemove')) }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> {t('loading')}</div>
  }

  return (
    <div className="flex flex-col gap-6">
      {error && <div className="card p-4 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>}

      <div className="flex gap-2">
        <button onClick={() => setShowNewRoleForm(!showNewRoleForm)} className="btn-primary btn-sm btn flex items-center gap-1.5">
          <Plus size={14} /> {t('newRole')}
        </button>
        {roles.length === 0 && (
          <button onClick={seedDefaults} disabled={seeding} className="btn-secondary btn-sm btn flex items-center gap-1.5">
            <Sparkles size={14} /> {seeding ? t('settingUp') : t('useSuggested')}
          </button>
        )}
      </div>

      {showNewRoleForm && (
        <div className="card p-5 flex flex-col gap-3 max-w-md">
          <input type="text" placeholder={t('rolePh')} value={newRoleName}
            onChange={(e) => setNewRoleName(e.target.value)} className="border border-surface-200 rounded px-3 py-2 text-sm" />
          <input type="text" placeholder={t('descPh')} value={newRoleDesc}
            onChange={(e) => setNewRoleDesc(e.target.value)} className="border border-surface-200 rounded px-3 py-2 text-sm" />
          <button onClick={createRole} className="btn-primary btn-sm btn w-fit">{t('create')}</button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {roles.length === 0 ? (
          <div className="card p-8 text-center text-sm text-ink-muted">{t('none')}</div>
        ) : roles.map((role) => (
          <div key={role.id} className="card">
            <button onClick={() => setExpandedRoleId(expandedRoleId === role.id ? null : role.id)}
              className="w-full flex items-center justify-between px-5 py-3 text-left">
              <div>
                <p className="text-sm font-semibold text-ink flex items-center gap-2">
                  {roleName(role)}
                  {role.is_system_default && <span className="badge badge-gray text-[9px]">{t('suggested')}</span>}
                </p>
                <p className="text-xs text-ink-faint">
                  {t('meta', { desc: roleDesc(role), staff: role.staffCount, perms: role.permissions.length })}
                </p>
              </div>
              {expandedRoleId === role.id ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {expandedRoleId === role.id && (
              <div className="px-5 pb-5 border-t border-surface-100 pt-4 flex flex-col gap-4">
                <div>
                  <p className="text-xs font-semibold text-ink-muted mb-2">{t('permissions')}</p>
                  <div className="grid md:grid-cols-2 gap-3">
                    {CATEGORIES.map((cat) => (
                      <div key={cat} className="border border-surface-200 rounded p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-ink-faint mb-2">{t(`cat.${cat}`)}</p>
                        {PERMISSION_CATALOG.filter((p) => p.category === cat).map((p) => {
                          const enabled = role.permissions.includes(p.key)
                          return (
                            <label key={p.key} className="flex items-center gap-2 py-1 cursor-pointer">
                              <input type="checkbox" checked={enabled} onChange={() => togglePermission(role.id, p.key, enabled)} className="w-3.5 h-3.5" />
                              <span className="text-xs text-ink">{permLabel(p.key)}</span>
                            </label>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-ink-muted mb-2">{t('assignStaff')}</p>
                  <div className="flex flex-col gap-1.5">
                    {staff.map((s) => {
                      const assignment = s.assignedRoles.find((ar) => ar.roleId === role.id)
                      return (
                        <div key={s.id} className="flex items-center justify-between text-sm">
                          <span className="text-ink">{s.name} <span className="text-xs text-ink-faint">({s.email})</span></span>
                          {assignment ? (
                            <button onClick={() => unassignRole(assignment.assignmentId)} className="text-xs text-red-600 hover:underline flex items-center gap-1">
                              <X size={12} /> {t('remove')}
                            </button>
                          ) : (
                            <button onClick={() => assignRole(s.id, role.id)} className="text-xs text-brand-500 hover:underline flex items-center gap-1">
                              <UserPlus size={12} /> {t('assign')}
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}