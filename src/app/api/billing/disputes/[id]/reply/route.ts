import { NextRequest, NextResponse } from "next/server";
import { schoolContext } from "@/lib/billing/schoolContext";
import { notifyBillingDispute } from "@/lib/billing/notifyDispute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, userId, orgId, role } = ctx;
  const { id } = await params;

  let body: any = {};
  try { body = await request.json(); } catch {}
  const note = String(body.note ?? "").trim();
  if (note.length < 5 || note.length > 4000) return NextResponse.json({ error: "Please write your reply (5 to 4,000 characters)." }, { status: 400 });

  const { data: dispute } = await admin.from("billing_disputes").select("id, status, reference_number").eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (!dispute) return NextResponse.json({ error: "Query not found" }, { status: 404 });
  if (dispute.status !== "additional_info_required") return NextResponse.json({ error: "This query is not waiting for your reply." }, { status: 409 });

  const { data: updated } = await admin.from("billing_disputes")
    .update({ status: "under_review", updated_at: new Date().toISOString() })
    .eq("id", id).eq("status", "additional_info_required").select("id");
  if (!updated || updated.length === 0) return NextResponse.json({ error: "This query has just changed. Please refresh." }, { status: 409 });

  await admin.from("billing_dispute_events").insert({
    dispute_id: id, actor_id: userId, actor_role: role, action: "info_provided", note, payload: { from: "additional_info_required", to: "under_review" },
  });

  const { data: orgRow } = await admin.from("organizations").select("name").eq("id", orgId).maybeSingle();
  await notifyBillingDispute({
    kind: "info_provided", reference: dispute.reference_number, schoolName: orgRow?.name ?? null,
    originalCount: null, disputedCount: null, detail: note,
  });

  return NextResponse.json({ ok: true });
}
