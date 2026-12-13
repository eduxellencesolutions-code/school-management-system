"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, CheckCircle2, Info, Download, Users, X } from "lucide-react";
import { EXCLUDED_LABELS, ISSUE_LABELS } from "@/lib/billing/labels";
import BillingQueryPanel from "@/components/billing/BillingQueryPanel";
import PaymentReturnBanner from "@/components/billing/PaymentReturnBanner";

type Cycle = "termly" | "annual";
type Gateway = "paystack" | "flutterwave" | "polar";

interface Quote {
  active_student_count: number; market_tier: string; rate_usd: number; minimum_usd: number;
  subtotal_usd: number; annual_discount_pct: number; discount_usd: number; total_usd: number;
  billing_cycle: Cycle; fx_rate: number | null; fx_source: string | null;
  fx_source_timestamp: string | null; fx_retrieved_at: string | null; fx_adjustment_pct: number;
  local_currency: string; local_amount: number | null;
}
interface Summary {
  total_records: number; billable_count: number; excluded: Record<string, number>;
  blocking: any[]; warnings: any[]; can_quote: boolean;
}
interface StudentRow { admission_number: string; first_name: string; last_name: string; class: string }

const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency: cur, maximumFractionDigits: 2 }).format(n);

export default function K12BillingPanel() {
  const [cycle, setCycle] = useState<Cycle>("termly");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [founding, setFounding] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [ttl, setTtl] = useState(24);
  const [recommended, setRecommended] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<Gateway | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [rows, setRows] = useState<StudentRow[]>([]);

  const loadQuote = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/upgrade/quote", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: cycle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? data.error ?? "Failed to load quote");
      setQuote(data.quote);
      setFounding(Boolean(data.founding_token));
      setSummary(data.summary ?? null);
      setTtl(data.invoice_ttl_hours ?? 24);
      setRecommended(data.recommended_gateway ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  useEffect(() => { loadQuote(); }, [loadQuote]);

  async function openList() {
    setListOpen(true);
    setListLoading(true);
    try {
      const res = await fetch("/api/billing/students");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not load students");
      setRows(data.rows ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load students");
    } finally {
      setListLoading(false);
    }
  }

  async function pay(gateway: Gateway) {
    setPaying(gateway);
    setError(null);
    try {
      const res = await fetch("/api/billing/upgrade/initiate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: cycle, preferredGateway: gateway }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? data.error ?? "Failed to create checkout");
      window.location.href = data.checkout_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
      setPaying(null);
    }
  }

  if (loading && !quote) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-gray-500" /></div>;
  }
  if (!quote) {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
        <AlertCircle className="w-5 h-5 inline mr-2" />{error ?? "Could not load pricing"}
      </div>
    );
  }

  const cur = quote.local_currency;
  const termlyAmount = quote.subtotal_usd;
  const gross = quote.subtotal_usd * (cycle === "annual" ? 3 : 1);
  const canPay = (summary?.can_quote ?? true) && quote.local_amount != null && paying === null;

  const gateways: { id: Gateway; label: string; description: string; amount: string }[] = [];
  if (cur === "NGN" && quote.local_amount) {
    gateways.push({ id: "paystack", label: "Paystack", description: "Nigerian cards, bank transfer and USSD.", amount: fmt(quote.local_amount, "NGN") });
  }
  if (quote.local_amount) {
    gateways.push({ id: "flutterwave", label: "Flutterwave", description: "Cards, bank transfer and mobile money where supported.", amount: fmt(quote.local_amount, cur) });
  }
  gateways.push({ id: "polar", label: "Polar", description: "International cards, billed in US dollars.", amount: fmt(quote.total_usd, "USD") });

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <PaymentReturnBanner />
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Subscription & Billing</h1>
        <p className="text-gray-600 mt-1">You pay only for active students. Payment is required only when you generate results.</p>
      </div>

      {founding && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-900">
          Founding 500 offer: you pay a ₦2,000 token for the current term. From the next term you pay by active students.
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 inline mr-2" />{error}
        </div>
      )}

      <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-3">
        <h2 className="font-semibold text-gray-900">Your students</h2>
        <button onClick={openList} className="text-left">
          <span className="text-3xl font-bold text-blue-700 underline decoration-dotted">{quote.active_student_count}</span>
          <span className="ml-2 text-sm text-gray-600">active students counted for billing (click to see who)</span>
        </button>
        {summary && (
          <p className="text-sm text-gray-600">
            {summary.total_records} total records. Not counted:{" "}
            {Object.keys(summary.excluded ?? {}).length === 0
              ? "none"
              : Object.entries(summary.excluded).map(([k, v]) => `${EXCLUDED_LABELS[k] ?? k.replace(/_/g, " ")} (${v})`).join(", ")}.
          </p>
        )}
        {summary?.blocking?.map((b, i) => (
          <div key={i} className="text-sm text-red-700">
            <AlertCircle className="w-4 h-4 inline mr-1" />
            Fix before paying: {b.count ?? b.groups?.length} {ISSUE_LABELS[b.code] ?? b.code}.{" "}
            <Link href="/students" className="underline">Review students</Link>
          </div>
        ))}
        {summary?.warnings?.map((w, i) => (
          <div key={i} className="text-xs text-amber-700">Note: {w.count} {ISSUE_LABELS[w.code] ?? w.code}.</div>
        ))}
        <div className="flex gap-3 pt-1">
          <a href="/api/billing/students?format=csv" className="inline-flex items-center gap-1 text-sm text-blue-700 underline">
            <Download className="w-4 h-4" /> Download list (CSV)
          </a>
          <button onClick={openList} className="inline-flex items-center gap-1 text-sm text-blue-700 underline">
            <Users className="w-4 h-4" /> View list
          </button>
        </div>
      </section>

      <BillingQueryPanel />

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">
        <Info className="w-5 h-5 text-blue-600 inline mr-2" />
        Price = the larger of the ${quote.minimum_usd.toFixed(2)} minimum and {quote.active_student_count} students × ${quote.rate_usd.toFixed(2)}.
      </div>

      <div className="flex gap-2">
        {(["termly", "annual"] as Cycle[]).map((c) => (
          <button key={c} onClick={() => setCycle(c)}
            className={`flex-1 px-4 py-3 rounded-lg font-medium ${cycle === c ? "bg-blue-600 text-white shadow-md" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            <div>{c === "termly" ? "Termly" : `Annual (save ${Math.round(quote.annual_discount_pct * 100)}%)`}</div>
            <div className="text-xs font-normal opacity-90">
              {c === "termly" ? `$${termlyAmount.toFixed(2)} per term` : `3 terms, ${Math.round(quote.annual_discount_pct * 100)}% off`}
            </div>
          </button>
        ))}
      </div>

      <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-2 text-sm">
        <h2 className="font-semibold text-gray-900 mb-2">Breakdown</h2>
        <div className="flex justify-between"><span className="text-gray-600">{quote.active_student_count} students × ${quote.rate_usd.toFixed(2)}</span><span>${(quote.active_student_count * quote.rate_usd).toFixed(2)}</span></div>
        <div className="flex justify-between"><span className="text-gray-600">Minimum charge</span><span>${quote.minimum_usd.toFixed(2)}</span></div>
        <div className="flex justify-between border-t pt-2"><span className="text-gray-600">{cycle === "annual" ? "3-term subtotal" : "Termly subtotal"}</span><span>${gross.toFixed(2)}</span></div>
        {quote.discount_usd > 0 && (
          <div className="flex justify-between text-green-600">
            <span>{founding ? "Founding 500 first-term offer" : "Annual prepayment discount"}</span>
            <span>-${quote.discount_usd.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-2 text-base font-semibold"><span>Total (USD)</span><span>${quote.total_usd.toFixed(2)}</span></div>
        {quote.fx_rate && quote.local_amount && (
          <div className="border-t pt-2 space-y-1">
            <div className="flex justify-between text-blue-700 font-semibold"><span>Amount payable ({cur})</span><span>{fmt(quote.local_amount, cur)}</span></div>
            <div className="text-xs text-gray-500">
              Exchange rate: 1 USD = {quote.fx_rate.toLocaleString()} {cur}
              {quote.fx_adjustment_pct > 0 ? ` (includes ${(quote.fx_adjustment_pct * 100).toFixed(2)}% adjustment)` : ""}
              {quote.fx_source ? ` · Source: ${quote.fx_source}` : ""}
              {quote.fx_retrieved_at ? ` · Retrieved: ${new Date(quote.fx_retrieved_at).toLocaleString()}` : ""}
            </div>
            <div className="text-xs text-gray-500">When you confirm checkout, this amount is locked for {ttl} hours. After that a new invoice is generated at the then-current rate.</div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-gray-900">Choose payment method</h2>
        {gateways.map((g) => (
          <button key={g.id} onClick={() => pay(g.id)} disabled={!canPay}
            className={`w-full flex items-center justify-between p-4 border-2 rounded-lg disabled:opacity-50 ${recommended === g.id ? "border-green-400 bg-green-50" : "border-gray-200 hover:border-blue-500"}`}>
            <div className="text-left">
              <div className="font-medium text-gray-900">Pay with {g.label}{recommended === g.id ? " (recommended)" : ""}</div>
              <div className="text-xs text-gray-500">{g.description}</div>
            </div>
            <div className="text-right font-semibold text-gray-900">
              {g.amount}
              <div className="text-xs font-normal text-gray-500">{paying === g.id ? "Creating checkout..." : ""}</div>
            </div>
          </button>
        ))}
      </section>

      <div className="flex items-center justify-center gap-6 text-xs text-gray-500 pt-4 border-t">
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />Secure checkout</span>
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />Price locked for {ttl} hours at checkout</span>
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />No automatic renewals</span>
      </div>

      {listOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setListOpen(false)}>
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-semibold">Students counted for billing ({rows.length || quote.active_student_count})</h3>
              <button onClick={() => setListOpen(false)} aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            <div className="overflow-auto p-4">
              {listLoading ? <Loader2 className="w-6 h-6 animate-spin mx-auto" /> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-gray-500"><th className="py-1">Admission no.</th><th>Name</th><th>Class</th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t"><td className="py-1">{r.admission_number}</td><td>{r.first_name} {r.last_name}</td><td>{r.class}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
