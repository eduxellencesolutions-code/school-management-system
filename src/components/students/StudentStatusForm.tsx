'use client'
import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { updateStudentStatus } from '@/app/(dashboard)/students/actions'

const STATUSES = ['active', 'withdrawn', 'transferred', 'graduated', 'suspended']

export default function StudentStatusForm({
  studentId, currentStatus, statusReason, statusEffectiveDate, destinationSchool,
}: {
  studentId: string
  currentStatus: string
  statusReason: string | null
  statusEffectiveDate: string | null
  destinationSchool: string | null
}) {
  const t = useTranslations('stuStatus')
  const locale = useLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState(currentStatus === 'active' ? 'withdrawn' : currentStatus)
  const label = (s: string) => (t.has(`status.${s}`) ? t(`status.${s}`) : s)

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-semibold text-sm text-ink">{t('title')}</h2>
        <span className={`badge ${currentStatus === 'active' ? 'badge-green' : 'badge-gray'}`}>{label(currentStatus)}</span>
      </div>

      {currentStatus !== 'active' && (statusReason || statusEffectiveDate) && (
        <p className="text-xs text-ink-muted mb-3">
          {statusEffectiveDate && t('effective', { date: new Date(statusEffectiveDate).toLocaleDateString(dateLocale) })}
          {statusReason && ` \u2014 ${statusReason}`}
          {destinationSchool && ` \u2014 ${t('movedTo', { school: destinationSchool })}`}
        </p>
      )}

      {!open ? (
        <button onClick={() => setOpen(true)} className="btn-secondary btn-sm btn">{t('manage')}</button>
      ) : (
        <form action={updateStudentStatus} className="flex flex-col gap-3 mt-2">
          <input type="hidden" name="id" value={studentId} />

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">{t('newStatus')}</label>
            <select name="status" value={status} onChange={e => setStatus(e.target.value)} className="input max-w-xs">
              {STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">{t('effDate')}</label>
            <input type="date" name="effective_date" defaultValue={new Date().toISOString().split('T')[0]} className="input max-w-xs" />
          </div>

          {status === 'transferred' && (
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">{t('dest')}</label>
              <input type="text" name="destination_school" placeholder={t('destPh')} className="input max-w-xs" />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">{t('reason')}</label>
            <textarea name="reason" rows={2} className="input max-w-md" placeholder={t('optional')} />
          </div>

          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm btn">{t('save')}</button>
            <button type="button" onClick={() => setOpen(false)} className="btn-sm btn">{t('cancel')}</button>
          </div>
        </form>
      )}
    </div>
  )
}