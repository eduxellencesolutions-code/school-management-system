import { createTranslator } from 'next-intl'

type Lang = 'en' | 'fr' | 'es'

export interface AddonReminderInput {
  stage: string
  addon: string
  orgName: string
  recipientName: string | null
  expiresAt: string
  graceEndsAt: string
  language?: string | null
}

const pickLang = (l?: string | null): Lang => (l === 'fr' || l === 'es' ? l : 'en')
const DATE_LOCALE: Record<Lang, string> = { en: 'en-GB', fr: 'fr-FR', es: 'es-ES' }

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

async function translator(lang: Lang) {
  const messages = (await import(`../../../messages/${lang}.json`)).default
  return createTranslator({ locale: lang, messages, namespace: 'auto.addonReminder' } as any) as unknown as (key: string, values?: Record<string, string>) => string
}

export async function addonReminderEmail(i: AddonReminderInput): Promise<{ subject: string; html: string }> {
  const lang = pickLang(i.language)
  const t = await translator(lang)
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(DATE_LOCALE[lang], { day: '2-digit', month: 'long', year: 'numeric' })

  const label = i.addon === 'custom_domain' ? t('labelCustomDomain') : i.addon === 'white_label' ? t('labelWhiteLabel') : i.addon
  const fallback = i.addon === 'custom_domain' ? t('fallbackCustomDomain') : i.addon === 'white_label' ? t('fallbackWhiteLabel') : ''
  const expires = fmt(i.expiresAt)
  const graceEnds = fmt(i.graceEndsAt)
  const link = `${process.env.NEXT_PUBLIC_APP_URL || 'https://results.eduxellence.org'}/settings/billing/addons`
  const strong = (s: string) => `<strong>${s}</strong>`
  const org = esc(i.orgName)

  let subject: string
  let lead: string
  if (i.stage === 'pre_30' || i.stage === 'pre_14' || i.stage === 'pre_7') {
    const days = i.stage === 'pre_30' ? '30' : i.stage === 'pre_14' ? '14' : '7'
    subject = t('subjectPre', { label, days })
    lead = t('leadPre', { label, org, expires: strong(expires) })
  } else if (i.stage === 'expired') {
    subject = t('subjectExpired', { label })
    lead = t('leadExpired', { label, org, expires: strong(expires), graceEnds: strong(graceEnds) })
  } else if (i.stage === 'grace_mid') {
    subject = t('subjectGraceMid', { label, graceEnds })
    lead = t('leadGraceMid', { label, org, graceEnds: strong(graceEnds) })
  } else {
    subject = t('subjectFinal', { label, graceEnds })
    lead = t('leadFinal', { label, org, graceEnds: strong(graceEnds) })
  }

  const hello = i.recipientName ? t('helloNamed', { name: esc(i.recipientName) }) : t('helloPlain')
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
      <p>${hello}</p>
      <p>${lead}</p>
      <p>${t('ifSwitchesOff', { fallback })}</p>
      <p><a href="${link}" style="display:inline-block;background:#1a56db;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(t('renewButton'))}</a></p>
      <p style="font-size:12px;color:#6b7280">${t('footerNote')}</p>
    </div>`
  return { subject, html }
}