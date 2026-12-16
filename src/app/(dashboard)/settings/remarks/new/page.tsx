import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowLeft } from 'lucide-react'
import { createRemarkTemplate } from '../actions'

export default async function NewRemarkTemplatePage() {
  const t = await getTranslations('remarkNew')

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings/remarks" className="text-ink-muted hover:text-ink flex items-center gap-1">
          <ArrowLeft size={13} /> {t('breadcrumb')}
        </Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{t('new')}</span>
      </div>

      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('sub')}</p>
      </div>

      <form action={createRemarkTemplate} className="flex flex-col gap-4">
        <div>
          <label className="block text-xs font-medium text-ink mb-1">
            {t('remarkType')} <span className="text-red-500">*</span>
          </label>
          <select name="remark_type" required className="input">
            <option value="teacher">{t('teacherRemark')}</option>
            <option value="principal">{t('principalRemark')}</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">
              {t('minScore')} <span className="text-red-500">*</span>
            </label>
            <input name="min_score" type="number" min={0} max={100} step="0.1" required className="input" placeholder={t('minScorePh')} />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">
              {t('maxScore')} <span className="text-red-500">*</span>
            </label>
            <input name="max_score" type="number" min={0} max={100} step="0.1" required className="input" placeholder={t('maxScorePh')} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink mb-1">
            {t('remarkText')} <span className="text-red-500">*</span>
          </label>
          <textarea name="remark_text" required rows={3} className="input" placeholder={t('remarkTextPh')} />
        </div>

        <div className="flex gap-2 pt-1">
          <button type="submit" className="btn-primary btn">{t('save')}</button>
        </div>
      </form>
    </div>
  )
}