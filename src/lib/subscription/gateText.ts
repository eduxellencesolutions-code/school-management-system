type T = (k: string, v?: Record<string, any>) => string

export function gateText(t: T, r: { code?: string; params?: any; message?: string }): string {
  if (r.code === 'subscription_expired') return t('expired')
  if (r.code === 'plan_limit' && r.params) {
    return t('limit', { plan: r.params.plan, limit: r.params.limit, what: t(`what.${r.params.what}`) })
  }
  if (r.code === 'payment_required' && r.params) return t('payRequired', { count: r.params.count, amount: r.params.amount })
  if (r.code === 'founding_offer' && r.params) return t('foundingOffer', { amount: r.params.amount })
  if (r.code === 'pricing_unavailable') return t('pricingUnavailable')
  return r.message ?? ''
}
