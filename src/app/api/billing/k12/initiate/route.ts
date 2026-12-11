// src/app/api/billing/k12/initiate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createBillingSnapshot, chooseGateway } from "@/lib/billing/engine";
import { createPolarCheckout } from "@/lib/billing/polar";
import { paystackInitialize } from "@/lib/billing/paystack";
import { flutterwaveInitialize } from "@/lib/billing/flutterwave";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // ---------- 1. Auth ----------
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const userClient = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("id, organization_id, role, email")
    .eq("id", userData.user.id)
    .single();

  if (profileError || !profile) {
    return NextResponse.json({ error: "User profile missing" }, { status: 403 });
  }
  if (!["proprietor", "admin", "school_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  }

  const organizationId: string = profile.organization_id;
  const userId: string = profile.id;
  const userEmail: string = profile.email;

  if (!organizationId) {
    return NextResponse.json(
      { error: "User not linked to an organization" },
      { status: 400 },
    );
  }

  // ---------- 2. Parse body ----------
  let body: { billingCycle?: "termly" | "annual" } = {};
  try {
    body = await request.json();
  } catch {}
  const billingCycle = body.billingCycle ?? "termly";
  if (!["termly", "annual"].includes(billingCycle)) {
    return NextResponse.json({ error: "Invalid billingCycle" }, { status: 400 });
  }

  // ---------- 3. Billing profile ----------
  const { data: billingProfile, error: billingProfileError } = await admin
    .from("school_billing_profile")
    .select("billing_country, billing_currency, market_tier")
    .eq("organization_id", organizationId)
    .single();

  if (billingProfileError || !billingProfile) {
    console.error("[k12 initiate] billing profile:", billingProfileError?.message);
    return NextResponse.json(
      { error: "Billing profile not configured" },
      { status: 400 },
    );
  }

  // ---------- 4. Snapshot + invoice ----------
  let snapshot;
  try {
    snapshot = await createBillingSnapshot(organizationId, billingCycle, userId);
  } catch (error) {
    console.error("[k12 initiate] snapshot failed:", error);
    return NextResponse.json(
      { error: "Could not compute invoice", detail: String(error) },
      { status: 500 },
    );
  }

  // ---------- 5. Gateway routing ----------
  const gateway = await chooseGateway(
    billingProfile.billing_country,
    billingProfile.billing_currency,
    "card",
  );

  if (!gateway) {
    return NextResponse.json(
      { error: "No gateway available for currency " + billingProfile.billing_currency },
      { status: 400 },
    );
  }

  // ---------- 6. Gateway-specific flow ----------
  try {
    if (gateway.gateway === "paystack") {
      const init = await paystackInitialize({
        email: userEmail,
        amountKobo: Math.round(snapshot.local_amount * 100),
        currency: snapshot.local_currency as "NGN" | "GHS" | "ZAR" | "USD",
        reference: snapshot.invoice_number,
        callbackUrl: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/settings/billing?reference=${snapshot.invoice_number}`,
        metadata: {
          invoice_id: snapshot.invoice_id,
          organization_id: organizationId,
        },
      });

      await admin
        .from("subscription_invoices")
        .update({
          gateway: "paystack",
          gateway_reference: init.reference,
        })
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
    }

    if (gateway.gateway === "flutterwave") {
      const init = await flutterwaveInitialize({
        txRef: snapshot.invoice_number,
        amount: snapshot.local_amount,
        currency: snapshot.local_currency as "NGN" | "KES" | "GHS" | "ZAR" | "USD",
        redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/settings/billing?tx_ref=${snapshot.invoice_number}`,
        customer: { email: userEmail },
        meta: {
          invoice_id: snapshot.invoice_id,
          organization_id: organizationId,
        },
      });

      await admin
        .from("subscription_invoices")
        .update({
          gateway: "flutterwave",
          gateway_reference: snapshot.invoice_number,
        })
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
    }

    if (gateway.gateway === "polar") {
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

      const productId = (row?.metadata as { polar_product_id?: string } | null)
        ?.polar_product_id;

      if (!productId) {
        return NextResponse.json(
          { error: "Polar product ID not configured for this market tier" },
          { status: 500 },
        );
      }

      const checkout = await createPolarCheckout({
        productId,
        amountUsdCents: Math.round(snapshot.total_usd * 100),
        organizationId,
        successUrl: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/settings/billing?checkout_id={CHECKOUT_ID}&invoice=${snapshot.invoice_number}`,
        metadata: {
          invoice_number: snapshot.invoice_number,
          invoice_id: snapshot.invoice_id,
          organization_id: organizationId,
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
    }

    return NextResponse.json(
      { error: `Gateway ${gateway.gateway} not implemented` },
      { status: 501 },
    );
  } catch (error) {
    console.error(`[k12 initiate] ${gateway.gateway} failed:`, error);
    return NextResponse.json(
      {
        error: `Could not create ${gateway.gateway} checkout`,
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 },
    );
  }
}