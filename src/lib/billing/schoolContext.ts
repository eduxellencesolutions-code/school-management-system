import { NextResponse } from "next/server";
import { getRequestUserId, getServiceClient, BILLING_ROLES } from "@/lib/auth/requestUser";

export type SchoolCtx = { admin: ReturnType<typeof getServiceClient>; userId: string; orgId: string; role: string };

export async function schoolContext(request: Request): Promise<SchoolCtx | NextResponse> {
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
  if ((profile.organization as any)?.type !== "school") return NextResponse.json({ error: "Only available to K-12 schools" }, { status: 400 });
  return { admin, userId, orgId: profile.organization_id as string, role: profile.role as string };
}