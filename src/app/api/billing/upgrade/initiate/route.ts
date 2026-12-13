import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId, getServiceClient, BILLING_ROLES } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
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
    return NextResponse.json({ error: "K-12 checkout is only available to school accounts" }, { status: 400 });
  }

  let body: { billingCycle?: "termly" | "annual"; preferredGateway?: string } = {};
  try { body = await request.json(); } catch {}

  const authHeader = request.headers.get("authorization");
  const res = await fetch(new URL("/api/billing/k12/initiate", request.url), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: request.headers.get("cookie") ?? "",
      ...(authHeader ? { Authorization: authHeader } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}