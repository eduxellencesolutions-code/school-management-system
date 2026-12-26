import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId, getServiceClient, BILLING_ROLES } from "@/lib/auth/requestUser";
import { chooseGateway } from "@/lib/billing/engine";
import { ensureFreshFx } from "@/lib/billing/fx";
import { createPolarCheckout } from "@/lib/billing/polar";
import { paystackInitialize } from "@/lib/billing/paystack";
import { flutterwaveInitialize } from "@/lib/billing/flutterwave";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADDONS = ["custom_domain", "white_label"];
const PERIODS = ["annual", "term"];
type Gateway = "paystack" | "flutterwave" | "polar";

export async function POST(request: NextRequest) {
  const userId = await getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getServiceClient();
  const { data: profile } = await admin
    .from("users")
    .select("id, organization_id, role, email, organization:organizations!users_organization_id_fkey(type)")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  if (!BILLING_ROLES.includes(profile.role)) return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  if (!["school", "university"].includes(String((profile.organization as any)?.type))) {
    return NextResponse.json({ error: "Add-ons are only available to school and higher-institution accounts" }, { status: 400 });
  }

  let body: { addon?: string; period?: string; preferredGateway?: Gateway } = {};
  try { body = await request.json(); } catch {}
  if (!body.addon || !ADDONS.includes(body.addon) || !body.period || !PERIODS.includes(body.period)) {
    return NextResponse.json({ error: "Invalid add-on or billing period" }, { status: 400 });
  }

  const orgId: string = profile.organization_id;

  const { data: billingProfile0 } = await admin
    .from("school_billing_profile")
    .select("billing_country, billing_currency, market_tier")
    .eq("organization_id", orgId)
    .single();
  const billingProfile: any = billingProfile0 ?? ((profile.organization as any)?.type === "university" ? { billing_country: "NG", billing_currency: "NGN", market_tier: "standard_african" } : null);
  if (!billingProfile) return NextResponse.json({ error: "Billing profile not configured" }, { status: 400 });

  await ensureFreshFx(orgId).catch((e) => console.error("[fx] refresh failed:", e));

  const { data, error } = await admin.rpc("create_addon_invoice", {
    p_org: orgId,
    p_addon: body.addon,
    p_period: body.period,
    p_created_by: profile.id,
  });
  if (error) {
    // Messages raised by our own rules (code P0001) are written for school administrators.
    const friendly = error.code === "P0001";
    if (!friendly) console.error("[addons] create_addon_invoice failed:", error.message);
    return NextResponse.json(
      { error: friendly ? error.message : "Could not create the invoice. Please try again." },
      { status: friendly ? 409 : 500 },
    );
  }
  const inv = Array.isArray(data) ? data[0] : data;
  if (!inv) return NextResponse.json({ error: "Could not create the invoice" }, { status: 500 });

  const invoiceNumber: string = inv.r_invoice_number;
  const invoiceId: string = inv.r_invoice_id;
  const localAmount = Number(inv.r_local_amount);
  const localCurrency: string = inv.r_local_currency;
  const totalUsd = Number(inv.r_total_usd);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) {
    console.error("[addons] NEXT_PUBLIC_APP_URL is not set");
    return NextResponse.json({ error: "Payments are not configured yet" }, { status: 500 });
  }
  const returnUrl = `${appUrl}/settings/billing/addons?invoice=${invoiceNumber}`;

  let gateway: Gateway;
  if (body.preferredGateway && ["paystack", "flutterwave", "polar"].includes(body.preferredGateway)) {
    gateway = body.preferredGateway;
  } else {
    const routed = await chooseGateway(billingProfile.billing_country, billingProfile.billing_currency, "card");
    if (!routed) return NextResponse.json({ error: "No gateway available" }, { status: 400 });
    gateway = routed.gateway;
  }

  const summary = {
    invoice_number: invoiceNumber,
    invoice_id: invoiceId,
    amount_usd: totalUsd,
    local_amount: localAmount,
    local_currency: localCurrency,
    valid_until: inv.r_validity_until,
    gateway,
  };

  try {
    if (gateway === "paystack") {
      const init = await paystackInitialize({
        email: profile.email,
        amountKobo: Math.round(localAmount * 100),
        currency: localCurrency as "NGN" | "GHS" | "ZAR" | "USD",
        reference: invoiceNumber,
        callbackUrl: returnUrl,
        metadata: { invoice_id: invoiceId, organization_id: orgId, kind: "addon" },
      });
      await admin.from("subscription_invoices").update({ gateway: "paystack", gateway_reference: init.reference }).eq("id", invoiceId);
      return NextResponse.json({ checkout_url: init.authorization_url, reference: init.reference, ...summary });
    }

    if (gateway === "flutterwave") {
      const init = await flutterwaveInitialize({
        txRef: invoiceNumber,
        amount: localAmount,
        currency: localCurrency as "NGN" | "KES" | "GHS" | "ZAR" | "USD",
        redirectUrl: returnUrl,
        customer: { email: profile.email },
        meta: { invoice_id: invoiceId, organization_id: orgId, kind: "addon" },
      });
      await admin.from("subscription_invoices").update({ gateway: "flutterwave", gateway_reference: invoiceNumber }).eq("id", invoiceId);
      return NextResponse.json({ checkout_url: init.link, ...summary });
    }

    const isStandardNG = billingProfile.market_tier === "standard_african" && billingProfile.billing_country === "NG";
    const { data: row } = await admin
      .from("gateway_routing")
      .select("metadata")
      .eq("gateway", "polar")
      .eq("country_code", isStandardNG ? "NG" : "*")
      .eq("currency", "USD")
      .eq("payment_method", "card")
      .eq("is_active", true)
      .maybeSingle();
    const productId = (row?.metadata as { polar_product_id?: string } | null)?.polar_product_id;
    if (!productId) return NextResponse.json({ error: "Polar product ID not configured" }, { status: 500 });

    const checkout = await createPolarCheckout({
      productId,
      amountUsdCents: Math.round(totalUsd * 100),
      organizationId: orgId,
      successUrl: `${appUrl}/settings/billing/addons?checkout_id={CHECKOUT_ID}&invoice=${invoiceNumber}`,
      metadata: { invoice_number: invoiceNumber, invoice_id: invoiceId, organization_id: orgId, kind: "addon" },
    });
    await admin
      .from("subscription_invoices")
      .update({ gateway: "polar", gateway_metadata: { polar_checkout_id: checkout.id, polar_product_id: productId } })
      .eq("id", invoiceId);
    return NextResponse.json({ checkout_url: checkout.url, checkout_id: checkout.id, ...summary });
  } catch (err) {
    console.error("[addons] checkout failed:", String(err));
    return NextResponse.json({ error: "Could not open the payment page. Please try again." }, { status: 502 });
  }
}
