// src/app/api/billing/k12/quote/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { computeSubscriptionQuote, getBillableActiveStudents } from "@/lib/billing/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // Auth
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  const { data: profile } = await admin
    .from("users")
    .select("id, organization_id, role")
    .eq("id", userData.user.id)
    .single();

  if (!profile?.organization_id) {
    return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  }
  if (!["proprietor", "admin", "school_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  }

  // Body
  let body: { billingCycle?: "termly" | "annual" } = {};
  try { body = await request.json(); } catch {}
  const billingCycle = body.billingCycle ?? "termly";
  if (!["termly", "annual"].includes(billingCycle)) {
    return NextResponse.json({ error: "Invalid billingCycle" }, { status: 400 });
  }

  // Compute quote (non-mutating)
  try {
    const quote = await computeSubscriptionQuote(profile.organization_id, billingCycle);
    const students = await getBillableActiveStudents(profile.organization_id);

    return NextResponse.json({
      quote,
      active_students_summary: {
        total_billable: students.total_billable,
        excluded_breakdown: students.excluded_breakdown,
        // Note: does NOT include full IDs (that's the active-students endpoint)
      },
      computed_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[k12 quote] failed:", error);
    return NextResponse.json(
      { error: "Could not compute quote", detail: String(error) },
      { status: 500 },
    );
  }
}