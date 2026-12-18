"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

interface Ev { actor_role: string; action: string; note: string | null; payload: any; created_at: string }
interface Attachment { i: number; name: string; size: number }
interface Dispute {
  id: string; reference_number: string; organization_name: string | null; status: string; reason: string;
  disputed_count: number | null; original_count: number | null; snapshot_total_usd: number | null;
  resolution_note: string | null; credit_issued_usd: number | null; created_at: string;
  attachments: Attachment[]; timeline: Ev[];
}

const ACTIONS: Record<string, { key: string; label: string }[]> = {
  submitted: [{ key: "start_review", label: "Start review" }, { key: "request_info", label: "Request information" }, { key: "resolve", label: "Resolve" }, { key: "reject", label: "Reject" }],
  under_review: [{ key: "request_info", label: "Request information" }, { key: "resolve", label: "Resolve" }, { key: "reject", label: "Reject" }],
  additional_info_required: [{ key: "start_review", label: "Resume review" }, { key: "reject", label: "Reject" }],
};
const LABEL: Record<string, string> = {
  submitted: "Submitted", under_review: "Under review", additional_info_required: "More information needed",
  resolved: "Resolved", rejected: "Rejected", withdrawn: "Withdrawn",
};

export default function BillingDisputesAdmin() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [reviewed, setReviewed] = useState("");
  const [credit, setCredit] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/billing/disputes${status ? `?status=${status}` : ""}`);
    const data = await res.json();
    if (!res.ok) setErr(data.error ?? "Could not load queries");
    else { setItems(data.disputes ?? []); setOpenCount(data.open_count ?? 0); setErr(null); }
    setLoading(false);
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const sel = items.find((d) => d.id === selId) ?? null;

  async function act(action: string) {
    if (!sel) return;
    setBusy(true); setErr(null);
    const res = await fetch(`/api/admin/billing/disputes/${sel.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note, reviewed_count: reviewed, credit_issued_usd: credit }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setErr(data.error ?? "Action failed"); return; }
    setNote(""); setReviewed(""); setCredit("");
    await load();
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Billing queries
          {openCount > 0 && <span className="ml-3 text-sm bg-red-600 text-white rounded-full px-2 py-0.5">{openCount} open</span>}
        </h1>
        <select className="border rounded px-2 py-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}
      {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            {items.length === 0 && <p className="text-sm text-gray-500">No billing queries.</p>}
            {items.map((d) => (
              <button key={d.id} onClick={() => setSelId(d.id)}
                className={`w-full text-left border rounded-lg p-3 text-sm ${selId === d.id ? "border-blue-500 bg-blue-50" : "border-gray-200"}`}>
                <div className="flex justify-between"><span className="font-medium">{d.reference_number}</span>
                  <span className="text-xs bg-gray-100 rounded-full px-2 py-0.5">{LABEL[d.status] ?? d.status}</span></div>
                <div className="text-gray-600">{d.organization_name ?? "Unknown school"}</div>
                <div className="text-xs text-gray-500">Original {d.original_count ?? "?"} · Disputed {d.disputed_count ?? "not stated"} · {new Date(d.created_at).toLocaleDateString()}</div>
              </button>
            ))}
          </div>

          {sel && (
            <div className="border rounded-lg p-4 text-sm space-y-3">
              <div className="font-semibold">{sel.reference_number} · {sel.organization_name}</div>
              <p className="text-gray-700">{sel.reason}</p>
              {sel.attachments?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-medium text-gray-600">Attachments</div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    {sel.attachments.map((a) => (
                      <a
                        key={a.i}
                        href={`/api/admin/billing/disputes/${sel.id}/file?i=${a.i}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-700 underline"
                      >
                        {a.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}
              <ul className="text-xs text-gray-600 space-y-1">
                {sel.timeline.map((e, i) => (
                  <li key={i}>
                    <span className="font-medium">{new Date(e.created_at).toLocaleString()} · {e.actor_role} · {e.action.replace(/_/g, " ")}</span>
                    {e.note ? `: ${e.note}` : ""}
                    {e.action === "submitted" && e.payload?.flagged_students?.length > 0 && (
                      <div>Flagged: {e.payload.flagged_students.map((s: any) => `${s.name} (${s.admission_number ?? "no adm. no."})`).join(", ")}</div>
                    )}
                    {e.action === "submitted" && e.payload?.missing_students_note && <div>Missing students: {e.payload.missing_students_note}</div>}
                    {e.payload?.reviewed_count != null && <div>Reviewed count: {e.payload.reviewed_count}</div>}
                    {e.payload?.credit_issued_usd != null && <div>Credit recorded: ${e.payload.credit_issued_usd}</div>}
                  </li>
                ))}
              </ul>
              {ACTIONS[sel.status] && (
                <div className="space-y-2 border-t pt-3">
                  <textarea className="w-full border rounded p-2" rows={3} placeholder="Explanation sent to the school (required for request / resolve / reject)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex gap-2">
                    <input className="border rounded p-2 w-1/2" type="number" min={0} placeholder="Reviewed count (resolve)" value={reviewed} onChange={(e) => setReviewed(e.target.value)} />
                    <input className="border rounded p-2 w-1/2" type="number" min={0} step="0.01" placeholder="Credit in USD (optional)" value={credit} onChange={(e) => setCredit(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ACTIONS[sel.status].map((a) => (
                      <button key={a.key} disabled={busy} onClick={() => act(a.key)} className="px-3 py-1.5 rounded bg-blue-600 text-white disabled:opacity-50">{a.label}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
