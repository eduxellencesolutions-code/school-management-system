import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createBillingSnapshot } from "@/lib/billing/engine";
import { schoolContext } from "@/lib/billing/schoolContext";
import { notifyBillingDispute } from "@/lib/billing/notifyDispute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OPEN = ["submitted", "under_review", "additional_info_required"];

export async function POST(request: NextRequest) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, userId, orgId, role } = ctx;

  let body: any = {};
  try { body = await request.json(); } catch {}
  const reason = String(body.reason ?? "").trim();
  if (reason.length < 20 || reason.length > 4000) {
    return NextResponse.json({ error: "Please explain the problem in 20 to 4,000 characters." }, { status: 400 });
  }
  const disputedCount = body.disputed_count === undefined || body.disputed_count === "" || body.disputed_count === null ? null : Number(body.disputed_count);
  if (disputedCount !== null && (!Number.isInteger(disputedCount) || disputedCount < 0 || disputedCount > 1_000_000)) {
    return NextResponse.json({ error: "The count you believe is correct must be a whole number." }, { status: 400 });
  }
  const flaggedIds: string[] = Array.isArray(body.flagged_student_ids)
    ? body.flagged_student_ids.filter((x: unknown) => typeof x === "string").slice(0, 200) : [];
  const missingNote = typeof body.missing_students_note === "string" ? body.missing_students_note.trim().slice(0, 2000) : "";
  const cycle = body.billing_cycle === "annual" ? "annual" : "termly";

  const { data: open } = await admin.from("billing_disputes").select("reference_number").eq("organization_id", orgId).in("status", OPEN).limit(1);
  if (open && open.length > 0) {
    return NextResponse.json({ error: `You already have an open query (${open[0].reference_number}). Please wait for it to be resolved.` }, { status: 409 });
  }

  let flagged: any[] = [];
  if (flaggedIds.length > 0) {
    const { data } = await admin.from("learners").select("id, admission_number, first_name, last_name")
      .eq("organization_id", orgId).in("id", flaggedIds);
    flagged = (data ?? []).map((l: any) => ({ learner_id: l.id, admission_number: l.admission_number, name: `${l.first_name} ${l.last_name}`, issue: "counted_incorrectly" }));
  }

  let snapshotId: string | null = null;
  try {
    snapshotId = (await createBillingSnapshot(orgId, cycle, userId)).snapshot_id;
  } catch {
    const { data: latest } = await admin.from("billing_snapshots").select("id").eq("organization_id", orgId).order("computed_at", { ascending: false }).limit(1);
    snapshotId = latest?.[0]?.id ?? null;
  }
  if (!snapshotId) {
    return NextResponse.json({ error: "We could not record your current student count. Please check that your current term and its dates are set, then try again." }, { status: 409 });
  }
  const { data: snap } = await admin.from("billing_snapshots").select("active_student_count, total_usd").eq("id", snapshotId).single();

  let dispute: any = null;
  for (let i = 0; i < 3 && !dispute; i++) {
    const reference = `QRY-${new Date().getFullYear()}-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
    const { data, error } = await admin.from("billing_disputes").insert({
      reference_number: reference, organization_id: orgId, snapshot_id: snapshotId,
      status: "submitted", raised_by: userId, reason, disputed_count: disputedCount, supporting_files: [],
    }).select("id, reference_number, status, created_at").single();
    if (!error) dispute = data;
    else if (error.code !== "23505") return NextResponse.json({ error: "Could not submit your query", detail: error.message }, { status: 500 });
  }
  if (!dispute) return NextResponse.json({ error: "Could not generate a reference number. Please try again." }, { status: 500 });

  await admin.from("billing_dispute_events").insert({
    dispute_id: dispute.id, actor_id: userId, actor_role: role, action: "submitted", note: reason,
    payload: { snapshot_id: snapshotId, original_count: snap?.active_student_count ?? null, disputed_count: disputedCount, flagged_students: flagged, missing_students_note: missingNote },
  });

  const { data: orgRow } = await admin.from("organizations").select("name").eq("id", orgId).maybeSingle();
  await notifyBillingDispute({
    kind: "submitted", reference: dispute.reference_number, schoolName: orgRow?.name ?? null,
    originalCount: snap?.active_student_count ?? null, disputedCount, detail: reason,
  });

  return NextResponse.json({ dispute });
}

export async function GET(request: NextRequest) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, orgId } = ctx;

  const { data: disputes } = await admin.from("billing_disputes")
    .select("id, reference_number, status, reason, disputed_count, resolution_note, credit_issued_usd, resolved_at, created_at, snapshot_id, supporting_files")
    .eq("organization_id", orgId).order("created_at", { ascending: false }).limit(20);
  const ids = (disputes ?? []).map((d: any) => d.id);
  const { data: events } = ids.length
    ? await admin.from("billing_dispute_events").select("dispute_id, actor_role, action, note, payload, created_at").in("dispute_id", ids).order("created_at", { ascending: true })
    : { data: [] as any[] };

  const result = (disputes ?? []).map((d: any) => ({
    ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== "supporting_files")),
    attachments: (Array.isArray(d.supporting_files) ? d.supporting_files : []).map((f: any, i: number) => ({
      i,
      name: f.name,
      size: f.size,
    })),
    timeline: (events ?? []).filter((e: any) => e.dispute_id === d.id && e.payload?.internal !== true)
      .map((e: any) => ({ actor_role: e.actor_role, action: e.action, note: e.note, created_at: e.created_at })),
  }));
  return NextResponse.json({ disputes: result });
}
