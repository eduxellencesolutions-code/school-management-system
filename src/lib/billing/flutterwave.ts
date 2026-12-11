// src/lib/billing/flutterwave.ts
// Flutterwave Live REST client.
// Docs: https://developer.flutterwave.com/reference/endpoints/transactions
// No SDK — direct REST.

const FLW_API_BASE = "https://api.flutterwave.com/v3" as const;

export interface FlutterwaveInitInput {
  txRef: string; // our invoice number
  amount: number; // major unit
  currency: "NGN" | "KES" | "GHS" | "ZAR" | "USD";
  redirectUrl: string;
  customer: { email: string; name?: string; phonenumber?: string };
  customizations?: { title?: string; description?: string; logo?: string };
  meta?: Record<string, unknown>;
}

export interface FlutterwaveInitResponse {
  link: string;
}

export class FlutterwaveApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail: unknown,
  ) {
    super(message);
    this.name = "FlutterwaveApiError";
  }
}

export async function flutterwaveInitialize(
  input: FlutterwaveInitInput,
): Promise<FlutterwaveInitResponse> {
  const secret = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secret)
    throw new FlutterwaveApiError("FLUTTERWAVE_SECRET_KEY missing", 500, null);
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("amount must be positive");
  }

  const res = await fetch(`${FLW_API_BASE}/payments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: input.txRef,
      amount: input.amount,
      currency: input.currency,
      redirect_url: input.redirectUrl,
      customer: input.customer,
      customizations: input.customizations ?? {
        title: "Eduxellence Results",
        description: "K-12 subscription",
      },
      meta: input.meta ?? {},
    }),
  });

  const json = (await res.json().catch(() => null)) as
    | { status: string; message: string; data?: FlutterwaveInitResponse }
    | null;

  if (!res.ok || json?.status !== "success" || !json.data) {
    throw new FlutterwaveApiError(
      `Flutterwave initialize failed: ${json?.message ?? "unknown"}`,
      res.status,
      json,
    );
  }

  return json.data;
}

// Webhook signature: Flutterwave sends `verif-hash` header.
// It must equal FLUTTERWAVE_WEBHOOK_SECRET (not a HMAC, a plain compare).
// Docs: https://developer.flutterwave.com/docs/integration-guides/webhooks
export function verifyFlutterwaveSignature(
  hashHeader: string | null,
  secret: string,
): boolean {
  if (!hashHeader) return false;
  const crypto = require("node:crypto");
  const a = Buffer.from(secret);
  const b = Buffer.from(hashHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}