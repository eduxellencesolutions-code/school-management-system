"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

type State =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "paid"; accessUntil: string | null }
  | { kind: "pending" }
  | { kind: "failed"; status: string };

export default function PaymentReturnBanner() {
  const t = useTranslations("payBanner");
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const invoice = p.get("invoice") || p.get("reference") || p.get("tx_ref");
    if (!invoice || !invoice.startsWith("SUB-")) return;

    let cancelled = false;
    let tries = 0;
    setState({ kind: "checking" });

    const tick = async () => {
      tries++;
      try {
        const res = await fetch(`/api/billing/invoice-status?invoice=${encodeURIComponent(invoice)}`);
        if (res.ok) {
          const d = await res.json();
          if (cancelled) return;
          if (d.billing_status === "paid") { setState({ kind: "paid", accessUntil: d.access_until ?? null }); return; }
          if (["failed", "cancelled", "refunded"].includes(d.billing_status)) { setState({ kind: "failed", status: d.billing_status }); return; }
        }
      } catch {}
      if (cancelled) return;
      if (tries >= 20) { setState({ kind: "pending" }); return; }
      setTimeout(tick, 3000);
    };
    tick();
    return () => { cancelled = true; };
  }, []);

  if (state.kind === "idle") return null;
  if (state.kind === "checking")
    return (
      <div className="flex items-center gap-2 p-4 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-800">
        <Loader2 className="w-4 h-4 animate-spin" /> {t("checking")}
      </div>
    );
  if (state.kind === "paid")
    return (
      <div className="flex items-center gap-2 p-4 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
        <CheckCircle2 className="w-4 h-4" />{" "}
        {state.accessUntil
          ? t("paidUntil", { date: new Date(state.accessUntil).toLocaleDateString(locale) })
          : t("paid")}
      </div>
    );
  if (state.kind === "failed")
    return (
      <div className="flex items-center gap-2 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
        <AlertCircle className="w-4 h-4" /> {t("failed", { status: state.status })}
      </div>
    );
  return (
    <div className="flex items-center gap-2 p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
      <AlertCircle className="w-4 h-4" /> {t("pending")}
    </div>
  );
}
