import { NextRequest, NextResponse } from "next/server";
import { schoolContext } from "@/lib/billing/schoolContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await schoolContext(request);
  if (ctx instanceof NextResponse) return ctx;
  const invoice = request.nextUrl.searchParams.get("invoice") ?? "";
  if (!/^SUB-\d{4}-[A-Z0-9]{8}$/.test(invoice)) {
    return NextResponse.json({ error: "Invalid invoice number" }, { status: 400 });
  }
  const { data } = await ctx.admin
    .from("subscription_invoices")
    .select("billing_status, paid_at, access_until, local_amount, local_currency")
    .eq("invoice_number", invoice)
    .eq("organization_id", ctx.orgId)
    .maybeSingle();
  if (!data) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  return NextResponse.json(data);
}