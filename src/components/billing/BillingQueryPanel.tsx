"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Loader2, X } from "lucide-react";

interface Row { id: string; admission_number: string; first_name: string; last_name: string; class: string }
interface Attachment { i: number; name: string; size: number }
interface Dispute {
  id: string; reference_number: string; status: string; reason: string; disputed_count: number | null;
  resolution_note: string | null; credit_issued_usd: number | null; created_at: string;
  attachments: Attachment[];
  timeline: { actor_role: string; action: string; note: string | null; created_at: string }[];
}

export default function BillingQueryPanel() {
  const t = useTranslations("billQuery");
  const locale = useLocale();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState("");
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [count, setCount] = useState("");
  const [missing, setMissing] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});

  const statusLabel: Record<string, string> = {
    submitted: t("status.submitted"),
    under_review: t("status.underReview"),
    additional_info_required: t("status.moreInfo"),
    resolved: t("status.resolved"),
    rejected: t("status.rejected"),
    withdrawn: t("status.withdrawn"),
  };

  const load = useCallback(async () => {
    const res = await fetch("/api/billing/disputes");
    if (res.ok) setDisputes((await res.json()).disputes ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function openForm() {
    setOpen(true); setErr(null); setMsg(null);
    if (rows.length === 0) {
      const res = await fetch("/api/billing/students");
      if (res.ok) setRows((await res.json()).rows ?? []);
    }
  }

  async function submit() {
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/billing/disputes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, disputed_count: count, flagged_student_ids: [...flagged], missing_students_note: missing }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? data.error ?? t("errSubmit"));
      const failed: string[] = [];
      for (const f of files) {
        const fd = new FormData(); fd.append("file", f);
        const r = await fetch(`/api/billing/disputes/${data.dispute.id}/files`, { method: "POST", body: fd });
        if (!r.ok) failed.push(f.name);
      }
      setFiles([]);
      setMsg(
        failed.length
          ? t("submittedWithFailed", {
              ref: data.dispute.reference_number,
              failedCount: failed.length,
              failedList: failed.join(", "),
            })
          : t("submitted", { ref: data.dispute.reference_number }),
      );
      setReason(""); setCount(""); setMissing(""); setFlagged(new Set());
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : t("errSubmit")); }
    finally { setBusy(false); }
  }

  async function sendReply(id: string) {
    const res = await fetch(`/api/billing/disputes/${id}/reply`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note: reply[id] ?? "" }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error ?? t("errReply")); else { setReply({ ...reply, [id]: "" }); await load(); }
  }

  const shown = rows.filter((r) => `${r.admission_number} ${r.first_name} ${r.last_name}`.toLowerCase().includes(filter.toLowerCase())).slice(0, 100);

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-gray-900">{t("title")}</h2>
        <button onClick={openForm} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">
          {t("openQuery")}
        </button>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}

      {disputes.length === 0 ? <p className="text-sm text-gray-500">{t("empty")}</p> : (
        <div className="space-y-3">
          {disputes.map((d) => (
            <div key={d.id} className="border rounded-lg p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="font-medium">{d.reference_number}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100">{statusLabel[d.status] ?? d.status}</span>
              </div>
              <p className="text-gray-600">{d.reason}</p>
              {d.attachments?.length > 0 && (
                <div className="flex flex-wrap gap-3 text-xs">
                  {d.attachments.map((a) => (
                    <a key={a.i} href={`/api/billing/disputes/${d.id}/files?i=${a.i}`} className="text-blue-700 underline">
                      {a.name}
                    </a>
                  ))}
                </div>
              )}
              {d.resolution_note && <p className="text-green-700">{t("decision", { note: d.resolution_note })}</p>}
              {d.credit_issued_usd ? <p className="text-green-700">{t("creditRecorded", { amount: Number(d.credit_issued_usd).toFixed(2) })}</p> : null}
              <ul className="text-xs text-gray-500 list-disc list-inside">
                {d.timeline.map((item, i) => (
                  <li key={i}>
                    {new Date(item.created_at).toLocaleString(locale)} · {item.action.replace(/_/g, " ")}
                    {item.note ? `: ${item.note}` : ""}
                  </li>
                ))}
              </ul>
              {d.status === "additional_info_required" && (
                <div className="flex gap-2 pt-1">
                  <input
                    className="flex-1 border rounded px-2 py-1"
                    placeholder={t("replyPlaceholder")}
                    value={reply[d.id] ?? ""}
                    onChange={(e) => setReply({ ...reply, [d.id]: e.target.value })}
                  />
                  <button onClick={() => sendReply(d.id)} className="px-3 py-1 rounded bg-blue-600 text-white">{t("send")}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[85vh] overflow-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between">
              <h3 className="font-semibold">{t("openQuery")}</h3>
              <button onClick={() => setOpen(false)} aria-label={t("close")}><X className="w-5 h-5" /></button>
            </div>
            {msg && <p className="text-sm text-green-700">{msg}</p>}
            <label className="block text-sm">
              {t("reasonLabel")}
              <textarea className="w-full border rounded p-2 mt-1" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="block text-sm">
              {t("countLabel")}
              <input type="number" min={0} className="w-full border rounded p-2 mt-1" value={count} onChange={(e) => setCount(e.target.value)} />
            </label>
            <div className="text-sm">
              {t("flaggedLabel")}
              <input
                className="w-full border rounded p-2 mt-1"
                placeholder={t("searchPlaceholder")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <div className="max-h-40 overflow-auto border rounded mt-1">
                {shown.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 px-2 py-1 border-b text-xs">
                    <input
                      type="checkbox"
                      checked={flagged.has(r.id)}
                      onChange={() => {
                        const s = new Set(flagged);
                        s.has(r.id) ? s.delete(r.id) : s.add(r.id);
                        setFlagged(s);
                      }}
                    />
                    {r.first_name} {r.last_name} · {r.admission_number} · {r.class}
                  </label>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-1">{t("selectedCount", { count: flagged.size })}</p>
            </div>
            <label className="block text-sm">
              {t("missingLabel")}
              <textarea className="w-full border rounded p-2 mt-1" rows={2} value={missing} onChange={(e) => setMissing(e.target.value)} />
            </label>
            <label className="block text-sm">
              {t("filesLabel")}
              <input
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png"
                className="block mt-1"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))}
              />
            </label>
            <button
              onClick={submit}
              disabled={busy || reason.trim().length < 20}
              className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin inline" /> : t("submit")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
