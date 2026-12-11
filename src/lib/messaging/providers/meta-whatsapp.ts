import { createHmac, timingSafeEqual } from "node:crypto";
import type { MessagingProvider, SendParams, SendResult, CostEstimate, ParsedWebhook } from "./types";

const META_BASE = "https://graph.facebook.com/v21.0";

export const metaWhatsAppProvider: MessagingProvider = {
  key: "meta_whatsapp",
  channel: "whatsapp",

  async send(params: SendParams): Promise<SendResult> {
    const token = process.env.META_WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
      throw new Error("META_WHATSAPP_ACCESS_TOKEN or META_WHATSAPP_PHONE_NUMBER_ID missing");
    }

    // WhatsApp requires pre-approved templates for business-initiated messages
    const body = params.templateName
      ? {
          messaging_product: "whatsapp",
          to: params.to,
          type: "template",
          template: {
            name: params.templateName,
            language: { code: "en" },
            components: params.templateParams
              ? [{ type: "body", parameters: params.templateParams.map((p) => ({ type: "text", text: p })) }]
              : [],
          },
        }
      : {
          messaging_product: "whatsapp",
          to: params.to,
          type: "text",
          text: { body: params.body },
        };

    const res = await fetch(`${META_BASE}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const json = await res.json();
    if (!res.ok || !json.messages?.[0]?.id) {
      throw new Error(`Meta WhatsApp send failed: ${JSON.stringify(json)}`);
    }

    return {
      providerReference: json.messages[0].id,
      status: "queued",
      rawResponse: json,
    };
  },

  verifySignature(payload: string, headers: Headers): boolean {
    const secret = process.env.META_WHATSAPP_APP_SECRET;
    const sig = headers.get("x-hub-signature-256");
    if (!secret || !sig) return false;

    const expected = "sha256=" + createHmac("sha256", secret).update(payload).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(sig);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  },

  parseWebhook(payload: any): ParsedWebhook {
    const entry = payload.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const status = value?.statuses?.[0];

    return {
      type: "whatsapp_status",
      messageReference: status?.id ?? "",
      status:
        status?.status === "delivered" ? "delivered"
        : status?.status === "read" ? "read"
        : status?.status === "failed" ? "failed"
        : "sent",
      timestamp: status?.timestamp ?? new Date().toISOString(),
      raw: payload,
    };
  },

  async estimateCost(params) {
    // Pricing depends on template category (utility vs marketing)
    const baseCost = params.templateCategory === "marketing" ? 0.03 : 0.01;
    const fee = baseCost * 0.5;
    return {
      segmentsPerMessage: 1,
      providerCostUsd: baseCost,
      serviceFeeUsd: fee,
      totalPerMessageUsd: baseCost + fee,
    };
  },

  async healthCheck() {
    const start = Date.now();
    try {
      const token = process.env.META_WHATSAPP_ACCESS_TOKEN;
      const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
      if (!token || !phoneNumberId) return { ok: false, latencyMs: 0 };
      const res = await fetch(`${META_BASE}/${phoneNumberId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { ok: res.ok, latencyMs: Date.now() - start };
    } catch {
      return { ok: false, latencyMs: Date.now() - start };
    }
  },
};