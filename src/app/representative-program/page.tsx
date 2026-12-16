import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { Handshake, TrendingUp, Users, Wallet } from 'lucide-react'

export default async function RepresentativeProgramPage() {
  const t = await getTranslations('repProgram')

  return (
    <div className="max-w-2xl mx-auto py-12 px-6 flex flex-col gap-6">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-50 text-brand-600 mb-4">
          <Handshake size={22} />
        </div>
        <h1 className="text-xl font-semibold text-ink mb-2">{t('title')}</h1>
        <p className="text-sm text-ink-muted">{t('sub')}</p>
      </div>

      <div className="grid gap-4">
        <div className="card p-4 flex gap-3">
          <Users size={18} className="text-brand-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-sm text-ink">{t('shareTitle')}</p>
            <p className="text-xs text-ink-muted mt-0.5">{t('shareDesc')}</p>
          </div>
        </div>
        <div className="card p-4 flex gap-3">
          <Wallet size={18} className="text-brand-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-sm text-ink">{t('earnTitle')}</p>
            <p className="text-xs text-ink-muted mt-0.5">{t('earnDesc')}</p>
          </div>
        </div>
        <div className="card p-4 flex gap-3">
          <TrendingUp size={18} className="text-brand-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-sm text-ink">{t('growTitle')}</p>
            <p className="text-xs text-ink-muted mt-0.5">{t('growDesc')}</p>
          </div>
        </div>
      </div>

      <div className="bg-surface-50 border border-surface-200 rounded p-3 text-xs text-ink-muted">
        {t('keepLogin')}
      </div>

      <Link href="/apply-representative" className="btn-primary btn text-center mt-2">
        {t('apply')}
      </Link>
    </div>
  )
}