'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslations as useTx } from 'next-intl'

interface Candidate {
  learnerId: string
  studentName: string
  admissionNumber: string | null
  className: string | null
  guardianName: string
  guardianPhone: string
}

export default function GuardianSync({ onDone }: { onDone: () => void }) {
  const tx = useTx('auto.componentsParentsGuardianSync')
  const [rows, setRows] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/parents/guardians')
      const data = await res.json()
      if (!res.ok) setLoadError(data.error ?? 'Could not load guardians')
      setRows(data.candidates ?? [])
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function create(ids: string[] | null, key: string) {
    setBusy(key)
    setMessage(null)
    try {
      const res = await fetch('/api/admin/parents/guardians', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids ? { learnerIds: ids } : {}),
      })
      const data = await res.json()
      if (!res.ok) { setMessage(data.error ?? tx('couldNotCreateParentAccess')); return }
      const parts = [`${data.created} created`]
      if (data.skipped) parts.push(`${data.skipped} skipped`)
      if (data.failed) parts.push(`${data.failed} failed: ${(data.problems ?? []).join('; ')}`)
      setMessage(parts.join(', '))
      await load()
      onDone()
    } finally {
      setBusy(null)
    }
  }

  if (loading) return null
  if (loadError) return <div className="card p-4 text-sm text-red-600">{loadError}</div>
  if (rows.length === 0) return null

  return (
    <div className="card p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{tx('guardiansWithoutPortalAccess')}{rows.length})</h2>
          <p className="text-xs text-ink-muted">{tx('theseStudentsHaveAGuardian')}</p>
        </div>
        <button className="btn-primary btn btn-sm" disabled={busy !== null} onClick={() => create(null, 'all')}>
          {busy === 'all' ? <Loader2 size={13} className="animate-spin" /> : `Create all (${rows.length})`}
        </button>
      </div>
      {message && <p className="text-sm text-ink">{message}</p>}
      <ul className="divide-y divide-surface-100">
        {rows.map((r) => (
          <li key={r.learnerId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div>
              <span className="font-medium text-ink">{r.guardianName}</span>
              <span className="text-xs text-ink-faint"> {r.guardianPhone}</span>
              <p className="text-xs text-ink-muted">{r.studentName}{r.className ? ` (${r.className})` : ''}{r.admissionNumber ? ` ${r.admissionNumber}` : ''}</p>
            </div>
            <button className="btn-secondary btn btn-sm" disabled={busy !== null} onClick={() => create([r.learnerId], r.learnerId)}>
              {busy === r.learnerId ? <Loader2 size={13} className="animate-spin" /> : tx('createParentAccess')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}