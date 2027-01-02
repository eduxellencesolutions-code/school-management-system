import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import AddonCard, { AddonOption } from './AddonCard'
import ReturnNotice from './ReturnNotice'
import { getTranslations as getTx } from 'next-intl/server'

const date = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const buildPERIOD_LABEL = (tx: (key: any) => string): Record<string, string> => ({ annual: tx('perYear'), term: tx('perTerm') })

export default async function AddonsPage() {
  const tx = await getTx('auto.dashboardSettingsBillingAddonsPage')
  const PERIOD_LABEL = buildPERIOD_LABEL(tx)
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')

  const { data: allowed } = await supabase.rpc('is_billing_admin')
  if (!allowed) redirect('/dashboard')

  const { data: org } = await supabase.from('organizations').select('type').eq('id', profile.organization_id).single()
  if (org?.type !== 'school' && org?.type !== 'university') redirect('/dashboard')

  const [{ data: addonRows }, { data: catalog }] = await Promise.all([
    supabase.rpc('get_my_addons'),
    supabase.from('addon_catalog').select('addon_key, billing_period, price_usd, grace_days').eq('is_active', true),
  ])

  const rows: any[] = addonRows ?? []
  const prices: any[] = catalog ?? []

  const { data: myOrgId } = await (supabase as any).rpc('get_my_org_id')
  const { data: myOrg } = myOrgId ? await (supabase as any).from('organizations').select('type').eq('id', myOrgId).maybeSingle() : { data: null }
  const isUniversity = (myOrg as any)?.type === 'university'
  const optionsFor = (key: string): AddonOption[] =>
    prices
      .filter((p) => p.addon_key === key && (!isUniversity || p.billing_period === 'annual'))
      .sort((a, b) => (a.billing_period === 'annual' ? -1 : 1) - (b.billing_period === 'annual' ? -1 : 1))
      .map((p) => ({ period: p.billing_period, label: PERIOD_LABEL[p.billing_period] ?? p.billing_period, priceUsd: Number(p.price_usd) }))

  const view = (key: string) => {
    const r = rows.find((x) => x.addon === key)
    const status = (r?.status ?? 'none') as 'none' | 'active' | 'grace' | 'expired'
    let line = 'You have not purchased this add-on.'
    if (status === 'active') line = `Active until ${date(r.expires_at)}.`
    if (status === 'grace') line = `Expired on ${date(r.expires_at)}. It stays active until ${date(r.grace_ends_at)}, then switches off. Renew now to keep it.`
    if (status === 'expired') line = `Expired on ${date(r.expires_at)}. Your saved settings are kept and come back when you renew.`
    return { r, status, line }
  }

  const cd = view('custom_domain')
  const wl = view('white_label')
  const includedNote =
    wl.status === 'active' || wl.status === 'grace'
      ? 'Included with your White-Label add-on while it is active.'
      : null

  return (
    <div className="max-w-2xl">
      <h1 className="page-title mb-1">{tx('addOns')}</h1>
      <p className="page-subtitle mb-6">
        {tx('yourFreeEduxellenceAddressSchoolname')}
      </p>

      <ReturnNotice />

      <div className="flex flex-col gap-4">
        <AddonCard
          addonKey="custom_domain"
          title={tx('customDomain')}
          points={[
            'Use your own address, for example portal.yourschool.edu.ng',
            'You buy and own the domain at your registrar',
            'Covers connection, DNS set-up, SSL, routing and technical support',
          ]}
          status={cd.status}
          statusLine={includedNote ? 'Your custom domain works while White-Label is active.' : cd.line}
          includedNote={includedNote}
          options={optionsFor('custom_domain')}
        />
        <AddonCard
          addonKey="white_label"
          title={tx('whiteLabel')}
          points={[
            'Removes Eduxellence branding from supported school-facing screens',
            'Your logo, colours and login page, and branded report headers',
            'Includes a custom domain while active, with your Eduxellence address as a fallback',
          ]}
          status={wl.status}
          statusLine={wl.line}
          includedNote={null}
          options={optionsFor('white_label')}
        />
      </div>
    </div>
  )
}
