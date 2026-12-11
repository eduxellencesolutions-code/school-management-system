import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  // Support both Bearer auth (from client) and cookie auth
  const supabase = token
    ? createClient(supabaseUrl, supabaseAnon, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  if (!supabase) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: profile } = await admin
    .from("users")
    .select("organization_id")
    .eq("id", userData.user.id)
    .single();

  if (!profile?.organization_id) {
    return NextResponse.json({ error: "User not linked to org" }, { status: 400 });
  }

  const { data: wallet } = await admin
    .from("wallets")
    .select("balance, currency, low_balance_threshold, sms_provider, whatsapp_provider")
    .eq("organization_id", profile.organization_id)
    .maybeSingle();

  if (!wallet) {
    return NextResponse.json({ error: "Wallet not found" }, { status: 404 });
  }

  const { data: ledger } = await admin
    .from("wallet_ledger")
    .select("id, entry_type, amount, balance_after, currency, reference, notes, created_at")
    .eq("organization_id", profile.organization_id)
    .order("created_at", { ascending: false })
    .limit(50);

  return NextResponse.json({ wallet, ledger: ledger ?? [] });
}