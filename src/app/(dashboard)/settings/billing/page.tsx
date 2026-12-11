// src/app/(dashboard)/settings/billing/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2, ChevronDown, ChevronUp, AlertCircle, CheckCircle2 } from "lucide-react";

interface QuoteData {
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
  fx_retrieved_at: string | null;
  local_currency: string;
  local_amount: number | null;
}

interface StudentsData {
  total_billable: number;
  excluded_breakdown: Record<string, number>;
  students: Array<{
    id: string;
    full_name: string;
    admission_number: string | null;
    group_name: string;
    is_active: boolean;
  }>;
}

export default function BillingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [cycle, setCycle] = useState<"termly" | "annual">("termly");
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [students, setStudents] = useState<StudentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [showDrilldown, setShowDrilldown] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadQuote();
  }, [cycle]);

  async function getAuthToken(): Promise<string> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      router.push("/login");
      throw new Error("Not authenticated");
    }
    return session.access_token;
  }

  async function loadQuote() {
    setLoading(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/billing/k12/quote", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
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

  async function loadStudents() {
    if (students) {
      setShowDrilldown(!showDrilldown);
      return;
    }
    setLoadingStudents(true);
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/billing/k12/active-students", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load students");
      }
      const data = await res.json();
      setStudents(data);
      setShowDrilldown(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoadingStudents(false);
    }
  }

  async function handlePay() {
    setPaying(true);
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/billing/k12/initiate", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ billingCycle: cycle }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create checkout");
      }
      const data = await res.json();
      // Redirect to the gateway checkout URL
      window.location.href = data.checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setPaying(false);
    }
  }

  function downloadStudentList() {
    if (!students) return;
    const rows = [
      ["Student ID", "Full Name", "Admission Number", "Class", "Active"],
      ...students.students.map((s) => [
        s.id,
        s.full_name,
        s.admission_number ?? "",
        s.group_name,
        s.is_active ? "Yes" : "No",
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `active-students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Could not load billing data</p>
            <p className="text-red-600 text-sm mt-1">{error || "Unknown error"}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Subscription & Billing</h1>
        <p className="text-gray-600 mt-1">
          Transparent pricing based on your active student count.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800 text-sm">{error}</p>
        </div>
      )}

      {/* Billing cycle toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => setCycle("termly")}
          className={`px-4 py-2 rounded-lg font-medium transition ${
            cycle === "termly"
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Termly
        </button>
        <button
          onClick={() => setCycle("annual")}
          className={`px-4 py-2 rounded-lg font-medium transition ${
            cycle === "annual"
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          Annual (10% off)
        </button>
      </div>

      {/* Active students card */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500 uppercase tracking-wide">
              Active Students
            </p>
            <p className="text-4xl font-bold text-gray-900 mt-2">
              {quote.active_student_count}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              Billable students this {cycle === "termly" ? "term" : "year"}
            </p>
          </div>
          <button
            onClick={loadStudents}
            disabled={loadingStudents}
            className="flex items-center gap-2 px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition"
          >
            {loadingStudents ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : showDrilldown ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            {showDrilldown ? "Hide list" : "View exact list"}
          </button>
        </div>

        {showDrilldown && students && (
          <div className="mt-6 border-t pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">
                Students included in billing
              </h3>
              <button
                onClick={downloadStudentList}
                className="text-sm text-blue-600 hover:underline"
              >
                Download CSV
              </button>
            </div>
            {students.students.length === 0 ? (
              <p className="text-sm text-gray-500 py-4">
                No active students yet. Add learners to your school to see them here.
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto border rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium text-gray-700">Name</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-700">Adm. No.</th>
                      <th className="text-left px-3 py-2 font-medium text-gray-700">Class</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.students.map((s) => (
                      <tr key={s.id} className="border-t border-gray-100">
                        <td className="px-3 py-2">{s.full_name}</td>
                        <td className="px-3 py-2 text-gray-600">
                          {s.admission_number ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-gray-600">{s.group_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {Object.keys(students.excluded_breakdown).length > 0 && (
              <div className="mt-4 bg-gray-50 rounded-lg p-3">
                <p className="text-xs font-medium text-gray-600 uppercase mb-1">
                  Excluded from billing
                </p>
                <ul className="text-sm text-gray-700 space-y-1">
                  {Object.entries(students.excluded_breakdown).map(([k, v]) => (
                    <li key={k}>
                      <span className="capitalize">{k.replace(/_/g, " ")}</span>: {v}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pricing breakdown */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Pricing Breakdown</h2>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              Market tier
            </span>
            <span className="font-medium capitalize">
              {quote.market_tier.replace(/_/g, " ")}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              Rate per active student
            </span>
            <span className="font-medium">${quote.rate_usd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              {quote.active_student_count} students × ${quote.rate_usd.toFixed(2)}
            </span>
            <span className="font-medium">
              ${(quote.active_student_count * quote.rate_usd).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Minimum charge</span>
            <span className="font-medium">${quote.minimum_usd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm border-t pt-3">
            <span className="text-gray-800 font-medium">Termly subtotal (USD)</span>
            <span className="font-semibold">${quote.subtotal_usd.toFixed(2)}</span>
          </div>
          {cycle === "annual" && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">
                Annual prepayment ({Math.round(quote.annual_discount_pct * 100)}% discount)
              </span>
              <span className="font-medium text-green-600">
                −${quote.discount_usd.toFixed(2)}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t pt-3">
            <span className="text-gray-900 font-semibold">
              Total USD
            </span>
            <span className="text-xl font-bold">${quote.total_usd.toFixed(2)}</span>
          </div>
          {quote.fx_rate && quote.local_amount && (
            <>
              <div className="flex justify-between text-sm text-gray-600 border-t pt-3">
                <span>FX rate (USD → {quote.local_currency})</span>
                <span>
                  ₦{quote.fx_rate.toLocaleString()} / $1
                  {quote.fx_source && ` (${quote.fx_source})`}
                </span>
              </div>
              <div className="flex justify-between border-t pt-3">
                <span className="text-gray-900 font-semibold">
                  Amount payable
                </span>
                <span className="text-2xl font-bold text-gray-900">
                  {quote.local_currency === "NGN" ? "₦" : ""}
                  {quote.local_amount.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Pay Now button */}
      <div className="flex gap-3">
        <button
          onClick={handlePay}
          disabled={paying}
          className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-3 px-6 rounded-lg flex items-center justify-center gap-2 transition"
        >
          {paying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Creating checkout...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              Pay Now
            </>
          )}
        </button>
      </div>

      {/* Query dispute */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <p className="text-amber-800 text-sm">
          Believe your student count is incorrect?{" "}
          <button
            onClick={() => router.push("/settings/billing/dispute")}
            className="font-medium underline hover:no-underline"
          >
            Query My Student Count / Billing
          </button>
        </p>
      </div>
    </div>
  );
}