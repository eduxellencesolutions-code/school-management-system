// src/app/api/webhooks/polar/route.ts
// Polar Live webhook handler.
// Verifies Polar's Standard Webhooks signature (HMAC-SHA256 over
// "{webhook-id}.{webhook-timestamp}.{raw-body}").
// No SDK dependency — the signature scheme is a public spec:
// https://www.standardwebhooks.com/
// Polar's own verification reference:
// https://docs.polar.sh/integrate/webhooks/delivery

import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { applyWebhookPayment } from "@/lib/billing/engine";
import { handlePolarOrderRefunded } from "@/lib/billing/refunds";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

interface PolarOrderPaidPayload {
  type: string;
  data: {
    id: string;
    amount?: number;
    net_amount?: number;
    subtotal_amount?: number;
    currency: string;
    checkout_id?: string;
    product_id?: string;
    metadata?: Record<string, string>;
    [key: string]: unknown;
  };
}

const TOLERANCE_SECONDS = 300; // 5-minute replay window per Standard Webhooks spec

function verifyPolarSignature(
  rawBody: string,
  headers: {
    id: string | null;
    timestamp: string | null;
    signature: string | null;
  },
  secret: string,
): { ok: true } | { ok: false; reason: string } {
  if (!headers.id || !headers.timestamp || !headers.signature) {
    return { ok: false, reason: "Missing headers" };
  }

  // Replay protection: reject events older than tolerance
  const timestamp = Number(headers.timestamp);
  if (!Number.isFinite(timestamp)) {
    return { ok: false, reason: "Invalid timestamp" };
  }
  const ageSeconds = Math.abs(Date.now() / 1000 - timestamp);
  if (ageSeconds > TOLERANCE_SECONDS) {
    return { ok: false, reason: "Timestamp outside tolerance" };
  }

  const signedContent = `${headers.id}.${headers.timestamp}.${rawBody}`;
  const keyCandidates: Buffer[] = [Buffer.from(secret, "utf8")];
  if (secret.startsWith("whsec_")) keyCandidates.push(Buffer.from(secret.slice(6), "base64"));

  // Polar sends space-separated signatures, each prefixed with "v1,"
  const candidates = headers.signature
    .split(" ")
    .map((s) => s.replace(/^v1,/, ""))
    .filter(Boolean);

  for (const key of keyCandidates) {
    const expectedBuf = Buffer.from(createHmac("sha256", key).update(signedContent).digest("base64"));
    for (const candidate of candidates) {
      const candidateBuf = Buffer.from(candidate);
      if (
        candidateBuf.length === expectedBuf.length &&
        timingSafeEqual(candidateBuf, expectedBuf)
      ) {
        return { ok: true };
      }
    }
  }

  return { ok: false, reason: "Signature mismatch" };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[polar webhook] POLAR_WEBHOOK_SECRET missing");
    return new NextResponse("Server misconfigured", { status: 500 });
  }

  const verification = verifyPolarSignature(
    rawBody,
    {
      id: request.headers.get("webhook-id"),
      timestamp: request.headers.get("webhook-timestamp"),
      signature: request.headers.get("webhook-signature"),
    },
    secret,
  );

  if (!verification.ok) {
    console.warn("[polar webhook] rejected:", verification.reason);
    return new NextResponse("Invalid signature", { status: 403 });
  }

  let event: PolarOrderPaidPayload;
  try {
    event = JSON.parse(rawBody) as PolarOrderPaidPayload;
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  try {
    if (event.type === "order.refunded") {
      await handlePolarOrderRefunded({ id: event.data.id, refunded_amount: event.data.refunded_amount, currency: event.data.currency });
      return NextResponse.json({ received: true });
    }
    if (event.type === "order.paid") {
      const order = event.data;
      if (order.metadata?.type === "gateway_test" && order.metadata.runReference) {
        const testCents = Number(order.net_amount ?? order.subtotal_amount ?? order.amount);
        const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
        const { error: testError } = await admin.rpc("record_gateway_test_result", {
          p_reference: order.metadata.runReference, p_verified_amount: testCents / 100, p_verified_currency: order.currency.toUpperCase(),
          p_gateway_status: "successful", p_payer_country: null, p_channel: null, p_from_webhook: true,
        });
        if (testError) throw new Error(testError.message);
        return NextResponse.json({ received: true, gateway_test: true });
      }
      const webhookId = request.headers.get("webhook-id") ?? order.id;
      const cents = Number(order.net_amount ?? order.subtotal_amount ?? order.amount);
      if (!Number.isFinite(cents)) {
        throw new Error("Polar order has no usable amount");
      }

      const result = await applyWebhookPayment({
        gateway: "polar",
        eventId: webhookId,
        eventType: "order.paid",
        gatewayReference: order.id,
        amount: cents / 100,
        currency: order.currency.toUpperCase(),
        payload: {
          ...event.data,
          checkout_id: order.checkout_id,
        } as unknown as Record<string, unknown>,
      });

      console.log("[polar webhook] order.paid processed:", {
        webhookId,
        orderId: order.id,
        alreadyProcessed: result.already_processed,
        invoiceId: result.invoice_id,
        status: result.new_status,
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[polar webhook] processing error:", error);
    return NextResponse.json(
      { received: false, error: String(error) },
      { status: 500 },
    );
  }
}
