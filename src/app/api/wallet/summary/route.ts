import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getAuthenticatedUser } from "@/lib/supabase/authHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = ["proprietor", "admin", "school_admin"];

async function resolveUserId(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (token) {
    const c = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await c.auth.getUser();
    return data.user?.id ?? null;
  }
  const supabase = await createServerSupabase();
  const { user } = await getAuthenticatedUser(supabase);
  return user?.id ?? null;
}

export async function GET(request: Request) {
  const userId = await resolveUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: profile } = await admin.from("users").select("organization_id, role").eq("id", userId).single();
  if (!profile?.organization_id) return NextResponse.json({ error: "User not linked to org" }, { status: 400 });
  if (!ALLOWED_ROLES.includes(profile.role)) return NextResponse.json({ error: "Insufficient role" }, { status: 403 });

  const { data: wallet, error: walletError } = await admin
    .from("wallets")
    .select("balance, currency, low_balance_threshold, sms_provider, whatsapp_provider")
    .eq("organization_id", profile.organization_id)
    .maybeSingle();
  if (walletError) return NextResponse.json({ error: "Wallet query failed", detail: walletError.message }, { status: 500 });
  if (!wallet) return NextResponse.json({ error: "No wallet has been set up for this school yet" }, { status: 404 });

  const { data: ledger, error: ledgerError } = await admin
    .from("wallet_ledger")
    .select("id, entry_type, amount, balance_after, currency, reference, notes, created_at")
    .eq("organization_id", profile.organization_id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (ledgerError) return NextResponse.json({ error: "Ledger query failed", detail: ledgerError.message }, { status: 500 });

  return NextResponse.json({ wallet, ledger: ledger ?? [] });
}