import "server-only";
import { brand } from "@/lib/brand";
import { renderEmail, type RenderedEmail } from "./render";
import type { TemplateId, TemplateProps } from "./registry";

/**
 * Who emails come from. The domain is verified in Resend (DKIM, send/rsend CNAMEs, DMARC); see HANDOFF.md.
 * Replies go to support, which forwards to the owner's inbox, so "just reply" always reaches a person.
 */
export const sender = {
  name: brand.name,
  email: `notifications@${brand.domain}`,
  replyTo: brand.supportEmail,
  /** RFC 5322 "From" header. */
  get from() {
    return `${this.name} <${this.email}>`;
  },
} as const;

export type SendResult = { ok: true; id: string; delivered: "logged" | "resend" } | { ok: false; error: string };

/**
 * Extra delivery options.
 * - headers: extra MIME headers, e.g. List-Unsubscribe and List-Unsubscribe-Post (RFC 8058 one-click) on the follow-up
 *   emails. Never put customer content in a header.
 * - idempotencyKey: Resend's Idempotency-Key (kept for 24 hours), so a retried send after a crash doesn't deliver twice.
 * - tags: extra Resend tags for metrics (letters, digits, _ and - only; other characters are replaced).
 */
export type SendOptions = { headers?: Record<string, string>; idempotencyKey?: string; tags?: Record<string, string> };

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/**
 * Render and send one email (transactional, or a follow-up email with `headers` for one-click unsubscribe).
 *
 * - `RESEND_API_KEY` set (server-side env only): sends through Resend's HTTP API.
 * - Otherwise: logs the subject, recipient and plain-text body in development and sends nothing.
 * - Tests (`NODE_ENV=test`) never touch the network, whatever the env says.
 *
 * Never log or attach customer content: templates only take account, billing and usage fields, by design.
 * Never log the API key.
 */
export async function sendEmail<K extends TemplateId>({ to, template, props, ...options }: { to: string; template: K; props: TemplateProps<K> } & SendOptions): Promise<SendResult> {
  const email = await renderEmail(template, props);
  const key = process.env.RESEND_API_KEY;

  if (!key || process.env.NODE_ENV === "test") {
    if (process.env.NODE_ENV === "development") {
      const extra = options.headers ? `\nHeaders: ${Object.keys(options.headers).join(", ")}` : "";
      console.info(`\n[email] ${template} → ${to}\nSubject: ${email.subject}\nPreheader: ${email.preheader}${extra}\nHTML: ${email.html.length.toLocaleString()} bytes\n\n${email.text}`);
    }
    return { ok: true, id: `dev_${Date.now().toString(36)}`, delivered: "logged" };
  }

  return sendWithResend(key, to, template, email, options);
}

const tag = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 256);

/**
 * POST https://api.resend.com/emails with HTML and text parts, Reply-To, any extra headers (List-Unsubscribe…), an
 * Idempotency-Key when given, and a `template` tag for Resend's metrics.
 */
async function sendWithResend(key: string, to: string, template: TemplateId, email: RenderedEmail, options: SendOptions): Promise<SendResult> {
  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`, "Content-Type": "application/json",
        ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: sender.from,
        to: [to],
        reply_to: sender.replyTo,
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(options.headers ? { headers: options.headers } : {}),
        tags: [{ name: "template", value: tag(template) }, ...Object.entries(options.tags ?? {}).map(([name, value]) => ({ name: tag(name), value: tag(value) }))],
      }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok || !body.id) {
      // Resend's error message only; never the request (it contains the recipient) or the key.
      return { ok: false, error: `Resend ${res.status}${body.name ? ` ${body.name}` : ""}: ${body.message ?? "send failed"}` };
    }
    return { ok: true, id: body.id, delivered: "resend" };
  } catch (e) {
    return { ok: false, error: `Resend request failed: ${(e as Error).message}` };
  }
}
