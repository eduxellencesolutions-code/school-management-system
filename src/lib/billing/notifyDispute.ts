import { sendEmail } from "@/lib/email/resend";

type Kind = "submitted" | "info_provided";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

export async function notifyBillingDispute(args: {
  kind: Kind;
  reference: string;
  schoolName: string | null;
  originalCount: number | null;
  disputedCount: number | null;
  detail?: string | null;
}) {
  try {
    const to = process.env.BILLING_ALERT_EMAIL || "j.sylvester@eduxellence.org";
    const link = `${process.env.ADMIN_SITE_URL || "https://admin.eduxellence.org"}/billing-disputes`;
    const school = esc(args.schoolName ?? "A school");
    const subject =
      args.kind === "submitted"
        ? `New billing query ${args.reference} from ${args.schoolName ?? "a school"}`
        : `Reply received on billing query ${args.reference}`;
    const detail = args.detail ? esc(args.detail.slice(0, 600)) : "";
    const html = `
      <p><strong>${school}</strong> ${args.kind === "submitted" ? "has submitted a billing query" : "has replied to your request for information"} (${esc(args.reference)}).</p>
      <p>Counted: ${args.originalCount ?? "unknown"} students. School says: ${args.disputedCount ?? "not stated"}.</p>
      ${detail ? `<p style="white-space:pre-wrap">${detail}</p>` : ""}
      <p><a href="${link}">Open the billing queries page</a></p>`;
    await sendEmail({ to, subject, html, fromName: "Eduxellence Billing" });
  } catch (e) {
    console.error("[billing dispute alert] email failed:", e);
  }
}