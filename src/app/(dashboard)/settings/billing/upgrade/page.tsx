"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertCircle, CheckCircle2, Info, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import TertiaryPaymentPanel, {
  Entitlement,
  PendingQuote,
} from "@/components/billing/TertiaryPaymentPanel";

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

interface GatewayOption {
  gateway: "paystack" | "flutterwave" | "polar";
  label: string;
  description: string;
  recommended: boolean;
  amount_label: string;
  icon: string;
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
  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Subscription & Billing</h1>
        <p className="text-gray-600 mt-1">Choose your plan and payment method.</p>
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
          No billing estimate available.
        </div>
      )}
    </div>
  );
}

export default function UpgradePage() {
  const [cycle, setCycle] = useState<"termly" | "annual">("termly");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [orgType, setOrgType] = useState<"school" | "tertiary">("school");
  const [recommendedGateway, setRecommendedGateway] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState<string | null>(null);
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
        setTertiaryError("Not authenticated");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("users")
        .select("organization_id")
        .eq("id", user.id)
        .single();
      if (profileError || !profile?.organization_id) {
        setTertiaryError(profileError?.message ?? "Organization not found");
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
      const currency = billingEst?.currency ?? org?.tertiary_billing_currency ?? "NGN";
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
      setTertiaryError(err instanceof Error ? err.message : "Failed to load tertiary billing");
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
        throw new Error(err.error || "Failed to load quote");
      }
      const data = await res.json();
      setQuote(data.quote);
      setOrgType(data.org_type);
      setRecommendedGateway(data.recommended_gateway);

      if (data.org_type === "tertiary") {
        await loadTertiaryBilling();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  async function handlePay(gateway: "paystack" | "flutterwave" | "polar") {
    setPaying(gateway);
    setError(null);
    try {
      const res = await fetch("/api/billing/upgrade/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: cycle, preferredGateway: gateway }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create checkout");
      }
      const data = await res.json();
      window.location.href = data.checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setPaying(null);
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
          <span className="text-red-800">{error || "Could not load pricing"}</span>
        </div>
      </div>
    );
  }

  const termlyEquivalent = quote.subtotal_usd * 3;
  const annualSavings = termlyEquivalent * quote.annual_discount_pct;

  const gateways: GatewayOption[] = [];

  if (quote.local_amount && quote.local_currency === "NGN") {
    gateways.push({
      gateway: "paystack",
      label: "Paystack",
      description: "Nigerian cards, bank transfer, USSD. Lowest fees for NGN.",
      recommended: recommendedGateway === "paystack",
      amount_label: `₦${quote.local_amount.toLocaleString()}`,
      icon: "P",
    });
  }

  gateways.push({
    gateway: "polar",
    label: "Polar",
    description: "International cards, US dollar billing. Merchant of Record handles tax.",
    recommended: recommendedGateway === "polar",
    amount_label: `$${quote.total_usd.toFixed(2)}`,
    icon: "Po",
  });

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Upgrade Subscription</h1>
        <p className="text-gray-600 mt-1">
          Simple, transparent pricing. You only pay for active students.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />
          <span className="text-red-800 text-sm">{error}</span>
        </div>
      )}

      {/* Formula explainer */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-900">
            <p className="font-medium mb-1">How your price is calculated</p>
            <p className="font-mono text-xs bg-white rounded px-2 py-1 inline-block">
              MAX(${quote.minimum_usd.toFixed(2)} minimum, {quote.active_student_count} students × ${quote.rate_usd.toFixed(2)})
            </p>
            <p className="mt-2 text-xs">
              You can enrol students and set up your school freely. Payment is required only when you generate results.
            </p>
          </div>
        </div>
      </div>

      {/* Cycle toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => setCycle("termly")}
          className={`flex-1 px-4 py-3 rounded-lg font-medium transition ${
            cycle === "termly"
              ? "bg-blue-600 text-white shadow-md"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          <div>Termly</div>
          <div className="text-xs font-normal opacity-90">
            ${quote.subtotal_usd.toFixed(2)} per term
          </div>
        </button>
        <button
          onClick={() => setCycle("annual")}
          className={`flex-1 px-4 py-3 rounded-lg font-medium transition relative ${
            cycle === "annual"
              ? "bg-blue-600 text-white shadow-md"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          <span className="absolute -top-2 right-2 bg-green-500 text-white text-xs px-2 py-0.5 rounded-full">
            Save {Math.round(quote.annual_discount_pct * 100)}%
          </span>
          <div>Annual</div>
          <div className="text-xs font-normal opacity-90">
            ${(quote.subtotal_usd * 3 - annualSavings).toFixed(2)} per year
          </div>
        </button>
      </div>

      {/* Price breakdown */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Breakdown</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">
              {quote.active_student_count} active students × ${quote.rate_usd.toFixed(2)}
            </span>
            <span className="font-medium">
              ${(quote.active_student_count * quote.rate_usd).toFixed(2)}
            </span>
          </div>
          {quote.active_student_count * quote.rate_usd < quote.minimum_usd && (
            <div className="flex justify-between text-xs text-gray-500">
              <span>Minimum charge applied</span>
              <span>+${(quote.minimum_usd - quote.active_student_count * quote.rate_usd).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between border-t pt-2">
            <span className="text-gray-600">
              {cycle === "termly" ? "Termly" : "3 terms"} subtotal
            </span>
            <span className="font-medium">
              ${(quote.subtotal_usd * (cycle === "annual" ? 3 : 1)).toFixed(2)}
            </span>
          </div>
          {cycle === "annual" && (
            <div className="flex justify-between text-green-600">
              <span>Annual prepayment discount ({Math.round(quote.annual_discount_pct * 100)}%)</span>
              <span>-${annualSavings.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <span>Total USD</span>
            <span>${quote.total_usd.toFixed(2)}</span>
          </div>
          {quote.fx_rate && quote.local_amount && (
            <div className="flex justify-between text-blue-600 border-t pt-2">
              <span>
                Local amount ({quote.local_currency}) @ ₦{quote.fx_rate.toLocaleString()}/$
              </span>
              <span className="font-semibold">
                {quote.local_currency === "NGN" ? "₦" : ""}
                {quote.local_amount.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Payment options with recommendations */}
      <div className="space-y-3">
        <h2 className="font-semibold text-gray-900">Choose payment method</h2>

        {gateways.map((g) => (
          <button
            key={g.gateway}
            onClick={() => handlePay(g.gateway)}
            disabled={paying !== null}
            className={`w-full flex items-center justify-between p-4 border-2 rounded-lg transition disabled:opacity-50 ${
              g.recommended
                ? "border-green-400 bg-green-50 hover:border-green-600"
                : "border-gray-200 hover:border-blue-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm ${
                g.gateway === "paystack" ? "bg-blue-100 text-blue-600"
                : g.gateway === "flutterwave" ? "bg-orange-100 text-orange-600"
                : "bg-purple-100 text-purple-600"
              }`}>
                {g.icon}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">Pay with {g.label}</span>
                  {g.recommended && (
                    <span className="inline-flex items-center gap-1 bg-green-600 text-white text-xs px-2 py-0.5 rounded-full">
                      <Zap className="w-3 h-3" />
                      Recommended
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">{g.description}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-gray-900">{g.amount_label}</div>
              <div className="text-xs text-gray-500">
                {paying === g.gateway ? "Creating checkout..." : ""}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Trust indicators */}
      <div className="flex items-center justify-center gap-6 text-xs text-gray-500 pt-4 border-t">
        <div className="flex items-center gap-1">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          Secure checkout
        </div>
        <div className="flex items-center gap-1">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          FX rate locked for 24 hours
        </div>
        <div className="flex items-center gap-1">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          Cancel anytime
        </div>
      </div>
    </div>
  );
}
