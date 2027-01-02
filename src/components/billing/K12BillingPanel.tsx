"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { Loader2, AlertCircle, CheckCircle2, Info, Download, Users, X } from "lucide-react";
import { labelText } from "@/lib/billing/labelText";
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

const fmt = (n: number, cur: string, locale?: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: cur, maximumFractionDigits: 2 }).format(n);

export default function K12BillingPanel() {
  const t = useTranslations("k12Bill");
  const tl = useTranslations("billLabels");
  const locale = useLocale();
  const [cycle, setCycle] = useState<Cycle>("termly");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [founding, setFounding] = useState(false);
  const [paidAccess, setPaidAccess] = useState<{ paid_at: string | null; access_until: string | null } | null>(null);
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
      if (!res.ok) throw new Error(data.detail ?? data.error ?? t("errLoadQuote"));
      setQuote(data.quote);
      setFounding(Boolean(data.founding_token));
      setSummary(data.summary ?? null);
      setTtl(data.invoice_ttl_hours ?? 24);
      setRecommended(data.recommended_gateway ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errUnknown"));
    } finally {
      setLoading(false);
    }
  }, [cycle, t]);

  useEffect(() => { loadQuote(); }, [loadQuote]);

  const checkPaid = useCallback(async () => {
    try {
      const res = await fetch("/api/billing/payment-state", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setPaidAccess(d.paid_access ?? null);
    } catch {}
  }, []);

  useEffect(() => {
    checkPaid();
    if (paidAccess) return;
    const id = setInterval(checkPaid, 15000);
    return () => clearInterval(id);
  }, [checkPaid, paidAccess]);

  async function openList() {
    setListOpen(true);
    setListLoading(true);
    try {
      const res = await fetch("/api/billing/students");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? t("errLoadStudents"));
      setRows(data.rows ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errLoadStudents"));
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
      if (!res.ok) throw new Error(data.detail ?? data.error ?? t("errCheckout"));
      window.location.href = data.checkout_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errUnknown"));
      setPaying(null);
    }
  }

  if (loading && !quote) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-gray-500" /></div>;
  }
  if (!quote) {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
        <AlertCircle className="w-5 h-5 inline mr-2" />{error ?? t("errNoPricing")}
      </div>
    );
  }

  const cur = quote.local_currency;
  const termlyAmount = quote.subtotal_usd;
  const gross = quote.subtotal_usd * (cycle === "annual" ? 3 : 1);
  const canPay = (summary?.can_quote ?? true) && quote.local_amount != null && paying === null;

  const gateways: { id: Gateway; label: string; description: string; amount: string }[] = [];
  if (cur === "NGN" && quote.local_amount) {
    gateways.push({ id: "paystack", label: t("gw.paystack.name"), description: t("gw.paystack.desc"), amount: fmt(quote.local_amount, "NGN", locale) });
  }
  if (quote.local_amount) {
    gateways.push({ id: "flutterwave", label: t("gw.flutterwave.name"), description: t("gw.flutterwave.desc"), amount: fmt(quote.local_amount, cur, locale) });
  }
  gateways.push({ id: "polar", label: t("gw.polar.name"), description: t("gw.polar.desc"), amount: fmt(quote.total_usd, "USD", locale) });

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <PaymentReturnBanner />
      {paidAccess && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p className="font-semibold">{t("paidTitle")}</p>
          <p className="mt-1">
            {paidAccess.access_until
              ? t("paidUntilDate", { date: new Date(paidAccess.access_until).toLocaleDateString(locale) })
              : t("paidGenerate")}
          </p>
        </div>
      )}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t("title")}</h1>
        <p className="text-gray-600 mt-1">{t("sub")}</p>
      </div>

      {founding && !paidAccess && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-900">
          {t("foundingBanner", { tokenAmount: fmt(2000, "NGN", locale) })}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 inline mr-2" />{error}
        </div>
      )}

      <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-3">
        <h2 className="font-semibold text-gray-900">{t("studentsHeading")}</h2>
        <button onClick={openList} className="text-left">
          <span className="text-3xl font-bold text-blue-700 underline decoration-dotted">{quote.active_student_count.toLocaleString(locale)}</span>
          <span className="ml-2 text-sm text-gray-600">{t("activeStudentsLabel")}</span>
        </button>
        {summary && (
          <p className="text-sm text-gray-600">
            {t("totalRecords", { count: summary.total_records.toLocaleString(locale) })}{" "}
            {Object.keys(summary.excluded ?? {}).length === 0
              ? t("excludedNone")
              : t("excludedList", {
                  items: Object.entries(summary.excluded)
                    .map(([k, v]) => `${labelText(tl, "excluded", k)} (${v})`)
                    .join(", "),
                })}
          </p>
        )}
        {summary?.blocking?.map((b, i) => (
          <div key={i} className="text-sm text-red-700">
            <AlertCircle className="w-4 h-4 inline mr-1" />
            {t("blockingIssue", {
              count: b.count ?? b.groups?.length ?? 0,
              issue: labelText(tl, "issue", b.code),
            })}{" "}
            <Link href="/students" className="underline">{t("reviewStudents")}</Link>
          </div>
        ))}
        {summary?.warnings?.map((w, i) => (
          <div key={i} className="text-xs text-amber-700">
            {t("warningIssue", { count: w.count ?? 0, issue: labelText(tl, "issue", w.code) })}
          </div>
        ))}
        <div className="flex gap-3 pt-1">
          <a href="/api/billing/students?format=csv" className="inline-flex items-center gap-1 text-sm text-blue-700 underline">
            <Download className="w-4 h-4" /> {t("downloadCsv")}
          </a>
          <button onClick={openList} className="inline-flex items-center gap-1 text-sm text-blue-700 underline">
            <Users className="w-4 h-4" /> {t("viewList")}
          </button>
        </div>
      </section>

      <BillingQueryPanel />

      {!paidAccess && (
        <>
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">
        <Info className="w-5 h-5 text-blue-600 inline mr-2" />
        {t("formulaNote", {
          min: quote.minimum_usd.toFixed(2),
          count: quote.active_student_count,
          rate: quote.rate_usd.toFixed(2),
        })}
      </div>

      <div className="flex gap-2">
        {(["termly", "annual"] as Cycle[]).map((c) => (
          <button key={c} onClick={() => setCycle(c)}
            className={`flex-1 px-4 py-3 rounded-lg font-medium ${cycle === c ? "bg-blue-600 text-white shadow-md" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            <div>{c === "termly" ? t("cycleTermly") : t("cycleAnnual", { pct: Math.round(quote.annual_discount_pct * 100) })}</div>
            <div className="text-xs font-normal opacity-90">
              {c === "termly"
                ? t("perTermUsd", { amount: termlyAmount.toFixed(2) })
                : t("threeTermsOff", { pct: Math.round(quote.annual_discount_pct * 100) })}
            </div>
          </button>
        ))}
      </div>

      <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-2 text-sm">
        <h2 className="font-semibold text-gray-900 mb-2">{t("breakdownHeading")}</h2>
        <div className="flex justify-between">
          <span className="text-gray-600">{t("lineStudentsRate", { count: quote.active_student_count, rate: quote.rate_usd.toFixed(2) })}</span>
          <span>${(quote.active_student_count * quote.rate_usd).toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">{t("lineMinimum")}</span>
          <span>${quote.minimum_usd.toFixed(2)}</span>
        </div>
        <div className="flex justify-between border-t pt-2">
          <span className="text-gray-600">{cycle === "annual" ? t("subtotalAnnual") : t("subtotalTermly")}</span>
          <span>${gross.toFixed(2)}</span>
        </div>
        {quote.discount_usd > 0 && (
          <div className="flex justify-between text-green-600">
            <span>{founding ? t("discountFounding") : t("discountAnnual")}</span>
            <span>-${quote.discount_usd.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-2 text-base font-semibold">
          <span>{t("totalUsd")}</span>
          <span>${quote.total_usd.toFixed(2)}</span>
        </div>
        {quote.fx_rate && quote.local_amount && (
          <div className="border-t pt-2 space-y-1">
            <div className="flex justify-between text-blue-700 font-semibold">
              <span>{t("amountPayable", { cur })}</span>
              <span>{fmt(quote.local_amount, cur, locale)}</span>
            </div>
            <div className="text-xs text-gray-500">
              {t("fxRate", { rate: quote.fx_rate.toLocaleString(locale), cur })}
              {quote.fx_adjustment_pct > 0 ? ` ${t("fxAdj", { pct: (quote.fx_adjustment_pct * 100).toFixed(2) })}` : ""}
              {quote.fx_source ? ` \u00b7 ${t("fxSource", { source: quote.fx_source })}` : ""}
              {quote.fx_retrieved_at ? ` \u00b7 ${t("fxRetrieved", { time: new Date(quote.fx_retrieved_at).toLocaleString(locale) })}` : ""}
            </div>
            <div className="text-xs text-gray-500">{t("lockNote", { ttl })}</div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-gray-900">{t("chooseMethod")}</h2>
        {gateways.map((g) => (
          <button key={g.id} onClick={() => pay(g.id)} disabled={!canPay}
            className={`w-full flex items-center justify-between p-4 border-2 rounded-lg disabled:opacity-50 ${recommended === g.id ? "border-green-400 bg-green-50" : "border-gray-200 hover:border-blue-500"}`}>
            <div className="text-left">
              <div className="font-medium text-gray-900">
                {t("payWith", { provider: g.label })}
                {recommended === g.id ? ` ${t("recommended")}` : ""}
              </div>
              <div className="text-xs text-gray-500">{g.description}</div>
            </div>
            <div className="text-right font-semibold text-gray-900">
              {g.amount}
              <div className="text-xs font-normal text-gray-500">{paying === g.id ? t("creatingCheckout") : ""}</div>
            </div>
          </button>
        ))}
      </section>

      <div className="flex items-center justify-center gap-6 text-xs text-gray-500 pt-4 border-t">
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />{t("trustSecure")}</span>
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />{t("trustLocked", { ttl })}</span>
        <span><CheckCircle2 className="w-4 h-4 text-green-600 inline mr-1" />{t("trustNoAutoRenew")}</span>
      </div>
        </>
      )}

      {listOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setListOpen(false)}>
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-semibold">
                {t("modalTitle", { count: rows.length || quote.active_student_count })}
              </h3>
              <button onClick={() => setListOpen(false)} aria-label={t("closeModal")}><X className="w-5 h-5" /></button>
            </div>
            <div className="overflow-auto p-4">
              {listLoading ? <Loader2 className="w-6 h-6 animate-spin mx-auto" /> : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1">{t("colAdmNo")}</th>
                      <th>{t("colName")}</th>
                      <th>{t("colClass")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="border-t">
                        <td className="py-1">{r.admission_number}</td>
                        <td>{r.first_name} {r.last_name}</td>
                        <td>{r.class}</td>
                      </tr>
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
