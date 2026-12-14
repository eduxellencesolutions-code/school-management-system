// src/lib/billing/polar.ts
// Polar Live REST client. Deliberately not using @polar-sh/sdk v1.6.0
// because its exports map lacks a checkouts service and webhooks validator.
// Uses Polar's stable /v1 REST API, which Polar publishes as the canonical
// integration path: https://docs.polar.sh/api-reference/checkouts/create-session

const POLAR_API_BASE = "https://api.polar.sh/v1" as const;

export interface PolarCheckoutInput {
  productId: string;
  amountUsdCents: number;
  organizationId: string;
  successUrl: string;
  metadata?: Record<string, string>;
}

export interface PolarCheckout {
  id: string;
  url: string;
  client_secret: string;
  status: string;
  product_id: string;
  amount: number;
  currency: string;
}

export class PolarApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail: unknown,
  ) {
    super(message);
    this.name = "PolarApiError";
  }
}

export async function createPolarCheckout(
  input: PolarCheckoutInput,
): Promise<PolarCheckout> {
  if (!input.productId) throw new Error("productId is required");
  if (!Number.isInteger(input.amountUsdCents) || input.amountUsdCents <= 0) {
    throw new Error("amountUsdCents must be a positive integer");
  }

  const token = process.env.POLAR_ACCESS_TOKEN;
  if (!token) throw new PolarApiError("POLAR_ACCESS_TOKEN missing", 500, null);

  const body = {
    products: [input.productId],
    external_customer_id: input.organizationId,
    success_url: input.successUrl,
    allow_discount_codes: false,
    prices: {
      [input.productId]: [
        {
          amount_type: "fixed" as const,
          price_amount: input.amountUsdCents,
          price_currency: "usd" as const,
        },
      ],
    },
    metadata: input.metadata ?? {},
  };

  const res = await fetch(`${POLAR_API_BASE}/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail: unknown = null;
    try {
      detail = await res.json();
    } catch {
      detail = await res.text().catch(() => null);
    }
    throw new PolarApiError(
      `Polar checkout create failed with status ${res.status}`,
      res.status,
      detail,
    );
  }

  return (await res.json()) as PolarCheckout;
}
