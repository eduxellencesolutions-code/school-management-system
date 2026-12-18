import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getSubscriptionState } from '@/lib/subscription/getSubscriptionState'
import { NextResponse } from 'next/server'

export async function GET() {
  const supabase = await createClient()
  const { user, transient } = await getAuthenticatedUser(supabase)

  if (!user) {
    // A transient refresh-token race just means "try again shortly" --
    // respond quietly instead of a hard 401 that gets logged as a real
    // auth failure. The ticker will just pick up announcements on its
    // next poll a few seconds later.
    if (transient) return NextResponse.json({ announcements: [] }, { status: 200 })
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }

  const audiences = new Set<string>(['all'])

  const { data: userRow } = await supabase
    .from('users')
    .select('organization_id')
    .eq('id', user.id)
    .maybeSingle()

  const orgId = userRow?.organization_id ?? null
  let isSubscriber = false

  if (orgId) {
    audiences.add('subscribers')
    audiences.add('staff')
    isSubscriber = true
  } else {
    const { data: ownedGroup } = await supabase
      .from('groups')
      .select('id')
      .eq('instructor_id', user.id)
      .limit(1)
      .maybeSingle()
    if (ownedGroup) {
      audiences.add('subscribers')
      isSubscriber = true
    }
  }

  const { data: staffRow } = await supabase
    .from('platform_staff')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()
  if (staffRow) audiences.add('platform_staff')

  const { data: repRow } = await supabase
    .from('representatives')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (repRow) audiences.add('representatives')

  const { data: rows, error } = await supabase
    .from('announcements')
    .select('id, title, body, audience, created_at, expires_at, organization_id, title_fr, body_fr, title_es, body_es')
    .or(orgId ? `organization_id.eq.${orgId},organization_id.is.null` : 'organization_id.is.null')
    .in('audience', [...audiences])
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const now = Date.now()
  const announcements = (rows ?? [])
    .filter(a => !a.expires_at || new Date(a.expires_at).getTime() > now)
    .slice(0, 10)

  type Entry = (typeof announcements)[number] & { sys?: { key: string; dateIso?: string } }
  const systemEntries: Entry[] = []
  let urgentShown = false

  const entry = (
    id: string, title: string, body: string, audience: string,
    expires_at: string | null, organization_id: string | null,
    sys: { key: string; dateIso?: string }
  ): Entry => ({
    id, title, body, audience, created_at: new Date().toISOString(),
    expires_at, organization_id, sys,
  } as Entry)

  const enDate = (iso: string) =>
    new Date(iso).toLocaleString('en-NG', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    })

  if (isSubscriber) {
    const subState = await getSubscriptionState(supabase, user.id)

    if (subState.isExpiringSoon && subState.expiresAt) {
      systemEntries.push(entry(
        'system-expiring-soon',
        '\u26A0\uFE0F Subscription Expiring Soon',
        `Your subscription expires on ${enDate(subState.expiresAt)}. Renew now to avoid any interruption to your account.`,
        'subscribers', subState.expiresAt, orgId,
        { key: 'expiringSoon', dateIso: new Date(subState.expiresAt).toISOString() }
      ))
      urgentShown = true
    } else if (subState.isGracePeriod && subState.graceEndsAt) {
      systemEntries.push(entry(
        'system-grace-period',
        '\uD83D\uDD34 Subscription Expired \u2014 Grace Period',
        `Your subscription has expired. You have until ${enDate(subState.graceEndsAt)} to renew before access is restricted.`,
        'subscribers', subState.graceEndsAt, orgId,
        { key: 'gracePeriod', dateIso: new Date(subState.graceEndsAt).toISOString() }
      ))
      urgentShown = true
    } else if (subState.isExpired) {
      systemEntries.push(entry(
        'system-expired',
        '\uD83D\uDD34 Subscription Expired',
        'Your subscription has expired and your access is now limited. Renew now to restore full access.',
        'subscribers', null, orgId, { key: 'expired' }
      ))
      urgentShown = true
    }

    if (!urgentShown) {
      if (subState.plan === 'free') {
        systemEntries.push(entry(
          'system-welcome-free',
          '\uD83D\uDC4B Welcome to Eduxellence!',
          'Upgrade to a paid plan to unlock unlimited classes, PDF reports, broadsheets, AI-powered remarks, and more.',
          'subscribers', null, orgId, { key: 'welcomeFree' }
        ))
      } else if (subState.status === 'active') {
        systemEntries.push(entry(
          'system-thank-you-subscriber',
          '\uD83D\uDC99 Thank You',
          'Thank you for subscribing to Eduxellence. We appreciate your continued patronage and trust in our platform.',
          'subscribers', null, orgId, { key: 'thankYouSubscriber' }
        ))
      }
    }
  }

  if (repRow) {
    systemEntries.push(entry(
      'system-thank-you-rep',
      '\uD83E\uDD1D Thank You, Partner',
      'Thank you for representing Eduxellence and growing our community. Keep sharing your referral code to earn more!',
      'representatives', null, null, { key: 'thankYouRep' }
    ))
  }

  if (staffRow) {
    systemEntries.push(entry(
      'system-thank-you-staff',
      '\uD83C\uDF1F Thank You for Your Service',
      'Thank you for being part of the Eduxellence Platform Team. Your work keeps schools and teachers running smoothly.',
      'platform_staff', null, null, { key: 'thankYouStaff' }
    ))
  }

  return NextResponse.json({ announcements: [...systemEntries, ...announcements] })
}
