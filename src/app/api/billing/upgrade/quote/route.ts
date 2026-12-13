import { NextRequest, NextResponse } from "next/server";
import { computeSubscriptionQuote } from "@/lib/billing/engine";
import { getRequestUserId, getServiceClient, BILLING_ROLES } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const userId = await getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getServiceClient();
  const { data: profile } = await admin
    .from("users")
    .select("id, organization_id, role, organization:organizations!users_organization_id_fkey(type)")
    .eq("id", userId)
    .single();
  if (!profile?.organization_id) return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  if (!BILLING_ROLES.includes(profile.role)) return NextResponse.json({ error: "Insufficient role" }, { status: 403 });

  const rawType = (profile.organization as any)?.type;
  if (rawType === "university") return NextResponse.json({ org_type: "tertiary", quote: null, recommended_gateway: null });
  if (rawType !== "school") {
    return NextResponse.json({ error: "This page is for K-12 schools. Use Settings > Plan & payment." }, { status: 400 });
  }

  let body: { billingCycle?: "termly" | "annual" } = {};
  try { body = await request.json(); } catch {}
  const billingCycle = body.billingCycle === "annual" ? "annual" : "termly";

  const { data: recs } = await admin.from("gateway_recommendations")
    .select("country_code, recommended_gateway").eq("org_type", "school").eq("is_active", true);
  const { data: bp } = await admin.from("school_billing_profile")
    .select("billing_country").eq("organization_id", profile.organization_id).maybeSingle();
  const country = bp?.billing_country ?? "NG";
  const recommendation = recs?.find((r) => r.country_code === country) ?? recs?.find((r) => r.country_code === "*");

  const { data: ttlRow } = await admin.from("pricing_config").select("value").eq("key", "invoice_ttl_hours").maybeSingle();
  const invoiceTtlHours = Number(ttlRow?.value ?? 24) || 24;

  try {
    const quote = await computeSubscriptionQuote(profile.organization_id, billingCycle);
    const { data: summary } = await admin.rpc("get_billable_student_summary", { p_org_id: profile.organization_id });
    const { data: tokenEligible } = await admin.rpc("is_founding_token_eligible", { p_organization_id: profile.organization_id });
    const foundingToken = tokenEligible === true && billingCycle === "termly" && quote.local_currency === "NGN" && Number(quote.discount_usd) > 0;
    return NextResponse.json({
      quote, summary, founding_token: foundingToken, invoice_ttl_hours: invoiceTtlHours,
      org_type: "school", recommended_gateway: recommendation?.recommended_gateway ?? "paystack",
    });
  } catch (error) {
    return NextResponse.json({ error: "Could not compute quote", detail: String(error) }, { status: 500 });
  }
}
