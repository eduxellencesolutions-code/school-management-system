// src/app/api/webhooks/flutterwave/route.ts
import { NextRequest, NextResponse } from "next/server";
import { applyWebhookPayment } from "@/lib/billing/engine";
import { verifyFlutterwaveSignature } from "@/lib/billing/flutterwave";
import { isWalletTopupReference, confirmWalletTopup } from "@/lib/messaging/topup";
import { recordUnmatchedRefundEvent } from "@/lib/billing/refunds";

export const runtime = "nodejs";

interface FlutterwaveEvent {
  event: string; // "charge.completed"
  data: {
    id: number;
    tx_ref: string;
    flw_ref: string;
    amount: number;
    currency: string;
    status: string;
    [key: string]: unknown;
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[flutterwave webhook] FLUTTERWAVE_WEBHOOK_SECRET missing");
    return new NextResponse("Server misconfigured", { status: 500 });
  }

  // Flutterwave sends `verif-hash` header — plain compare, not HMAC
  const ok = verifyFlutterwaveSignature(
    request.headers.get("verif-hash"),
    secret,
  );
  if (!ok) {
    console.warn("[flutterwave webhook] invalid hash");
    return new NextResponse("Invalid hash", { status: 403 });
  }

  let event: FlutterwaveEvent;
  try {
    event = JSON.parse(rawBody) as FlutterwaveEvent;
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  try {
    {
      const raw = event as unknown as Record<string, unknown>;
      const evName = typeof raw.event === "string" ? raw.event : "";
      const body = ((raw.data as Record<string, unknown> | undefined) ?? raw) as Record<string, unknown>;
      if (evName.startsWith("chargeback") || evName.includes("refund") || "AmountRefunded" in raw || "amount_refunded" in raw) {
        await recordUnmatchedRefundEvent("flutterwave", evName || "refund", String(body.id ?? body.flw_ref ?? body.FlwRef ?? ""), raw);
        return NextResponse.json({ received: true });
      }
    }
    if (event.event === "charge.completed" && event.data.status === "successful") {
      if (isWalletTopupReference(event.data.tx_ref)) {
        const topup = await confirmWalletTopup({
          reference: event.data.tx_ref,
          gateway: "flutterwave",
          gatewayRef: String(event.data.id),
          amount: event.data.amount,
          currency: event.data.currency.toUpperCase(),
        });
        console.log("[flutterwave webhook] wallet top-up:", { reference: event.data.tx_ref, ok: topup.ok, duplicate: topup.duplicate, error: topup.error });
        return NextResponse.json({ received: true });
      }

      const result = await applyWebhookPayment({
        gateway: "flutterwave",
        eventId: `flw-${event.data.id}`,
        eventType: "charge.completed",
        gatewayReference: event.data.tx_ref,
        amount: event.data.amount,
        currency: event.data.currency.toUpperCase(),
        payload: event as unknown as Record<string, unknown>,
      });

      console.log("[flutterwave webhook] charge.completed processed:", {
        txRef: event.data.tx_ref,
        alreadyProcessed: result.already_processed,
        invoiceId: result.invoice_id,
        status: result.new_status,
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[flutterwave webhook] processing error:", error);
    return NextResponse.json(
      { received: false, error: String(error) },
      { status: 500 },
    );
  }
}
