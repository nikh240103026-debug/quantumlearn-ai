import "server-only";

import { site } from "@/lib/site";

/** Off until BREVO_API_KEY and EMAIL_FROM are set. */
export function emailEnabled(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Returns whether Brevo accepted the email. Never throws. */
export async function sendEmail(message: {
  to: string;
  name?: string;
  subject: string;
  html: string;
  headers?: Record<string, string>;
  /** Where replies go (e.g. the support mailbox for admin messages). */
  replyTo?: string;
}): Promise<boolean> {
  if (!emailEnabled()) return false;
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: site.name, email: process.env.EMAIL_FROM },
        to: [{ email: message.to, ...(message.name && { name: message.name }) }],
        subject: message.subject,
        htmlContent: message.html,
        ...(message.headers && { headers: message.headers }),
        ...(message.replyTo && { replyTo: { email: message.replyTo } }),
      }),
    });
    if (!response.ok) console.error("[EMAIL]", response.status, (await response.text()).slice(0, 300));
    return response.ok;
  } catch (failure) {
    console.error("[EMAIL]", failure instanceof Error ? failure.message : failure);
    return false;
  }
}
