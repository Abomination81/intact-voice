import "server-only";
/**
 * The free-try follow-up emails, website side. The engine owns the state and the schedule (engine/src/lifecycle.ts,
 * table email_lifecycle); this module talks to its internal API with the shared CRON_SECRET, renders each email with the
 * React Email templates (src/emails/lifecycle) and sends it through Resend (src/lib/email/send.ts), with one-click
 * unsubscribe headers (RFC 8058) and an idempotency key, then reports each result back so the engine advances the
 * sequence. Used by /api/lifecycle/start (first sign-in, T1) and /api/cron/lifecycle (hourly, T2–T6 and retries).
 * Payloads hold an address, a first name, a signed token and free-try numbers: never customer text. Nothing here logs
 * an address.
 */
import { timingSafeEqual } from "node:crypto";
import type { TrialStatus } from "contract";
import { brand } from "@/lib/brand";
import { API_BASE } from "@/lib/client";
import { sendEmail, type SendOptions, type SendResult } from "@/lib/email";

export type LifecycleStep = "welcome" | "nudge" | "trial_done" | "voice" | "proof" | "last";
/** One claimed email, as the engine hands it over (engine/src/lifecycle.ts LifecycleEmail). */
export type LifecycleEmail = {
  user_id: string; claim_token: string; step: LifecycleStep; to: string; first_name: string | null;
  unsubscribe_token: string; idempotency_key: string;
  trial: { status: TrialStatus; words: number; words_left: number };
};
type AckResult = { user_id: string; claim_token: string; step: LifecycleStep; ok: boolean; error?: string };

/** The shared secret (same value on Vercel, where Vercel Cron sends it, and on the API host). Null until set. */
export function cronSecret(): string | null {
  const s = process.env.CRON_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

/** `Authorization: Bearer ${CRON_SECRET}`, compared in constant time. */
export function cronAuthorized(header: string | null): boolean {
  const secret = cronSecret();
  if (!secret) return false;
  const got = Buffer.from(/^Bearer\s+(.+)$/i.exec(header ?? "")?.[1]?.trim() ?? "");
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** The engine's base URL: ENGINE_INTERNAL_URL when the website reaches it privately, else the public API host. */
const engineBase = () => (process.env.ENGINE_INTERNAL_URL || API_BASE).replace(/\/+$/, "");

export async function engine<T>(path: "start" | "claim" | "ack" | "unsubscribe", body: unknown): Promise<T> {
  const secret = cronSecret();
  if (!secret) throw new Error("CRON_SECRET is not set");
  const res = await fetch(`${engineBase()}/internal/v1/lifecycle/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`engine lifecycle/${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

const origin = `https://${brand.domain}`;
/** The page linked in the footer (asks once, then unsubscribes) and the RFC 8058 one-click POST target. */
export function unsubscribeLinks(token: string) {
  const t = encodeURIComponent(token);
  return { page: `${origin}/unsubscribe?token=${t}`, oneClick: `${origin}/api/email/unsubscribe?token=${t}` };
}

/** Renders and sends one follow-up email with its unsubscribe headers. */
export async function sendLifecycleEmail(e: LifecycleEmail): Promise<SendResult> {
  const links = unsubscribeLinks(e.unsubscribe_token);
  const base = { email: e.to, ...(e.first_name ? { firstName: e.first_name } : {}), unsubscribeUrl: links.page };
  const options: SendOptions = {
    headers: { "List-Unsubscribe": `<${links.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    idempotencyKey: e.idempotency_key,
    tags: { sequence: "free_try", step: e.step },
  };
  switch (e.step) {
    case "welcome": return sendEmail({ to: e.to, template: "welcome-trial", props: { ...base, trialStatus: e.trial.status }, ...options });
    case "nudge": return sendEmail({ to: e.to, template: "trial-nudge", props: base, ...options });
    case "trial_done": return sendEmail({ to: e.to, template: "trial-done", props: base, ...options });
    case "voice": return sendEmail({ to: e.to, template: "voice", props: base, ...options });
    case "proof": return sendEmail({ to: e.to, template: "proof", props: base, ...options });
    case "last": return sendEmail({ to: e.to, template: "last", props: base, ...options });
  }
}

/**
 * Sends claimed emails one at a time (Resend's default rate limit is a few requests a second) and reports every result
 * to the engine in one call. A send that throws counts as failed; the engine retries it later with a back-off.
 */
export async function deliver(emails: LifecycleEmail[]): Promise<{ sent: number; failed: number }> {
  const results: AckResult[] = [];
  for (const [i, e] of emails.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 600));
    let r: SendResult;
    try { r = await sendLifecycleEmail(e); } catch (err) { r = { ok: false, error: `render or send failed: ${(err as Error).message}` }; }
    results.push({ user_id: e.user_id, claim_token: e.claim_token, step: e.step, ok: r.ok, ...(r.ok ? {} : { error: r.error.slice(0, 300) }) });
    if (!r.ok) console.error(`[lifecycle] ${e.step} failed: ${r.error}`);
  }
  if (results.length) await engine("ack", { results });
  const sent = results.filter((r) => r.ok).length;
  return { sent, failed: results.length - sent };
}
