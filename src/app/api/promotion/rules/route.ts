import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

// GET /api/promotion/rules — fetch this org's promotion policy (or defaults if none set)
export async function GET() {
  const supabase = await createClient();

  const { user } = await getAuthenticatedUser(supabase);
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', user.id)
    .single();

  if (userError || !userRow) {
    return NextResponse.json({ error: 'Could not resolve user profile' }, { status: 500 });
  }

  if (userRow.organization_id === null) {
    return NextResponse.json({ error: 'Promotion is not available for solo teacher accounts' }, { status: 403 });
  }

  // ✅ FIX: Check permission instead of hard role check
  const { data: hasPerm } = await supabase.rpc('has_permission', { 
    p_user_id: user.id, 
    p_permission_key: 'promotion.configure_rules' 
  });
  if (userRow.role !== 'admin' && !hasPerm) {
    return NextResponse.json({ error: 'You do not have permission to view promotion rules' }, { status: 403 });
  }

  const { data: hasFeature, error: featureError } = await supabase
    .rpc('org_has_feature', {
      p_org_id: userRow.organization_id,
      p_feature_key: 'promotion_wizard',
    });

  if (featureError) {
    return NextResponse.json({ error: 'Could not verify plan entitlement' }, { status: 500 });
  }

  if (!hasFeature) {
    return NextResponse.json(
      { error: 'Promotion wizard is not available on your current plan' },
      { status: 403 }
    );
  }

  const { data: rules, error: rulesError } = await supabase
    .from('promotion_rules')
    .select('*')
    .eq('organization_id', userRow.organization_id)
    .maybeSingle();

  if (rulesError) {
    return NextResponse.json({ error: rulesError.message }, { status: 500 });
  }

  // Sensible defaults if the org hasn't configured rules yet
  return NextResponse.json({
    rules: rules ?? {
      organization_id: userRow.organization_id,
      min_average: 50,
      max_failed_subjects: 2,
      min_attendance: 75,
      auto_promote_all: false,
      fail_threshold: 40,
    },
  });
}

// POST /api/promotion/rules — create or update this org's promotion policy
// Body: { minAverage, maxFailedSubjects, minAttendance, autoPromoteAll }
export async function POST(request: Request) {
  const supabase = await createClient();

  const { user } = await getAuthenticatedUser(supabase);
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', user.id)
    .single();

  if (userError || !userRow) {
    return NextResponse.json({ error: 'Could not resolve user profile' }, { status: 500 });
  }

  if (userRow.organization_id === null) {
    return NextResponse.json({ error: 'Promotion is not available for solo teacher accounts' }, { status: 403 });
  }

  // ✅ FIX: Check permission instead of hard role check
  const { data: hasPerm } = await supabase.rpc('has_permission', { 
    p_user_id: user.id, 
    p_permission_key: 'promotion.configure_rules' 
  });
  if (userRow.role !== 'admin' && !hasPerm) {
    return NextResponse.json({ error: 'You do not have permission to manage promotion rules' }, { status: 403 });
  }

  const { data: hasFeature, error: featureError } = await supabase
    .rpc('org_has_feature', {
      p_org_id: userRow.organization_id,
      p_feature_key: 'promotion_wizard',
    });

  if (featureError) {
    return NextResponse.json({ error: 'Could not verify plan entitlement' }, { status: 500 });
  }

  if (!hasFeature) {
    return NextResponse.json(
      { error: 'Promotion wizard is not available on your current plan' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const { minAverage, maxFailedSubjects, minAttendance, autoPromoteAll, failThreshold } = body;
  const num = (v: unknown, d: number) => (v === undefined || v === null || v === '' ? d : Number(v));
  const avg = num(minAverage, 50);
  const fails = num(maxFailedSubjects, 2);
  const att = num(minAttendance, 75);
  const failMark = num(failThreshold, 40);
  const pctOk = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (!pctOk(avg) || !pctOk(att) || !pctOk(failMark) || !Number.isInteger(fails) || fails < 0 || fails > 50) {
    return NextResponse.json({ error: 'Promotion rule values are out of range' }, { status: 400 });
  }

  const { error: upsertError } = await (supabase as any)
    .from('promotion_rules')
    .upsert(
      {
        organization_id: userRow.organization_id,
        min_average: avg,
        max_failed_subjects: fails,
        min_attendance: att,
        auto_promote_all: Boolean(autoPromoteAll),
        fail_threshold: failMark,
      },
      { onConflict: 'organization_id' }
    );

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}