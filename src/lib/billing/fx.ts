import { createClient } from "@supabase/supabase-js";

function service() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function ensureFreshFx(organizationId: string): Promise<void> {
  const db = service();
  const { data: bp } = await db.from("school_billing_profile").select("billing_currency").eq("organization_id", organizationId).maybeSingle();
  const currency = bp?.billing_currency as string | undefined;
  if (!currency || currency === "USD") return;

  const { data: cfg } = await db.from("pricing_config").select("key, value").in("key", ["fx_refresh_minutes", "fx_source"]);
  const refreshMinutes = Number(cfg?.find((c) => c.key === "fx_refresh_minutes")?.value ?? 60) || 60;
  const source = String(cfg?.find((c) => c.key === "fx_source")?.value ?? "open.er-api.com");
  if (source !== "open.er-api.com") return;

  const { data: latest } = await db.from("fx_rates").select("retrieved_at")
    .eq("base_currency", "USD").eq("quote_currency", currency)
    .order("retrieved_at", { ascending: false }).limit(1).maybeSingle();
  if (latest && Date.now() - new Date(latest.retrieved_at).getTime() < refreshMinutes * 60_000) return;

  const res = await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" });
  if (!res.ok) throw new Error(`FX provider returned ${res.status}`);
  const json = await res.json();
  const rate = Number(json?.rates?.[currency]);
  if (json?.result !== "success" || !Number.isFinite(rate) || rate <= 0) {
    throw new Error(`FX provider has no valid rate for ${currency}`);
  }
  const { error } = await db.from("fx_rates").insert({
    base_currency: "USD",
    quote_currency: currency,
    rate,
    source: "open.er-api.com",
    source_timestamp: json.time_last_update_unix ? new Date(json.time_last_update_unix * 1000).toISOString() : null,
    retrieved_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not store FX rate: ${error.message}`);
}