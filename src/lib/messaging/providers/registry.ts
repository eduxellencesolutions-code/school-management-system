import { termiiProvider } from "./termii";
import { metaWhatsAppProvider } from "./meta-whatsapp";
import type { MessagingProvider } from "./types";

const providers: Record<string, MessagingProvider> = {
  termii: termiiProvider,
  meta_whatsapp: metaWhatsAppProvider,
};

export function getProvider(key: string): MessagingProvider {
  const p = providers[key];
  if (!p) throw new Error(`Unknown provider: ${key}`);
  return p;
}

export function resolveProvider(channel: "sms" | "whatsapp", country?: string): MessagingProvider {
  if (channel === "sms") {
    // For Nigeria (and only Nigeria for now), use Termii
    return termiiProvider;
  }
  if (channel === "whatsapp") {
    return metaWhatsAppProvider;
  }
  throw new Error(`No provider for channel: ${channel}`);
}