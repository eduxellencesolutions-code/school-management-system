"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Loader2, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import TertiaryPaymentPanel, {
  Entitlement,
  PendingQuote,
} from "@/components/billing/TertiaryPaymentPanel";
import K12BillingPanel from "@/components/billing/K12BillingPanel";
import { useTranslations as useTx } from 'next-intl'

interface Quote {
  active_student_count: number;
  market_tier: string;
  rate_usd: number;
  minimum_usd: number;
  subtotal_usd: number;
  annual_discount_pct: number;
  discount_usd: number;
  total_usd: number;
  billing_cycle: "termly" | "annual";
  fx_rate: number | null;
  fx_source: string | null;
  local_currency: string;
  local_amount: number | null;
}

interface TertiaryBillingEstimate {
  plan?: string;
  tier_name?: string;
  is_custom?: boolean;
  billing_cycle?: string;
  student_count?: number;
  amount_due?: number;
  note?: string;
  currency?: string;
}

interface TertiaryBillingData {
  estimate: {
    amount_due: number;
    currency: string;
    student_count: number;
    billing_cycle: string;
  } | null;
  note: string | null;
  entitlement: Entitlement | null;
  pendingQuote: PendingQuote | null;
}

function TertiaryBillingView({
  data,
  loadingData,
  loadError,
}: {
  data: TertiaryBillingData | null;
  loadingData: boolean;
  loadError: string | null;
}) {
  const t = useTranslations("upgrade");
  const _locale = useLocale();

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t("title")}</h1>
        <p className="text-gray-600 mt-1">{t("sub")}</p>
      </div>

      {loadingData ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
        </div>
      ) : loadError ? (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />
          <span className="text-red-800 text-sm">{loadError}</span>
        </div>
      ) : data?.note ? (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-700">
          {data.note}
        </div>
      ) : data?.estimate ? (
        <TertiaryPaymentPanel
          estimate={data.estimate}
          entitlement={data.entitlement}
          pendingQuote={data.pendingQuote}
        />
      ) : (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-700">
          {t("noEst")}
        </div>
      )}
    </div>
  );
}

export default function UpgradePage() {
  const tx = useTx('auto.dashboardSettingsBillingUpgradePage')
  const t = useTranslations("upgrade");
  const _locale = useLocale();
  const [cycle, setCycle] = useState<"termly" | "annual">("termly");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [orgType, setOrgType] = useState<"school" | "tertiary">("school");
  const [, setRecommendedGateway] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tertiaryData, setTertiaryData] = useState<TertiaryBillingData | null>(null);
  const [tertiaryLoading, setTertiaryLoading] = useState(false);
  const [tertiaryError, setTertiaryError] = useState<string | null>(null);

  useEffect(() => {
    loadQuote();
  }, [cycle]);

  async function loadTertiaryBilling() {
    setTertiaryLoading(true);
    setTertiaryError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setTertiaryError(t("notAuth"));
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("users")
        .select("organization_id")
        .eq("id", user.id)
        .single();
      if (profileError || !profile?.organization_id) {
        setTertiaryError(profileError?.message ?? t("noOrg"));
        return;
      }

      const orgId = profile.organization_id;

      const [{ data: org }, { data: ent }, { data: pq }, { data: est, error: estError }] =
        await Promise.all([
          supabase
            .from("organizations")
            .select("tertiary_plan, tertiary_billing_cycle, tertiary_billing_currency")
            .eq("id", orgId)
            .single(),
          supabase.rpc("get_tertiary_entitlement", { p_org_id: orgId }),
          supabase.rpc("get_pending_tertiary_quote", { p_org_id: orgId }),
          supabase.rpc("get_tertiary_billing_estimate", { p_org_id: orgId }),
        ]);

      if (estError) {
        setTertiaryError(estError.message);
        return;
      }

      const billingEst = est as TertiaryBillingEstimate | null;
      const currency = billingEst?.currency ?? org?.tertiary_billing_cycle ? org?.tertiary_billing_currency ?? "NGN" : "NGN";
      const billingCycle = billingEst?.billing_cycle ?? org?.tertiary_billing_cycle ?? "termly";
      const studentCount = billingEst?.student_count ?? 0;

      setTertiaryData({
        estimate:
          billingEst && !billingEst.note && billingEst.amount_due != null
            ? {
                amount_due: billingEst.amount_due,
                currency,
                student_count: studentCount,
                billing_cycle: billingCycle,
              }
            : null,
        note: billingEst?.note ?? null,
        entitlement: (ent as Entitlement | null) ?? null,
        pendingQuote: (pq as PendingQuote | null) ?? null,
      });
    } catch (err) {
      setTertiaryError(err instanceof Error ? err.message : t("loadFail"));
    } finally {
      setTertiaryLoading(false);
    }
  }

  async function loadQuote() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/upgrade/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: cycle }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t("quoteFail"));
      }
      const data = await res.json();
      setQuote(data.quote);
      setOrgType(data.org_type);
      setRecommendedGateway(data.recommended_gateway);

      if (data.org_type === "tertiary") {
        await loadTertiaryBilling();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('unknownError'));
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (orgType === "tertiary") {
    return (
      <TertiaryBillingView
        data={tertiaryData}
        loadingData={tertiaryLoading}
        loadError={tertiaryError}
      />
    );
  }

  if (!quote) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />
          <span className="text-red-800">{error || t("noPrice")}</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <K12BillingPanel />
      <div className="max-w-4xl mx-auto px-6 pb-8">
        <a href="/settings/billing/addons" className="text-sm underline text-blue-700">
          {tx('addOnsCustomDomainAnd')}
        </a>
      </div>
    </>
  );
}
