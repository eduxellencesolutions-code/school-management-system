import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/billing/superAdmin";
import { getServiceClient } from "@/lib/auth/requestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const i = Number(request.nextUrl.searchParams.get("i"));
  const admin = getServiceClient();
  const { data: dispute } = await admin.from("billing_disputes").select("supporting_files").eq("id", id).maybeSingle();
  const files: any[] = Array.isArray(dispute?.supporting_files) ? dispute!.supporting_files : [];
  const f = Number.isInteger(i) ? files[i] : null;
  if (!f) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const { data } = await admin.storage.from("billing-dispute-files").createSignedUrl(f.path, 60, { download: f.name });
  if (!data?.signedUrl) return NextResponse.json({ error: "Could not open the file" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}