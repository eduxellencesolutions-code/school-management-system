"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Row = {
  id: string; requested_name: string; classification: string; sample_message: string | null; status: string;
  cac_document_path: string | null; loa_document_path: string | null; rejection_reason: string | null;
  submitted_at: string | null; organizations: { name: string } | { name: string }[] | null;
};

const FILTERS = ["submitted", "under_review", "approved", "rejected", "suspended", "expired", "documents_pending"];

export default function SenderIdReviewPage() {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState("submitted");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: e } = await supabase.from("sender_id_requests").select("*, organizations(name)").eq("status", filter).order("submitted_at", { ascending: true });
    if (e) setError(e.message);
    setRows((data ?? []) as unknown as Row[]);
    setLoading(false);
  }, [supabase, filter]);

  useEffect(() => { load(); }, [load]);

  async function openDoc(path: string | null, download = false) {
    if (!path) return;
    const { data, error: e } = await supabase.storage.from("sender-id-docs").createSignedUrl(path, 300, download ? { download: true } : undefined);
    if (e || !data?.signedUrl) { setError(e?.message ?? "Could not open the file"); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function review(r: Row, status: string) {
    const reason = reasons[r.id] ?? "";
    if (["rejected", "suspended", "expired"].includes(status) && !reason.trim()) { setError("Write a reason first."); return; }
    setBusy(r.id + status); setError(null);
    const { error: e } = await supabase.rpc("sender_request_review", { p_id: r.id, p_status: status, p_reason: reason || null, p_notes: null });
    if (e) setError(e.message);
    setBusy(null);
    await load();
  }

  const orgName = (r: Row) => (Array.isArray(r.organizations) ? r.organizations[0]?.name : r.organizations?.name) ?? "Unknown school";

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Sender ID requests</h1>
        <p className="text-gray-600 mt-1">Review schools' documents, register approved names with Eudor, then mark them approved here. Approving makes the name available for sending.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={"px-3 py-1 rounded-full border text-sm " + (filter === f ? "bg-blue-600 text-white" : "bg-white text-gray-700")}>{f.replace("_", " ")}</button>
        ))}
      </div>
      {error && <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800">{error}</div>}
      {loading ? <Loader2 className="w-6 h-6 animate-spin text-gray-500" /> : rows.length === 0 ? <p className="text-sm text-gray-500">Nothing here.</p> : rows.map((r) => (
        <section key={r.id} className="bg-white border rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2">
            <div><h3 className="font-semibold text-gray-900">{r.requested_name}</h3><p className="text-sm text-gray-600">{orgName(r)} - {r.classification}</p></div>
            <p className="text-xs text-gray-500">{r.submitted_at ? "Submitted " + new Date(r.submitted_at).toLocaleString() : "Not submitted"}</p>
          </div>
          {r.sample_message && <p className="text-sm text-gray-700 bg-gray-50 border rounded p-2">{r.sample_message}</p>}
          <div className="flex gap-3 text-sm">
            <button onClick={() => openDoc(r.cac_document_path)} disabled={!r.cac_document_path} className="text-blue-700 underline disabled:text-gray-400">Open registration document</button>
            <button onClick={() => openDoc(r.cac_document_path, true)} disabled={!r.cac_document_path} className="text-gray-600 underline disabled:text-gray-400">Download</button>
            <button onClick={() => openDoc(r.loa_document_path)} disabled={!r.loa_document_path} className="text-blue-700 underline disabled:text-gray-400">Open Letter of Authorisation</button>
            <button onClick={() => openDoc(r.loa_document_path, true)} disabled={!r.loa_document_path} className="text-gray-600 underline disabled:text-gray-400">Download</button>
          </div>
          <input value={reasons[r.id] ?? ""} onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })} placeholder="Reason (needed to reject, suspend or expire)" className="w-full border rounded-md px-3 py-2 text-sm" />
          <div className="flex flex-wrap gap-2">
            {[["under_review", "Mark under review"], ["approved", "Approve"], ["rejected", "Reject"], ["suspended", "Suspend"], ["expired", "Mark expired"]].map(([s, label]) => (
              <button key={s} onClick={() => review(r, s)} disabled={busy === r.id + s || r.status === s} className="px-3 py-1.5 rounded-md border text-sm disabled:opacity-50">{busy === r.id + s ? "Saving..." : label}</button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}