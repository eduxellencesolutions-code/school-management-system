// src/lib/payments/pricing.ts
// ⚠️ DEPRECATED — this file's tiered pricing model has been replaced by the
// active-student formula in `src/lib/billing/engine.ts`.
//
// The PLANS/small/standard/premium tiers below are preserved ONLY for
// backwards compatibility with old subscriptions and the flyer page.
// Do not import this for NEW pricing logic.

export type BillingCycle = 'termly' | 'annual'
export type Currency = 'NGN' | 'USD'
export type PaidPlan = 'small_school' | 'standard_school' | 'premium_school' | 'solo_teacher_pro'

// Legacy tier prices — display-only. Not used for new checkout.
export const PRICING: Record<PaidPlan, Record<Currency, Record<BillingCycle, number>>> = {
  small_school: {
    NGN: { termly: 15000, annual: 42000 },
    USD: { termly: 15, annual: 42 },
  },
  standard_school: {
    NGN: { termly: 35000, annual: 99000 },
    USD: { termly: 35, annual: 99 },
  },
  premium_school: {
    NGN: { termly: 75000, annual: 210000 },
    USD: { termly: 75, annual: 210 },
  },
  solo_teacher_pro: {
    NGN: { termly: 3000, annual: 8000 },
    USD: { termly: 3, annual: 8 },
  },
}

export function getPrice(plan: PaidPlan, currency: Currency, cycle: BillingCycle): number {
  return PRICING[plan]?.[currency]?.[cycle] ?? 0
}

export function getCycleDurationDays(cycle: BillingCycle): number {
  return cycle === 'annual' ? 365 : 122
}

export function getAnnualSavingsPercent(plan: PaidPlan, currency: Currency): number {
  const termly = getPrice(plan, currency, 'termly')
  const annual = getPrice(plan, currency, 'annual')
  if (termly === 0 || annual === 0) return 0
  const fullYearIfTermly = termly * 3
  return Math.round(((fullYearIfTermly - annual) / fullYearIfTermly) * 100)
}
