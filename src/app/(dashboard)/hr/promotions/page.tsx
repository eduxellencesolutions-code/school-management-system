import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'
import { recommendAction, decideAction, withdrawAction } from '../actions'

export const dynamic = 'force-dynamic'

const FILTERS = ['', 'eligible', 'recommended', 'in_review', 'approved', 'deferred', 'rejected', 'withdrawn'] as const

const FILTER_KEYS: Record<string, string> = {
  '': 'all',
  eligible: 'eligible',
  recommended: 'recommended',
  in_review: 'inReview',
  approved: 'approved',
  deferred: 'deferred',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
}

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const t = await getTranslations('hr')
  const status = pick(sp, 'status')
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'staff_promotion_cases', { p_status: status || null, p_user_id: null })
  const cases: any[] = data ?? []
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div>
        <h1 className="page-title">{t('promotions.title')}</h1>
        <p className="page-subtitle">{t('promotions.subtitle')}</p>
      </div>
      <HrNav current="promotions" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />
      <div className="flex flex-wrap gap-2 text-xs">
        {FILTERS.map(f => (
          <Link
            key={f || 'all'}
            href={f ? `/hr/promotions?status=${f}` : '/hr/promotions'}
            className={`px-2 py-1 rounded ${status === f ? 'bg-brand-50 text-brand-700' : 'text-ink-muted hover:bg-surface-50'}`}
          >
            {t(`promotions.${FILTER_KEYS[f]}`)}
          </Link>
        ))}
      </div>
      {isDenied(error) ? <NoAccess /> : (
        <div className="flex flex-col gap-3">
          {cases.map((k: any) => (
            <div key={k.id} className="card p-4 flex flex-col gap-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  <Link href={`/hr/staff/${k.user_id}`} className="font-medium hover:underline">{k.staff}</Link>: {k.from_grade} → {k.to_grade}
                </p>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-ink-faint">{t('promotions.effective', { date: fmt(k.effective_date) })}</span>
                  <Pill tone={statusTone(k.status)}>{label(k.status)}</Pill>
                </span>
              </div>
              {k.current_step && ['recommended', 'in_review'].includes(k.status) && (
                <p className="text-xs text-ink-muted">{t('promotions.waitingAt', { step: k.current_step })}</p>
              )}
              {k.eligibility?.years_in_grade != null && (
                <p className="text-xs text-ink-faint">
                  {t('promotions.yearsInGrade', { years: k.eligibility.years_in_grade })}
                  {k.eligibility.rule_configured ? t('promotions.yearsInGradeRule', { min: k.eligibility.min_years }) : ''}
                </p>
              )}
              {(k.approvals ?? []).length > 0 && (
                <ul className="text-xs text-ink-muted">
                  {(k.approvals ?? []).map((a: any, i: number) => (
                    <li key={i}>
                      {a.step}: {label(a.decision)} — {a.by ?? '-'} — {fmt(a.at)}
                      {a.notes ? ` (${a.notes})` : ''}
                    </li>
                  ))}
                </ul>
              )}
              {['eligible', 'deferred'].includes(k.status) && (
                <form action={recommendAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="back" value="/hr/promotions" />
                  <input type="hidden" name="case_id" value={k.id} />
                  <input name="notes" placeholder={t('promotions.recommendNotes')} className="input input-sm" />
                  <button type="submit" className="btn-primary btn-sm btn">{t('promotions.recommend')}</button>
                </form>
              )}
              {['recommended', 'in_review'].includes(k.status) && (
                <form action={decideAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="back" value="/hr/promotions" />
                  <input type="hidden" name="case_id" value={k.id} />
                  <input name="notes" placeholder={t('promotions.decideNotes')} className="input input-sm" />
                  <button type="submit" name="decision" value="approve" className="btn-primary btn-sm btn">{t('promotions.approve')}</button>
                  <button type="submit" name="decision" value="defer" className="btn-secondary btn-sm btn">{t('promotions.defer')}</button>
                  <button type="submit" name="decision" value="reject" className="btn-secondary btn-sm btn">{t('promotions.reject')}</button>
                </form>
              )}
              {['eligible', 'recommended', 'in_review', 'deferred'].includes(k.status) && (
                <form action={withdrawAction} className="flex gap-2">
                  <input type="hidden" name="back" value="/hr/promotions" />
                  <input type="hidden" name="case_id" value={k.id} />
                  <input name="notes" placeholder={t('promotions.withdrawNotes')} className="input input-sm" />
                  <button type="submit" className="text-xs text-red-600 hover:underline">{t('promotions.withdraw')}</button>
                </form>
              )}
            </div>
          ))}
          {cases.length === 0 && <p className="text-sm text-ink-faint">{t('promotions.noCases')}</p>}
        </div>
      )}
    </div>
  )
}