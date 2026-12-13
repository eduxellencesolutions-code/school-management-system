import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/billing/superAdmin";
import { getServiceClient } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const admin = getServiceClient();
  const status = request.nextUrl.searchParams.get("status");
  let q = admin.from("billing_disputes")
    .select("id, reference_number, organization_id, snapshot_id, status, reason, disputed_count, resolution_note, credit_issued_usd, resolved_at, created_at, supporting_files")
    .order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  const { data: disputes, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { count: openCount } = await admin.from("billing_disputes")
    .select("id", { count: "exact", head: true })
    .in("status", ["submitted", "under_review", "additional_info_required"]);

  const orgIds = [...new Set((disputes ?? []).map((d: any) => d.organization_id))];
  const snapIds = [...new Set((disputes ?? []).map((d: any) => d.snapshot_id))];
  const { data: orgs } = orgIds.length ? await admin.from("organizations").select("id, name").in("id", orgIds) : { data: [] as any[] };
  const { data: snaps } = snapIds.length ? await admin.from("billing_snapshots").select("id, active_student_count, total_usd").in("id", snapIds) : { data: [] as any[] };
  const { data: events } = (disputes ?? []).length
    ? await admin.from("billing_dispute_events").select("dispute_id, actor_role, action, note, payload, created_at").in("dispute_id", (disputes ?? []).map((d: any) => d.id)).order("created_at", { ascending: true })
    : { data: [] as any[] };

  return NextResponse.json({
    open_count: openCount ?? 0,
    disputes: (disputes ?? []).map((d: any) => ({
      ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== "supporting_files")),
      attachments: (Array.isArray(d.supporting_files) ? d.supporting_files : []).map((f: any, i: number) => ({
        i,
        name: f.name,
        size: f.size,
      })),
      organization_name: orgs?.find((o: any) => o.id === d.organization_id)?.name ?? null,
      original_count: snaps?.find((s: any) => s.id === d.snapshot_id)?.active_student_count ?? null,
      snapshot_total_usd: snaps?.find((s: any) => s.id === d.snapshot_id)?.total_usd ?? null,
      timeline: (events ?? []).filter((e: any) => e.dispute_id === d.id),
    })),
  });
}
