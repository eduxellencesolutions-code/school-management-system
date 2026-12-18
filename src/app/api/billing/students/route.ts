import { NextRequest, NextResponse } from "next/server";
import { getBillableActiveStudents } from "@/lib/billing/engine";
import { getRequestUserId, getServiceClient, BILLING_ROLES } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  const userId = await getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getServiceClient();
  const { data: profile } = await admin
    .from("users")
    .select("organization_id, role, organization:organizations!users_organization_id_fkey(type)")
    .eq("id", userId)
    .single();
  if (!profile?.organization_id) return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  if (!BILLING_ROLES.includes(profile.role)) return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  if ((profile.organization as any)?.type !== "school") {
    return NextResponse.json({ error: "Only available to K-12 schools" }, { status: 400 });
  }

  const orgId = profile.organization_id as string;
  let result;
  try {
    result = await getBillableActiveStudents(orgId);
  } catch (e) {
    return NextResponse.json({ error: "Could not load student list", detail: String(e) }, { status: 500 });
  }

  const ids = result.billable_ids ?? [];
  const learners: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await admin
      .from("learners")
      .select("id, admission_number, first_name, last_name, group_id")
      .in("id", ids.slice(i, i + 100));
    if (data) learners.push(...data);
  }
  const { data: groups } = await admin.from("groups").select("id, name").eq("organization_id", orgId);
  const groupName = new Map((groups ?? []).map((g: any) => [g.id, g.name]));

  const rows = learners
    .map((l) => ({
      id: l.id,
      admission_number: l.admission_number ?? "",
      first_name: l.first_name ?? "",
      last_name: l.last_name ?? "",
      class: groupName.get(l.group_id) ?? "",
    }))
    .sort((a, b) => a.class.localeCompare(b.class) || a.last_name.localeCompare(b.last_name));

  const generatedAt = new Date().toISOString();
  if (request.nextUrl.searchParams.get("format") === "csv") {
    const header = ["Admission number", "First name", "Last name", "Class", "Billing status"];
    const lines = [header.map(csvCell).join(",")].concat(
      rows.map((r) => [r.admission_number, r.first_name, r.last_name, r.class, "Active - counted for billing"].map(csvCell).join(",")),
    );
    return new NextResponse("\uFEFF" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="active-students-${generatedAt.slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({
    total_billable: result.total_billable,
    excluded: result.excluded_breakdown ?? {},
    generated_at: generatedAt,
    rows,
  });
}
