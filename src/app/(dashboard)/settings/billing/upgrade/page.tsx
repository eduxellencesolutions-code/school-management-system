"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle2, Info } from "lucide-react";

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

export default function UpgradePage() {
  const router = useRouter();
  const [cycle, setCycle] = useState<"termly" | "annual">("termly");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState<"paystack" | "flutterwave" | "polar" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadQuote();
  }, [cycle]);

  async function loadQuote() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/k12/quote", {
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
      const res = await fetch("/api/billing/k12/initiate", {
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

  if (!quote) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />
          <span className="text-red-800">
            {error || "Could not load pricing"}
          </span>
        </div>
      </div>
    );
  }

  const termlyEquivalent = quote.subtotal_usd * 3;
  const annualSavings = termlyEquivalent * quote.annual_discount_pct;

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
              Your market tier: <strong className="capitalize">{quote.market_tier.replace(/_/g, " ")}</strong>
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

      {/* Payment options */}
      <div className="space-y-3">
        <h2 className="font-semibold text-gray-900">Choose payment method</h2>

        {/* Paystack (local currency) */}
        {quote.local_amount && quote.local_currency === "NGN" && (
          <button
            onClick={() => handlePay("paystack")}
            disabled={paying !== null}
            className="w-full flex items-center justify-between p-4 border-2 border-gray-200 hover:border-blue-500 rounded-lg transition disabled:opacity-50"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <span className="text-blue-600 font-bold text-sm">P</span>
              </div>
              <div className="text-left">
                <div className="font-medium text-gray-900">Pay with Paystack</div>
                <div className="text-xs text-gray-500">
                  Nigerian cards, bank transfer, USSD
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-gray-900">
                ₦{quote.local_amount.toLocaleString()}
              </div>
              <div className="text-xs text-gray-500">
                {paying === "paystack" ? "Creating checkout..." : "Local payment"}
              </div>
            </div>
          </button>
        )}

        {/* Polar (USD — Merchant of Record) */}
        <button
          onClick={() => handlePay("polar")}
          disabled={paying !== null}
          className="w-full flex items-center justify-between p-4 border-2 border-gray-200 hover:border-purple-500 rounded-lg transition disabled:opacity-50"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
              <span className="text-purple-600 font-bold text-sm">Po</span>
            </div>
            <div className="text-left">
              <div className="font-medium text-gray-900">Pay with Polar</div>
              <div className="text-xs text-gray-500">
                International cards, US dollar billing
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-semibold text-gray-900">
              ${quote.total_usd.toFixed(2)}
            </div>
            <div className="text-xs text-gray-500">
              {paying === "polar" ? "Creating checkout..." : "USD payment"}
            </div>
          </div>
        </button>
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