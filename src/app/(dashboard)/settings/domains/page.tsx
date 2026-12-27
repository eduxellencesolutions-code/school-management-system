// FILE: src/app/(dashboard)/settings/domains/page.tsx
'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { addDomain, activateDomain, deactivateDomain, setPrimaryDomain, deleteDomain } from './actions'

interface DomainRow {
  id: string
  hostname: string
  domain_type: 'eduxellence_subdomain' | 'custom_domain'
  is_primary: boolean
  verification_status: 'pending' | 'verified' | 'failed' | 'suspended'
  ssl_status: string
  activated_at: string | null
  deactivated_at: string | null
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  verified: 'bg-blue-50 text-blue-700 border-blue-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  suspended: 'bg-surface-100 text-ink-faint border-surface-200',
}

export default function DomainsSettingsPage() {
  const t = useTranslations('dom')
  const _locale = useLocale()
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const success = searchParams.get('success')

  const show = (m: string) => (t.has(`msg.${m}`) ? t(`msg.${m}`) : decodeURIComponent(m))

  const [isAdmin, setIsAdmin] = useState(false)
  const [isSchool, setIsSchool] = useState(false)
  const [addons, setAddons] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [domains, setDomains] = useState<DomainRow[]>([])
  const [verifying, setVerifying] = useState<string | null>(null)
  const [dnsInstructions, setDnsInstructions] = useState<Record<string, any>>({})
  const [verifyMessage, setVerifyMessage] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: profile } = await supabase
      .from('users')
      .select('organization_id, role')
      .eq('id', user.id)
      .single()

    if (!profile?.organization_id) {
      router.replace('/dashboard')
      return
    }

    const { data: canManage } = await (supabase as any).rpc('can_manage_domains')
    const admin = !!canManage
    setIsAdmin(admin)
    if (!admin) {
      router.replace('/dashboard')
      return
    }

    const { data: orgRow } = await supabase.from('organizations').select('type').eq('id', profile.organization_id).single()
    const school = orgRow?.type === 'school' || orgRow?.type === 'university'
    setIsSchool(school)
    if (school) {
      const { data: addonRows } = await (supabase as any).rpc('get_my_addons')
      setAddons(addonRows ?? [])
    }

    // RLS already scopes this to the caller's own organization —
    // no .eq('organization_id', ...) needed or wanted here.
    const { data } = await supabase
      .from('organization_domains')
      .select('*')
      .order('created_at', { ascending: false })

    setDomains(data ?? [])
    setLoading(false)
  }, [supabase, router])

  useEffect(() => {
    load()
  }, [load])

  async function handleAdd(formData: FormData) {
    await addDomain(formData)
  }

  async function showDnsInstructions(domainId: string) {
    const { data } = await supabase.rpc('get_domain_verification_target', {
      p_domain_id: domainId,
    })
    setDnsInstructions(prev => ({ ...prev, [domainId]: data }))
  }

  async function handleVerify(domainId: string) {
    setVerifying(domainId)
    setVerifyMessage(prev => ({ ...prev, [domainId]: '' }))
    try {
      const res = await fetch(`/api/domains/${domainId}/verify`, { method: 'POST' })
      const data = await res.json()
      if (data.status === 'verified') {
        setVerifyMessage(prev => ({ ...prev, [domainId]: t('verifiedOk') }))
        await load()
      } else {
        setVerifyMessage(prev => ({ ...prev, [domainId]: data.error ?? t('notYet') }))
      }
    } catch {
      setVerifyMessage(prev => ({ ...prev, [domainId]: t('verifyFail') }))
    } finally {
      setVerifying(null)
    }
  }

  if (loading) {
    return <p className="text-sm text-ink-faint">Loading…</p>
  }

  if (!isAdmin) {
    return null // already redirected in load()
  }

  const cd = addons.find((a) => a.addon === 'custom_domain')
  const wl = addons.find((a) => a.addon === 'white_label')
  const live = (x: any) => !!x && (x.status === 'active' || x.status === 'grace')
  const customOk = !isSchool || live(cd) || live(wl)
  const graceEnds = cd?.status === 'grace' && !live(wl) ? cd.grace_ends_at : wl?.status === 'grace' ? wl.grace_ends_at : null

  return (
    <div className="max-w-2xl">
      <h1 className="page-title mb-1">Custom Domains</h1>
      <p className="page-subtitle mb-6">
        Give your institution its own professional portal address.
      </p>

      {isSchool && !customOk && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-blue-800">
            Your free Eduxellence address is included. To use your own domain, add the Custom Domain ($25 a year) or White-Label add-on.{' '}
            <a href="/settings/billing/addons" className="underline font-medium">See add-ons</a>
          </p>
        </div>
      )}
      {graceEnds && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-yellow-800">
            Your add-on has expired. Your custom domain stays active until {new Date(graceEnds).toLocaleDateString('en-GB')}.{' '}
            <a href="/settings/billing/addons" className="underline font-medium">Renew now</a>
          </p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-red-700">{show(error)}</p>
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-green-700">{show(success)}</p>
        </div>
      )}

      <form action={handleAdd} className="card p-6 flex flex-col gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('type')}</label>
          <select name="domain_type" className="input" defaultValue="eduxellence_subdomain">
            <option value="eduxellence_subdomain">{t('typeSub')}</option>
            <option value="custom_domain" disabled={!customOk}>{t('typeOwn')}</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('hostname')}</label>
          <input
            type="text"
            name="hostname"
            placeholder={t('hostPh')}
            className="input"
          />
          <p className="text-xs text-ink-faint mt-1">
            {t('hostHelp')}
          </p>
        </div>
        <button type="submit" className="btn-primary btn w-fit">{t('add')}</button>
      </form>

      <div className="flex flex-col gap-4">
        {domains.length === 0 && (
          <p className="text-sm text-ink-faint">{t('none')}</p>
        )}

        {domains.map(d => (
          <div key={d.id} className="card p-5">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-ink">{d.hostname}</p>
                {d.is_primary && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                    {t('primary')}
                  </span>
                )}
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[d.verification_status]}`}
              >
                {t(`status.${d.verification_status}`)}
              </span>
            </div>

            <p className="text-xs text-ink-faint mb-3">
              {d.domain_type === 'eduxellence_subdomain' ? t('subLabel') : t('customLabel')}
              {d.activated_at && !d.deactivated_at ? ` \u00b7 ${t('active')}` : ` \u00b7 ${t('notActive')}`}
            </p>

            {d.verification_status !== 'verified' && (
              <div className="flex flex-col gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => showDnsInstructions(d.id)}
                  className="btn-secondary btn-sm btn w-fit"
                >
                  {t('showDns')}
                </button>

                {dnsInstructions[d.id] && (
                  <div className="bg-surface-50 border border-surface-200 rounded-lg p-3 text-xs font-mono">
                    <p>{t('txt')}: {dnsInstructions[d.id].record_name}</p>
                    <p>{t('value')}: {dnsInstructions[d.id].record_value}</p>
                    <p className="mt-2">{t('cname')}: {dnsInstructions[d.id].cname_name} \u2192 {dnsInstructions[d.id].cname_value}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleVerify(d.id)}
                  disabled={verifying === d.id}
                  className="btn-primary btn-sm btn w-fit"
                >
                  {verifying === d.id ? t('checking') : t('check')}
                </button>

                {verifyMessage[d.id] && (
                  <p className="text-xs text-ink-muted">{verifyMessage[d.id]}</p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {d.verification_status === 'verified' && !d.activated_at && (
                <form action={activateDomain}>
                  <input type="hidden" name="domain_id" value={d.id} />
                  <button type="submit" className="btn-primary btn-sm btn">{t('activate')}</button>
                </form>
              )}

              {d.activated_at && !d.deactivated_at && !d.is_primary && (
                <form action={setPrimaryDomain}>
                  <input type="hidden" name="domain_id" value={d.id} />
                  <button type="submit" className="btn-secondary btn-sm btn">{t('makePrimary')}</button>
                </form>
              )}

              {d.activated_at && !d.deactivated_at && (
                <form action={deactivateDomain}>
                  <input type="hidden" name="domain_id" value={d.id} />
                  <button type="submit" className="btn-secondary btn-sm btn text-red-600">{t('deactivate')}</button>
                </form>
              )}

              <form
                action={deleteDomain}
                onSubmit={(e) => {
                  if (!confirm(t('confirmDelete', { host: d.hostname }))) {
                    e.preventDefault()
                  }
                }}
              >
                <input type="hidden" name="domain_id" value={d.id} />
                <button type="submit" className="btn-secondary btn-sm btn text-red-600">{t('delete')}</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
