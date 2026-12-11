import type { MessagingProvider, SendParams, SendResult, CostEstimate, ParsedWebhook } from "./types";

const TERMII_BASE = "https://api.ng.termii.com/api";

export const termiiProvider: MessagingProvider = {
  key: "termii",
  channel: "sms",

  async send(params: SendParams): Promise<SendResult> {
    const apiKey = process.env.TERMII_API_KEY;
    const senderId = params.senderId || process.env.TERMII_DEFAULT_SENDER_ID;
    if (!apiKey) throw new Error("TERMII_API_KEY missing");
    if (!senderId) throw new Error("Termii sender ID required");

    const res = await fetch(`${TERMII_BASE}/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: params.to,
        from: senderId,
        sms: params.body,
        type: "plain",
        channel: "generic",
        api_key: apiKey,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.message_id) {
      throw new Error(`Termii send failed: ${json.message || "unknown"}`);
    }

    return {
      providerReference: String(json.message_id),
      status: "queued",
      rawResponse: json,
    };
  },

  verifySignature(payload: string, headers: Headers): boolean {
    // Termii does not use HMAC; webhook auth via a shared secret in URL params
    const secret = process.env.TERMII_WEBHOOK_SECRET;
    if (!secret) return false;
    // Termii webhooks include a signature header — verify if present
    const sig = headers.get("x-termii-signature");
    if (!sig) return false;
    return sig === secret;
  },

  parseWebhook(payload: any): ParsedWebhook {
    return {
      type: "sms_status",
      messageReference: String(payload.message_id ?? payload.id),
      status:
        payload.status === "Delivered" ? "delivered"
        : payload.status === "Failed" || payload.status === "Rejected" ? "failed"
        : "sent",
      timestamp: payload.created_at ?? new Date().toISOString(),
      raw: payload,
    };
  },

  async estimateCost(params) {
    // Read from message_pricing table — placeholder for now
    const providerCostUsd = 0.005;
    const serviceFeeUsd = 0.0025;
    return {
      segmentsPerMessage: Math.ceil(params.body.length / 160),
      providerCostUsd,
      serviceFeeUsd,
      totalPerMessageUsd: providerCostUsd + serviceFeeUsd,
    };
  },

  async healthCheck() {
    const start = Date.now();
    try {
      const apiKey = process.env.TERMII_API_KEY;
      if (!apiKey) return { ok: false, latencyMs: 0 };
      const res = await fetch(`${TERMII_BASE}/senderid?api_key=${apiKey}`, { method: "GET" });
      return { ok: res.ok, latencyMs: Date.now() - start };
    } catch {
      return { ok: false, latencyMs: Date.now() - start };
    }
  },
};