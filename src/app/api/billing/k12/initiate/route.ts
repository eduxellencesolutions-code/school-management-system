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
  const debug: Record<string, unknown> = {};

  try {
    // ---------- 1. Auth ----------
    const authHeader = request.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized", debug }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    debug.env = {
      hasUrl: !!supabaseUrl,
      hasAnon: !!supabaseAnon,
      hasService: !!serviceKey,
      serviceKeyPrefix: serviceKey?.substring(0, 20),
      serviceKeyIsAnon: serviceKey === supabaseAnon,
    };

    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json(
        {
          error: "Invalid token",
          debug: { ...debug, userError: userError?.message, hasUser: !!userData.user },
        },
        { status: 401 },
      );
    }

    debug.auth = {
      userId: userData.user.id,
      email: userData.user.email,
    };

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // ---------- 2. User profile ----------
    const { data: profile, error: profileError } = await admin
      .from("users")
      .select("id, organization_id, role, email")
      .eq("id", userData.user.id)
      .single();

    debug.profile = {
      profileError: profileError?.message,
      profile: profile,
    };

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "User profile missing", debug },
        { status: 403 },
      );
    }

    if (!["proprietor", "admin", "school_admin"].includes(profile.role)) {
      return NextResponse.json(
        { error: "Insufficient role", debug: { ...debug, role: profile.role } },
        { status: 403 },
      );
    }

    const organizationId: string = profile.organization_id;
    const userId: string = profile.id;

    debug.org = { organizationId, userId };

    if (!organizationId) {
      return NextResponse.json(
        {
          error: "User has no organization_id",
          debug,
          hint: "Link user to an org: UPDATE users SET organization_id = '...' WHERE id = '...'",
        },
        { status: 400 },
      );
    }

    // ---------- 3. Parse body ----------
    let body: { billingCycle?: "termly" | "annual" } = {};
    try {
      body = await request.json();
    } catch {}
    const billingCycle = body.billingCycle ?? "termly";
    if (!["termly", "annual"].includes(billingCycle)) {
      return NextResponse.json({ error: "Invalid billingCycle", debug }, { status: 400 });
    }

    // ---------- 4. Billing profile check (with debug) ----------
    const { data: billingProfileRaw, error: billingProfileError } = await admin
      .from("school_billing_profile")
      .select("*")
      .eq("organization_id", organizationId);

    debug.billingProfile = {
      error: billingProfileError?.message,
      count: billingProfileRaw?.length ?? 0,
      rows: billingProfileRaw,
      organizationIdUsed: organizationId,
    };

    if (billingProfileError) {
      return NextResponse.json(
        {
          error: "Billing profile query failed",
          debug,
        },
        { status: 500 },
      );
    }

    if (!billingProfileRaw || billingProfileRaw.length === 0) {
      return NextResponse.json(
        {
          error: "Billing profile not configured",
          debug,
          hint: "INSERT INTO school_billing_profile (organization_id, billing_country, billing_currency, market_tier) VALUES ('" + organizationId + "', 'NG', 'NGN', 'standard_african')",
        },
        { status: 400 },
      );
    }

    const billingProfile = billingProfileRaw[0];

    // ---------- 5. Snapshot creation ----------
    let snapshot;
    try {
      snapshot = await createBillingSnapshot(organizationId, billingCycle, userId);
    } catch (error) {
      return NextResponse.json(
        {
          error: "Could not compute invoice",
          detail: String(error),
          debug: { ...debug, stage: "createBillingSnapshot" },
        },
        { status: 500 },
      );
    }

    debug.snapshot = snapshot;

    // ---------- 6. Gateway routing ----------
    const gateway = await chooseGateway(
      billingProfile.billing_country,
      billingProfile.billing_currency,
      "card",
    );

    debug.gateway = gateway;

    if (!gateway) {
      return NextResponse.json(
        {
          error: "No gateway available",
          debug,
        },
        { status: 400 },
      );
    }

    // ---------- 7. Gateway-specific flow ----------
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

      debug.polar = { isStandardNG, productId };

      if (!productId) {
        return NextResponse.json(
          { error: "Polar product ID not configured", debug },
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

    // Paystack / Flutterwave flows would go here
    return NextResponse.json(
      { error: `Gateway ${gateway.gateway} not implemented`, debug },
      { status: 501 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unhandled exception",
        detail: String(error),
        stack: error instanceof Error ? error.stack : undefined,
        debug,
      },
      { status: 500 },
    );
  }
}