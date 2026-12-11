// src/lib/billing/paystack.ts
// Paystack Live REST client.
// Docs: https://paystack.com/docs/api/transaction/#initialize
// No SDK — direct REST with explicit verification.

const PAYSTACK_API_BASE = "https://api.paystack.co" as const;

export interface PaystackInitInput {
  email: string;
  amountKobo: number; // amount in kobo (NGN × 100)
  currency: "NGN" | "GHS" | "ZAR" | "USD";
  reference: string; // our invoice number — becomes Paystack's reference
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackInitResponse {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export class PaystackApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail: unknown,
  ) {
    super(message);
    this.name = "PaystackApiError";
  }
}

export async function paystackInitialize(
  input: PaystackInitInput,
): Promise<PaystackInitResponse> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new PaystackApiError("PAYSTACK_SECRET_KEY missing", 500, null);
  if (!Number.isInteger(input.amountKobo) || input.amountKobo <= 0) {
    throw new Error("amountKobo must be a positive integer");
  }

  const res = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata ?? {},
    }),
  });

  const json = (await res.json().catch(() => null)) as
    | { status: boolean; message: string; data?: PaystackInitResponse }
    | null;

  if (!res.ok || !json?.status || !json.data) {
    throw new PaystackApiError(
      `Paystack initialize failed: ${json?.message ?? "unknown"}`,
      res.status,
      json,
    );
  }

  return json.data;
}

// Webhook signature: HMAC-SHA512 of raw body using PAYSTACK_SECRET_KEY
// Docs: https://paystack.com/docs/payments/webhooks/#verify-event-origin
export function verifyPaystackSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): boolean {
  if (!signature) return false;
  const crypto = require("node:crypto");
  const expected = crypto
    .createHmac("sha512", secret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}