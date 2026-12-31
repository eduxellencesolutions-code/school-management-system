// src/app/pricing/higher-institutions/page.tsx
export const runtime = 'nodejs'
import { getTranslations as getSeoTx } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import HigherInstitutionsPricingClient from './PricingClient'

export async function generateMetadata() {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('pricingHigherInstitutionsTitle'), description: tx('pricingHigherInstitutionsDesc') }
}

export default async function HigherInstitutionsPricingPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_public_tertiary_pricing')

  return <HigherInstitutionsPricingClient data={error ? null : data} />
}