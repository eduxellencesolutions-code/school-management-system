'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2, Lock } from 'lucide-react'
import {
  generateGovernedReport, submitGovernedReport, approveGovernedReport, returnGovernedReport, publishGovernedReport,
  requestCorrection, decideCorrection, reopenForCorrection,
  estimateParentNotifications, sendParentNotifications, retryParentNotifications,
} from '@/app/(dashboard)/reports/[id]/workflow-actions'

export interface GovernedPanelProps {
  reportId: string
  groupId: string
  caps: string[]
  run: { id: string; state: string; versionNo: number }
  returnReason: string | null
  correction: { id: string; status: string; reason: string; decisionNote: string | null } | null
  publication: { id: string; versionNo: number; publishedAt: string | null; studentCount: number | null } | null
  batch: { id: string; kind: string; status: string; recipientCount: number; skippedCount: number; estimatedCostNgn: number | null; gaps: any } | null
  events: { id: string; type: string; from: string | null; to: string | null; actor: string; at: string }[]
}

const TOP_UP_HREF = '/messaging/wallet'
const money = (n: unknown) => Number(n ?? 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })
const itemText = (b: any) => (typeof b === 'string' ? b : b?.message ?? b?.detail ?? b?.code ?? JSON.stringify(b))

export default function GovernedReportPanel(p: GovernedPanelProps) {
  const t = useTranslations('resultsWorkflow')
  const locale = useLocale()
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [blocking, setBlocking] = useState<any[]>([])
  const [form, setForm] = useState<null | 'return' | 'correction' | 'decide'>(null)
  const [text, setText] = useState('')
  const [est, setEst] = useState<any>(null)
  const [estError, setEstError] = useState<string | null>(null)

  const has = (c: string) => p.caps.includes(c)
  const isTeacher = has('class_teacher')
  const isApprover = has('approver')
  const isPublisher = has('publisher')
  const state = p.run.state
  const stateLabel = t.has(`state.${state}`) ? t(`state.${state}`) : state

  const needsNotify = isPublisher && !!p.publication && state === 'published' && (!p.batch || ['pending', 'pending_funds'].includes(p.batch.status))
  const publicationId = p.publication?.id ?? null

  useEffect(() => {
    if (!needsNotify || !publicationId) return
    let live = true
    setEst(null)
    setEstError(null)
    estimateParentNotifications(publicationId).then((r: any) => {
      if (!live) return
      if (r?.success) setEst(r)
      else setEstError(r?.message || t('failed'))
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsNotify, publicationId])

  async function run(key: string, fn: () => Promise<any>) {
    setBusy(key)
    setBlocking([])
    try {
      const r = await fn()
      if (!r?.success) {
        if (r?.blocking?.length) setBlocking(r.blocking)
        toast.error(r?.blocking?.length ? t('blocking') : r?.message === 'insufficient_balance' ? t('notify.insufficient') : r?.message || t('failed'))
        return r
      }
      toast.success(r?.selfApproval ? t('selfApproval') : t('done'))
      setForm(null)
      setText('')
      router.refresh()
      return r
    } finally {
      setBusy(null)
    }
  }

  const disabled = busy !== null
  const spin = (k: string) => (busy === k ? <Loader2 size={13} className="animate-spin" /> : null)
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale) : '')
  const e = est?.estimate

  return (
    <section className="card p-4 flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="text-sm font-semibold text-ink">{t('title')}</h2>
        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-surface-100 text-ink">{stateLabel}</span>
        <span className="text-xs text-ink-muted">{t('version', { n: p.run.versionNo })}</span>
        {state === 'published' && <Lock size={13} className="text-green-700" />}
      </div>

      {p.returnReason && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">{t('returnedBanner', { reason: p.returnReason })}</div>
      )}
      {state === 'published' && p.publication && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
          {t('publishedNote', { count: p.publication.studentCount ?? 0 })} {when(p.publication.publishedAt)}
        </div>
      )}
      {p.correction && ['requested', 'authorised'].includes(p.correction.status) && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">{t('correctionPending', { reason: p.correction.reason })}</div>
      )}
      {p.correction?.status === 'rejected' && state === 'published' && (
        <div className="p-3 bg-surface-50 border border-surface-200 rounded-lg text-sm text-ink-muted">
          {t('correctionRejected', { note: p.correction.decisionNote || '-' })}
        </div>
      )}
      {blocking.length > 0 && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          <p className="font-medium mb-1">{t('blocking')}</p>
          <ul className="list-disc pl-5">{blocking.map((b, i) => <li key={i}>{itemText(b)}</li>)}</ul>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {isTeacher && ['scores_open', 'returned', 'reopened', 'generated'].includes(state) && (
          <button className="btn-secondary btn-sm btn flex items-center gap-1.5" disabled={disabled}
            onClick={() => run('generate', () => generateGovernedReport(p.groupId))}>
            {spin('generate')} {state === 'scores_open' ? t('generate') : t('regenerate')}
          </button>
        )}
        {isTeacher && state === 'generated' && (
          <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled}
            onClick={() => run('submit', () => submitGovernedReport(p.reportId))}>
            {spin('submit')} {t('submit')}
          </button>
        )}

        {state === 'awaiting_approval' && isApprover && (
          <>
            <button className="btn-success btn-sm btn flex items-center gap-1.5" disabled={disabled}
              onClick={() => run('approve', () => approveGovernedReport(p.reportId))}>
              {spin('approve')} {t('approve')}
            </button>
            <button className="btn-secondary btn-sm btn" disabled={disabled} onClick={() => { setForm('return'); setText('') }}>{t('returnTo')}</button>
          </>
        )}
        {state === 'awaiting_approval' && !isApprover && <span className="text-xs text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">{t('waitingApproval')}</span>}

        {state === 'approved' && isPublisher && (
          <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled}
            onClick={() => { if (confirm(t('confirmPublish'))) run('publish', () => publishGovernedReport(p.reportId)) }}>
            {spin('publish')} {t('publish')}
          </button>
        )}
        {state === 'approved' && !isPublisher && <span className="text-xs text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">{t('waitingPublish')}</span>}

        {state === 'published' && isTeacher && (
          <button className="btn-secondary btn-sm btn" disabled={disabled} onClick={() => { setForm('correction'); setText('') }}>{t('requestCorrection')}</button>
        )}
        {state === 'correction_requested' && isApprover && p.correction?.status === 'requested' && (
          <button className="btn-secondary btn-sm btn" disabled={disabled} onClick={() => { setForm('decide'); setText('') }}>{t('decide')}</button>
        )}
        {state === 'correction_authorised' && (isPublisher || isApprover) && p.correction && (
          <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled}
            onClick={() => run('reopen', () => reopenForCorrection(p.correction!.id, p.reportId))}>
            {spin('reopen')} {t('reopen')}
          </button>
        )}
      </div>

      {form && (
        <div className="flex flex-col gap-2 border border-surface-200 rounded-lg p-3">
          <label className="text-xs font-medium text-ink-muted">
            {form === 'return' ? t('returnReason') : form === 'correction' ? t('correctionReason') : t('decisionNote')}
          </label>
          <textarea className="border border-surface-200 rounded px-3 py-2 text-sm" rows={3} value={text} onChange={(ev) => setText(ev.target.value)} />
          <div className="flex gap-2 flex-wrap">
            {form === 'return' && (
              <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled || !text.trim()}
                onClick={() => run('return', () => returnGovernedReport(p.reportId, text))}>{spin('return')} {t('returnSend')}</button>
            )}
            {form === 'correction' && (
              <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled || !text.trim()}
                onClick={() => run('correction', () => requestCorrection(p.reportId, text))}>{spin('correction')} {t('correctionSend')}</button>
            )}
            {form === 'decide' && p.correction && (
              <>
                <button className="btn-success btn-sm btn flex items-center gap-1.5" disabled={disabled}
                  onClick={() => run('authorise', () => decideCorrection(p.correction!.id, true, text, p.reportId))}>{spin('authorise')} {t('authorise')}</button>
                <button className="btn-secondary btn-sm btn flex items-center gap-1.5" disabled={disabled}
                  onClick={() => run('reject', () => decideCorrection(p.correction!.id, false, text, p.reportId))}>{spin('reject')} {t('reject')}</button>
              </>
            )}
            <button className="btn-sm btn text-ink-muted" disabled={disabled} onClick={() => setForm(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}

      {needsNotify && p.publication && (
        <div className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink">{t('notify.title')}</h3>
          {estError && <p className="text-xs text-red-600">{estError}</p>}
          {!est && !estError && <p className="text-xs text-ink-muted">{t('notify.loading')}</p>}
          {est?.skipped === 'no_material_change' && <p className="text-sm text-ink-muted">{t('notify.noChange')}</p>}
          {e && (
            <>
              <ul className="text-sm text-ink flex flex-col gap-0.5">
                <li>{t('notify.recipients', { count: e.recipients })}</li>
                {Number(e.skipped) > 0 && <li>{t('notify.skipped', { count: e.skipped })}</li>}
                {Number(e.gaps?.students_without_linked_parent) > 0 && <li className="text-amber-700">{t('notify.gaps', { count: e.gaps.students_without_linked_parent })}</li>}
                <li>{t('notify.cost', { amount: money(e.estimated_cost_ngn) })}</li>
                <li>{t('notify.balance', { amount: money(e.balance_ngn) })}</li>
              </ul>
              {!e.sufficient && (
                <p className="text-sm text-amber-700">
                  {t('notify.insufficient')} <Link href={TOP_UP_HREF} className="underline">{t('notify.topUp')}</Link>
                </p>
              )}
              <div>
                <button className="btn-primary btn-sm btn flex items-center gap-1.5" disabled={disabled || !e.sufficient || Number(e.recipients) === 0}
                  onClick={() => run('send', () => sendParentNotifications(p.publication!.id))}>
                  {spin('send')} {busy === 'send' ? t('notify.sending') : t('notify.send')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {p.batch && !needsNotify && (
        <div className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink">{t('notify.title')}</h3>
          <p className="text-sm text-ink">{t('notify.status', { status: t.has(`notify.batch.${p.batch.status}`) ? t(`notify.batch.${p.batch.status}`) : p.batch.status })}</p>
          <p className="text-xs text-ink-muted">{t('notify.recipients', { count: p.batch.recipientCount })}{p.batch.skippedCount > 0 ? ' · ' + t('notify.skipped', { count: p.batch.skippedCount }) : ''}</p>
          {isPublisher && ['partial', 'failed'].includes(p.batch.status) && (
            <div>
              <button className="btn-secondary btn-sm btn flex items-center gap-1.5" disabled={disabled}
                onClick={() => run('retry', () => retryParentNotifications(p.batch!.id))}>{spin('retry')} {t('notify.retry')}</button>
            </div>
          )}
        </div>
      )}

      {p.events.length > 0 && (
        <details className="text-xs text-ink-muted">
          <summary className="cursor-pointer">{t('history')}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {p.events.map((ev) => (
              <li key={ev.id}>
                {when(ev.at)} · {ev.actor || '-'} · {ev.type.replace(/_/g, ' ')}{ev.from || ev.to ? ` (${ev.from ?? ''} → ${ev.to ?? ''})` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
