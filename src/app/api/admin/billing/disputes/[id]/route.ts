import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/billing/superAdmin";
import { getServiceClient } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TRANSITIONS: Record<string, Record<string, string>> = {
  submitted: { start_review: "under_review", request_info: "additional_info_required", reject: "rejected", resolve: "resolved" },
  under_review: { request_info: "additional_info_required", reject: "rejected", resolve: "resolved" },
  additional_info_required: { start_review: "under_review", reject: "rejected" },
};

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sa = await requireSuperAdmin();
  if (!sa) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  let body: any = {};
  try { body = await request.json(); } catch {}
  const action = String(body.action ?? "");
  const note = String(body.note ?? "").trim();
  const admin = getServiceClient();

  const { data: dispute } = await admin.from("billing_disputes").select("id, status, snapshot_id, disputed_count").eq("id", id).maybeSingle();
  if (!dispute) return NextResponse.json({ error: "Query not found" }, { status: 404 });

  const next = TRANSITIONS[dispute.status]?.[action];
  if (!next) return NextResponse.json({ error: `You cannot '${action}' a query that is ${dispute.status}.` }, { status: 409 });
  if (["request_info", "reject", "resolve"].includes(action) && note.length < 10) {
    return NextResponse.json({ error: "Please write an explanation of at least 10 characters." }, { status: 400 });
  }

  const { data: snap } = await admin.from("billing_snapshots").select("active_student_count, total_usd").eq("id", dispute.snapshot_id).single();

  let reviewedCount: number | null = null;
  let credit: number | null = null;
  if (action === "resolve") {
    if (body.reviewed_count !== undefined && body.reviewed_count !== null && body.reviewed_count !== "") {
      reviewedCount = Number(body.reviewed_count);
      if (!Number.isInteger(reviewedCount) || reviewedCount < 0) return NextResponse.json({ error: "Reviewed count must be a whole number." }, { status: 400 });
    }
    if (body.credit_issued_usd !== undefined && body.credit_issued_usd !== null && body.credit_issued_usd !== "") {
      credit = Number(body.credit_issued_usd);
      if (!Number.isFinite(credit) || credit < 0 || credit > Number(snap?.total_usd ?? 0)) {
        return NextResponse.json({ error: "Credit must be between 0 and the invoice total." }, { status: 400 });
      }
    }
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: next, updated_at: now };
  if (next === "resolved" || next === "rejected") {
    patch.resolved_by = sa.userId; patch.resolved_at = now; patch.resolution_note = note;
    if (credit !== null) patch.credit_issued_usd = credit;
  }
  const { data: updated } = await admin.from("billing_disputes").update(patch).eq("id", id).eq("status", dispute.status).select("id");
  if (!updated || updated.length === 0) return NextResponse.json({ error: "This query has just changed. Please refresh." }, { status: 409 });

  await admin.from("billing_dispute_events").insert({
    dispute_id: id, actor_id: sa.userId, actor_role: "platform_admin", action: action === "start_review" ? "status_changed" : action, note: note || null,
    payload: { from: dispute.status, to: next, original_count: snap?.active_student_count ?? null, disputed_count: dispute.disputed_count, reviewed_count: reviewedCount, credit_issued_usd: credit },
  });
  return NextResponse.json({ ok: true, status: next });
}