export interface SendParams {
  to: string;
  body: string;
  senderId?: string;
  templateName?: string;
  templateParams?: string[];
}

export interface SendResult {
  providerReference: string;
  status: "queued" | "sent" | "failed";
  rawResponse: unknown;
}

export interface CostEstimate {
  segmentsPerMessage: number;
  providerCostUsd: number;
  serviceFeeUsd: number;
  totalPerMessageUsd: number;
}

export interface ParsedWebhook {
  type: string;
  messageReference: string;
  status: "delivered" | "failed" | "read" | "sent";
  timestamp: string;
  raw: unknown;
}

export interface MessagingProvider {
  key: string;
  channel: "sms" | "whatsapp";
  send(params: SendParams): Promise<SendResult>;
  verifySignature(payload: string, headers: Headers): boolean;
  parseWebhook(payload: unknown): ParsedWebhook;
  estimateCost(params: { body: string; country: string; templateCategory?: string }): Promise<CostEstimate>;
  healthCheck(): Promise<{ ok: boolean; latencyMs: number }>;
}