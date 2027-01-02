"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTranslations as useTx } from 'next-intl'

type Req = {
  id: string; requested_name: string; classification: string; sample_message: string | null; status: string;
  cac_document_path: string | null; loa_document_path: string | null; rejection_reason: string | null;
  submitted_at: string | null; created_at: string;
};

const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({
  documents_pending: tx('documentsPending'), submitted: tx('submitted'), under_review: tx('underReview'), approved: tx('approved'),
  rejected: tx('rejected'), suspended: tx('suspended'), expired: tx('expiredRenewalNeeded'),
});
const TONE: Record<string, string> = {
  approved: "bg-green-50 text-green-800 border-green-200", rejected: "bg-red-50 text-red-800 border-red-200",
  suspended: "bg-red-50 text-red-800 border-red-200", expired: "bg-amber-50 text-amber-900 border-amber-200",
  documents_pending: "bg-gray-50 text-gray-800 border-gray-200",
};
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["application/pdf", "image/jpeg", "image/png"];

export default function SenderIdsPage() {
  const tx = useTx('auto.dashboardSettingsSenderIdsPage')
  const LABEL = buildLABEL(tx)
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [rows, setRows] = useState<Req[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [classification, setClassification] = useState("transactional");
  const [sample, setSample] = useState("");

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (auth.user) {
      const { data: p } = await supabase.from("users").select("organization_id").eq("id", auth.user.id).maybeSingle();
      setOrgId(p?.organization_id ?? null);
    }
    const { data, error: e } = await supabase.from("sender_id_requests").select("*").order("created_at", { ascending: false });
    if (e) setError(e.message);
    setRows((data ?? []) as Req[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { load(); }, [load]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key); setError(null);
    try { await fn(); await load(); } catch (e: any) { setError(e?.message ?? String(e)); } finally { setBusy(null); }
  }

  const validName = /^[A-Za-z0-9]{3,11}$/.test(name.trim());

  function create() {
    return run("create", async () => {
      if (!validName) throw new Error("Use 3 to 11 letters or numbers, with no spaces or symbols.");
      const { error: e } = await supabase.rpc("sender_request_create", { p_name: name.trim(), p_classification: classification, p_sample: sample });
      if (e) throw e;
      setName(""); setSample("");
    });
  }

  function upload(r: Req, kind: "cac" | "loa", file: File | undefined) {
    if (!file || !orgId) return;
    return run(r.id + kind, async () => {
      if (!TYPES.includes(file.type)) throw new Error("Upload a PDF, JPG or PNG file.");
      if (file.size > MAX_BYTES) throw new Error("The file is larger than 5 MB.");
      const ext = (file.name.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${orgId}/${r.id}-${kind}-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("sender-id-docs").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const { error: e } = await supabase.rpc("sender_request_attach", { p_id: r.id, p_kind: kind, p_path: path });
      if (e) throw e;
    });
  }

  async function view(path: string | null) {
    if (!path) return;
    const { data, error: e } = await supabase.storage.from("sender-id-docs").createSignedUrl(path, 300);
    if (e || !data?.signedUrl) { setError(e?.message ?? tx('couldNotOpenTheFile')); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  function submit(r: Req) {
    return run(r.id + "submit", async () => {
      const { error: e } = await supabase.rpc("sender_request_submit", { p_id: r.id });
      if (e) throw e;
    });
  }

  if (loading) return <div className="flex items-center justify-center min-h-screen"><Loader2 className="w-8 h-8 animate-spin text-gray-500" /></div>;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{tx('smsSenderIds')}</h1>
        <p className="text-gray-600 mt-1">
          {tx('aSenderIdIsThe')}
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />{error}
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">
        {tx('untilYourOwnSenderId')} <span className="font-medium">{tx('fromYourSchoolDearParent')}</span> {tx('onceYourSenderIdIs')}
      </div>

      <section className="bg-white border rounded-lg p-5 space-y-4">
        <h2 className="font-semibold text-gray-900">{tx('requestASenderId')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-gray-700">{tx('name3To11Letters')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={11} placeholder="e.g. EDUXSCHOOL" className="mt-1 w-full border rounded-md px-3 py-2" />
          </label>
          <label className="text-sm text-gray-700">{tx('usedFor')}
            <select value={classification} onChange={(e) => setClassification(e.target.value)} className="mt-1 w-full border rounded-md px-3 py-2">
              <option value="transactional">{tx('resultsAttendanceFeesAndAlerts')}</option>
              <option value="promotional">{tx('announcementsAndPromotions')}</option>
              <option value="both">{tx('both')}</option>
            </select>
          </label>
        </div>
        <label className="text-sm text-gray-700 block">{tx('exampleOfAMessageYou')}
          <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={3} className="mt-1 w-full border rounded-md px-3 py-2" placeholder={tx('dearParentTheFirstTerm')} />
        </label>
        <button onClick={create} disabled={!validName || busy === "create"} className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm disabled:opacity-50">
          {busy === "create" ? tx('saving') : tx('createRequest')}
        </button>
        <p className="text-xs text-gray-500">{tx('onlySchoolAdministratorsCanMake')}</p>
      </section>

      {rows.length === 0 && <p className="text-sm text-gray-500">{tx('noRequestsYet')}</p>}

      {rows.map((r) => {
        const editable = r.status === "documents_pending" || r.status === "rejected";
        const ready = !!r.cac_document_path && !!r.loa_document_path;
        return (
          <section key={r.id} className="bg-white border rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-gray-900">{r.requested_name}</h3>
              <span className={"text-xs px-2 py-1 rounded-full border " + (TONE[r.status] ?? "bg-blue-50 text-blue-800 border-blue-200")}>{LABEL[r.status] ?? r.status}</span>
            </div>
            {r.rejection_reason && <p className="text-sm text-red-700">{tx('reason')} {r.rejection_reason}</p>}
            {(r.cac_document_path || r.loa_document_path) && (
              <div className="flex flex-wrap gap-3 text-sm">
                {r.cac_document_path && <button onClick={() => view(r.cac_document_path)} className="text-blue-700 underline">{tx('viewRegistrationDocument')}</button>}
                {r.loa_document_path && <button onClick={() => view(r.loa_document_path)} className="text-blue-700 underline">{tx('viewLetterOfAuthorisation')}</button>}
              </div>
            )}
            {r.status === "approved" && <p className="text-sm text-green-700"><CheckCircle2 className="w-4 h-4 inline mr-1" />{tx('thisSenderIdIsApproved')}</p>}
            {(r.status === "submitted" || r.status === "under_review") && <p className="text-sm text-gray-600">{tx('eduxellenceIsRegisteringThisName')}</p>}

            {editable && (
              <div className="grid gap-3 sm:grid-cols-2">
                {([["cac", "School registration document (CAC or approval certificate)", r.cac_document_path], ["loa", "Signed Letter of Authorisation", r.loa_document_path]] as const).map(([kind, label, path]) => (
                  <div key={kind} className="border rounded-md p-3 text-sm">
                    <p className="font-medium text-gray-800">{label}</p>
                    <p className={"text-xs mt-1 " + (path ? "text-green-700" : "text-gray-500")}>{path ? tx('uploaded') : tx('notUploaded')}</p>
                    <label className="mt-2 inline-flex items-center gap-1 text-blue-700 cursor-pointer">
                      <Upload className="w-4 h-4" />{busy === r.id + kind ? tx('uploading') : path ? tx('replaceFile') : tx('chooseFile')}
                      <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => upload(r, kind, e.target.files?.[0])} />
                    </label>
                  </div>
                ))}
              </div>
            )}

            {editable && (
              <button onClick={() => submit(r)} disabled={!ready || busy === r.id + "submit"} className="px-4 py-2 rounded-md bg-green-600 text-white text-sm disabled:opacity-50">
                {busy === r.id + "submit" ? tx('submitting') : tx('submitToEduxellence')}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}