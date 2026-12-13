import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId, getServiceClient } from "@/lib/auth/requestUser";
import { createBillingSnapshot, chooseGateway } from "@/lib/billing/engine";
import { createPolarCheckout } from "@/lib/billing/polar";
import { paystackInitialize } from "@/lib/billing/paystack";
import { flutterwaveInitialize } from "@/lib/billing/flutterwave";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const userId = await getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getServiceClient();
  const { data: profile } = await admin
    .from("users")
    .select("id, organization_id, role, email, organization:organizations!users_organization_id_fkey(type)")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  }
  if (!["proprietor", "admin", "school_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  }
  if ((profile.organization as any)?.type !== "school") {
    return NextResponse.json({ error: "K-12 billing is only available to school accounts" }, { status: 400 });
  }

  // Body: accepts billingCycle + optional preferredGateway
  let body: { billingCycle?: "termly" | "annual"; preferredGateway?: "paystack" | "flutterwave" | "polar" } = {};
  try { body = await request.json(); } catch {}
  const billingCycle = body.billingCycle ?? "termly";
  const preferredGateway = body.preferredGateway;

  if (!["termly", "annual"].includes(billingCycle)) {
    return NextResponse.json({ error: "Invalid billingCycle" }, { status: 400 });
  }

  // Billing profile
  const { data: billingProfile } = await admin
    .from("school_billing_profile")
    .select("billing_country, billing_currency, market_tier")
    .eq("organization_id", profile.organization_id)
    .single();

  if (!billingProfile) {
    return NextResponse.json({ error: "Billing profile not configured" }, { status: 400 });
  }

  const { data: sum } = await admin.rpc("get_billable_student_summary", { p_org_id: profile.organization_id });
  if (sum && sum.can_quote === false) {
    return NextResponse.json({ error: "Please fix the student record issues shown on the billing page before paying." }, { status: 409 });
  }

  // Snapshot
  let snapshot;
  try {
    snapshot = await createBillingSnapshot(profile.organization_id, billingCycle, profile.id);
  } catch (error) {
    return NextResponse.json(
      { error: "Could not compute invoice", detail: String(error) },
      { status: 500 },
    );
  }

  // Gateway selection — honour preferredGateway if provided
  let chosenGateway: "paystack" | "flutterwave" | "polar";

  if (preferredGateway === "polar") {
    chosenGateway = "polar";
  } else if (preferredGateway === "paystack") {
    chosenGateway = "paystack";
  } else if (preferredGateway === "flutterwave") {
    chosenGateway = "flutterwave";
  } else {
    const routed = await chooseGateway(
      billingProfile.billing_country,
      billingProfile.billing_currency,
      "card",
    );
    if (!routed) {
      return NextResponse.json({ error: "No gateway available" }, { status: 400 });
    }
    chosenGateway = routed.gateway;
  }

  // ---- Paystack ----
  if (chosenGateway === "paystack") {
    try {
      const init = await paystackInitialize({
        email: profile.email,
        amountKobo: Math.round(snapshot.local_amount * 100),
        currency: snapshot.local_currency as "NGN" | "GHS" | "ZAR" | "USD",
        reference: snapshot.invoice_number,
        callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL}/settings/billing?reference=${snapshot.invoice_number}`,
        metadata: {
          invoice_id: snapshot.invoice_id,
          organization_id: profile.organization_id,
        },
      });

      await admin
        .from("subscription_invoices")
        .update({ gateway: "paystack", gateway_reference: init.reference })
        .eq("id", snapshot.invoice_id);

      return NextResponse.json({
        checkout_url: init.authorization_url,
        reference: init.reference,
        invoice_number: snapshot.invoice_number,
        invoice_id: snapshot.invoice_id,
        amount_usd: snapshot.total_usd,
        local_amount: snapshot.local_amount,
        local_currency: snapshot.local_currency,
        billing_cycle: billingCycle,
        valid_until: snapshot.validity_until,
        gateway: "paystack",
      });
    } catch (error) {
      return NextResponse.json(
        { error: "Could not create Paystack checkout", detail: String(error) },
        { status: 502 },
      );
    }
  }

  // ---- Flutterwave ----
  if (chosenGateway === "flutterwave") {
    try {
      const init = await flutterwaveInitialize({
        txRef: snapshot.invoice_number,
        amount: snapshot.local_amount,
        currency: snapshot.local_currency as "NGN" | "KES" | "GHS" | "ZAR" | "USD",
        redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL}/settings/billing?tx_ref=${snapshot.invoice_number}`,
        customer: { email: profile.email },
        meta: { invoice_id: snapshot.invoice_id, organization_id: profile.organization_id },
      });

      await admin
        .from("subscription_invoices")
        .update({ gateway: "flutterwave", gateway_reference: snapshot.invoice_number })
        .eq("id", snapshot.invoice_id);

      return NextResponse.json({
        checkout_url: init.link,
        invoice_number: snapshot.invoice_number,
        invoice_id: snapshot.invoice_id,
        amount_usd: snapshot.total_usd,
        local_amount: snapshot.local_amount,
        local_currency: snapshot.local_currency,
        billing_cycle: billingCycle,
        valid_until: snapshot.validity_until,
        gateway: "flutterwave",
      });
    } catch (error) {
      return NextResponse.json(
        { error: "Could not create Flutterwave checkout", detail: String(error) },
        { status: 502 },
      );
    }
  }

  // ---- Polar ----
  if (chosenGateway === "polar") {
    const isStandardNG =
      billingProfile.market_tier === "standard_african" &&
      billingProfile.billing_country === "NG";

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
    if (!productId) {
      return NextResponse.json(
        { error: "Polar product ID not configured" },
        { status: 500 },
      );
    }

    try {
      const checkout = await createPolarCheckout({
        productId,
        amountUsdCents: Math.round(snapshot.total_usd * 100),
        organizationId: profile.organization_id,
        successUrl: `${process.env.NEXT_PUBLIC_APP_URL}/settings/billing?checkout_id={CHECKOUT_ID}&invoice=${snapshot.invoice_number}`,
        metadata: {
          invoice_number: snapshot.invoice_number,
          invoice_id: snapshot.invoice_id,
          organization_id: profile.organization_id,
        },
      });

      await admin
        .from("subscription_invoices")
        .update({
          gateway: "polar",
          gateway_metadata: {
            polar_checkout_id: checkout.id,
            polar_product_id: productId,
          },
        })
        .eq("id", snapshot.invoice_id);

      return NextResponse.json({
        checkout_url: checkout.url,
        checkout_id: checkout.id,
        invoice_number: snapshot.invoice_number,
        invoice_id: snapshot.invoice_id,
        amount_usd: snapshot.total_usd,
        local_amount: snapshot.local_amount,
        local_currency: snapshot.local_currency,
        billing_cycle: billingCycle,
        valid_until: snapshot.validity_until,
        gateway: "polar",
      });
    } catch (error) {
      return NextResponse.json(
        { error: "Could not create Polar checkout", detail: String(error) },
        { status: 502 },
      );
    }
  }

  return NextResponse.json({ error: "Gateway not implemented" }, { status: 501 });
}
