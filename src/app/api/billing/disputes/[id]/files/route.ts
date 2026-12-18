import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { schoolContext } from "@/lib/billing/schoolContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "billing-dispute-files";
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;
const OPEN = ["submitted", "under_review", "additional_info_required"];

function detectType(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  return null;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, userId, orgId, role } = ctx;
  const { id } = await params;

  const { data: dispute } = await admin.from("billing_disputes").select("id, status, supporting_files").eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (!dispute) return NextResponse.json({ error: "Query not found" }, { status: 404 });
  if (!OPEN.includes(dispute.status)) return NextResponse.json({ error: "This query is closed. Files can no longer be added." }, { status: 409 });
  const existing: any[] = Array.isArray(dispute.supporting_files) ? dispute.supporting_files : [];
  if (existing.length >= MAX_FILES) return NextResponse.json({ error: `A query can have at most ${MAX_FILES} files.` }, { status: 409 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received" }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) return NextResponse.json({ error: "Each file must be between 1 byte and 5 MB." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectType(bytes);
  if (!mime) return NextResponse.json({ error: "Only PDF, JPG and PNG files are accepted." }, { status: 400 });
  const ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
  const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 80) || `file.${ext}`;
  const path = `${orgId}/${id}/${randomUUID()}.${ext}`;

  const { error: upErr } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (upErr) return NextResponse.json({ error: "Upload failed", detail: upErr.message }, { status: 500 });

  const entry = { path, name: safeName, size: file.size, mime, uploaded_by: userId, uploaded_at: new Date().toISOString() };
  const { error: updErr } = await admin.from("billing_disputes").update({ supporting_files: [...existing, entry], updated_at: new Date().toISOString() }).eq("id", id);
  if (updErr) {
    await admin.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: "Could not attach the file", detail: updErr.message }, { status: 500 });
  }
  await admin.from("billing_dispute_events").insert({
    dispute_id: id, actor_id: userId, actor_role: role, action: "file_added", note: safeName, payload: { size: file.size, mime },
  });
  return NextResponse.json({ file: { name: safeName, size: file.size } });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, orgId } = ctx;
  const { id } = await params;
  const i = Number(request.nextUrl.searchParams.get("i"));

  const { data: dispute } = await admin.from("billing_disputes").select("supporting_files").eq("id", id).eq("organization_id", orgId).maybeSingle();
  const files: any[] = Array.isArray(dispute?.supporting_files) ? dispute!.supporting_files : [];
  const f = Number.isInteger(i) ? files[i] : null;
  if (!f) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(f.path, 60, { download: f.name });
  if (!data?.signedUrl) return NextResponse.json({ error: "Could not open the file" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}