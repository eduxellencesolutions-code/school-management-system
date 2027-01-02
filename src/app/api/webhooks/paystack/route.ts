// src/app/api/webhooks/paystack/route.ts
import { NextRequest, NextResponse } from "next/server";
import { applyWebhookPayment } from "@/lib/billing/engine";
import { verifyPaystackSignature } from "@/lib/billing/paystack";
import { isWalletTopupReference, confirmWalletTopup } from "@/lib/messaging/topup";
import { verifyPaystackTransaction } from "@/lib/payments/paystack";
import { applyVerifiedPayment } from "@/lib/payments/dispatch";
import { handlePaystackRefundEvent } from "@/lib/billing/refunds";

export const runtime = "nodejs";

interface PaystackEvent {
  event: string;
  data: {
    id: number;
    reference: string;
    amount: number; // kobo
    currency: string;
    status: string;
    [key: string]: unknown;
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    console.error("[paystack webhook] PAYSTACK_SECRET_KEY missing");
    return new NextResponse("Server misconfigured", { status: 500 });
  }

  // Paystack signature is HMAC-SHA512 of raw body with PAYSTACK_SECRET_KEY
  const ok = verifyPaystackSignature(
    rawBody,
    request.headers.get("x-paystack-signature"),
    secret,
  );
  if (!ok) {
    console.warn("[paystack webhook] invalid signature");
    return new NextResponse("Invalid signature", { status: 403 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(rawBody) as PaystackEvent;
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  try {
    if (typeof event.event === "string" && (event.event.startsWith("refund.") || event.event.startsWith("charge.dispute."))) {
      await handlePaystackRefundEvent(event as unknown as { event: string; data: Record<string, unknown> });
      return NextResponse.json({ received: true });
    }
    if (event.event === "charge.success" && event.data.status === "success") {
      if (isWalletTopupReference(event.data.reference)) {
        const topup = await confirmWalletTopup({
          reference: event.data.reference,
          gateway: "paystack",
          gatewayRef: String(event.data.id),
          amount: event.data.amount / 100,
          currency: event.data.currency.toUpperCase(),
        });
        console.log("[paystack webhook] wallet top-up:", { reference: event.data.reference, ok: topup.ok, duplicate: topup.duplicate, error: topup.error });
        return NextResponse.json({ received: true });
      }

      if (String(event.data.reference as unknown).startsWith("edux-personal-")) {
        const verified = await verifyPaystackTransaction(event.data.reference);
        if (verified.success && verified.status === "successful") {
          const applied = await applyVerifiedPayment(verified, "paystack", "webhook");
          console.log("[paystack webhook] personal payment:", { reference: event.data.reference, success: applied.success, needsReview: applied.needsReview, error: applied.error });
          if (!applied.success && applied.retryable) {
            return NextResponse.json({ received: false, error: applied.error }, { status: 500 });
          }
        }
        return NextResponse.json({ received: true });
      }

      const verifiedTyped = await verifyPaystackTransaction(event.data.reference);
      const typedMeta = (verifiedTyped.metadata as { type?: unknown } | undefined)?.type;
      if (verifiedTyped.success && verifiedTyped.status === "successful" && typeof typedMeta === "string" && typedMeta !== "wallet_topup") {
        const appliedTyped = await applyVerifiedPayment(verifiedTyped, "paystack", "webhook");
        console.log("[paystack webhook] typed payment:", { reference: event.data.reference, type: typedMeta, success: appliedTyped.success, needsReview: appliedTyped.needsReview, error: appliedTyped.error });
        if (!appliedTyped.success && appliedTyped.retryable) {
          return NextResponse.json({ received: false, error: appliedTyped.error }, { status: 500 });
        }
        return NextResponse.json({ received: true });
      }

      const result = await applyWebhookPayment({
        gateway: "paystack",
        eventId: `paystack-${event.data.id}`, // event.data.id is unique per transaction
        eventType: "charge.success",
        gatewayReference: event.data.reference,
        amount: event.data.amount / 100, // kobo -> NGN
        currency: event.data.currency.toUpperCase(),
        payload: event as unknown as Record<string, unknown>,
      });

      console.log("[paystack webhook] charge.success processed:", {
        reference: event.data.reference,
        alreadyProcessed: result.already_processed,
        invoiceId: result.invoice_id,
        status: result.new_status,
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[paystack webhook] processing error:", error);
    return NextResponse.json(
      { received: false, error: String(error) },
      { status: 500 },
    );
  }
}
