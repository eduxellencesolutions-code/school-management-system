import { rateLimit } from '@/lib/security/rateLimit'
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function POST(request: Request) {
  const __rl = await rateLimit(request, 'rep-apply', 5, 3600)
  if (!__rl.ok) return __rl.response
  const supabase = await createClient();
  const { user } = await getAuthenticatedUser(supabase);
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const admin = createAdminClient();

  // Check if user already has a representative account
  const { data: existingRep } = await admin
    .from('representatives')
    .select('id, referral_code')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existingRep) {
    return NextResponse.json(
      { error: 'You already have a representative account.', referralCode: existingRep.referral_code },
      { status: 409 }
    );
  }

  const body = await request.json();
  const { fullName, email, phone, state, countryCode, regionCode } = body;

  if (!fullName || !email) {
    return NextResponse.json({ error: 'Full name and email are required' }, { status: 400 });
  }

  const { data: codeResult } = await admin.rpc('generate_referral_code', { p_name: fullName, p_state: state ?? '' });
  const referralCode = codeResult as string;

  const { data: rep, error } = await admin
    .from('representatives')
    .insert({
      user_id: user.id,
      full_name: fullName,
      email,
      phone: phone ?? null,
      referral_code: referralCode,
      region_name: state ?? null,
      country_code: countryCode ? String(countryCode).toUpperCase() : null,
      region_code: regionCode ? String(regionCode).toUpperCase() : null,
    })
    .select('id, referral_code')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, referralCode: rep.referral_code });
}