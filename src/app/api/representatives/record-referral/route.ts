import { rateLimit } from '@/lib/security/rateLimit'
import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createAdminClient() as any;
  const body = await request.json();
  const { referralCode, userId } = body;

  if (!referralCode || !userId) {
    return NextResponse.json({ error: 'Missing referralCode or userId' }, { status: 400 });
  }
  const rl = await rateLimit(request, 'record-referral', 30, 3600);
  if (!rl.ok) return rl.response;

  // userId comes from the browser, so only accept accounts created in the last 24 hours.
  const { data: authLookup } = await admin.auth.admin.getUserById(String(userId));
  const createdMs = authLookup?.user?.created_at ? new Date(authLookup.user.created_at).getTime() : 0;
  if (!createdMs || Date.now() - createdMs > 24 * 60 * 60 * 1000) {
    return NextResponse.json({ success: false });
  }

  const { data: rep } = await admin.from('representatives').select('id, status').eq('referral_code', String(referralCode).trim().toUpperCase()).maybeSingle();

  if (!rep || rep.status !== 'active') {
    await admin.from('referral_attempts').insert({ user_id: userId, submitted_code: String(referralCode).slice(0, 64), outcome: 'invalid_code' });
    return NextResponse.json({ success: false });
  }

  const { data: existing } = await admin.from('referrals').select('id, representative_id, attribution_source').eq('referred_user_id', userId).maybeSingle();
  if (existing) {
    // Already attributed to this representative (for example by the signup trigger): nothing to do.
    if (existing.representative_id === rep.id) return NextResponse.json({ success: true });

    // A default attribution may be replaced by a valid typed code shortly after signup (the database enforces the window).
    if (existing.attribution_source === 'default') {
      const { data: res } = await admin.rpc('replace_default_referral', { p_user: userId, p_code: String(referralCode).trim() });
      if ((res as { replaced?: boolean } | null)?.replaced) {
        await admin.from('referral_attempts').insert({ user_id: userId, submitted_code: String(referralCode).slice(0, 64), representative_id: rep.id, outcome: 'attributed' });
        return NextResponse.json({ success: true });
      }
    }

    await admin.from('referral_attempts').insert({
      user_id: userId, submitted_code: String(referralCode).slice(0, 64), representative_id: rep.id,
      existing_representative_id: existing.representative_id, outcome: 'ignored_existing_attribution',
    });
    return NextResponse.json({ success: false });
  }

  // Resolve the referred user's organization_id at insert time
  const { data: referredUser } = await admin
    .from('users')
    .select('organization_id')
    .eq('id', userId)
    .maybeSingle();

  await admin.from('referrals').insert({
    representative_id: rep.id,
    referred_user_id: userId,
    organization_id: referredUser?.organization_id ?? null,
    referral_code: referralCode,
    status: 'pending',
  });

  await admin.from('referral_attempts').insert({ user_id: userId, submitted_code: String(referralCode).slice(0, 64), representative_id: rep.id, outcome: 'attributed' });

  return NextResponse.json({ success: true });
}
