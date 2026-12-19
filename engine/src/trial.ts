/**
 * The web app free try (contract APP_TRIAL): one rewrite of up to 300 input words per account, lifetime.
 *   grant     lazily, the first time a signed-in account without a plan is looked at (GET /app/v1/account, the dashboard
 *             workspace, the first rewrite, the sign-in lifecycle call). public.grant_trial() decides atomically: no plan
 *             now or ever, a Google or Microsoft identity with a confirmed email, and an email address that never had a
 *             try (trial_grants keeps an HMAC of the normalized address, which outlives account deletion).
 *   spend     /app/v1/rewrite reserves free-try words with public.reserve_trial_credits() (one free rewrite at a time),
 *             and the job settles through the same settle_app_credits() as a paid one: a fidelity failure charges 0 and
 *             leaves the try unused; a charged rewrite calls finish_trial() (db.ts endLocked), which ends it.
 *   end       used, or a plan is bought (billing.ts -> public.on_plan_purchased()).
 * Nothing here reads or stores customer text; the only personal data is the email address, hashed with a server key.
 */
import { createHmac } from "node:crypto";
import { APP_TRIAL, type AppTrial, type TrialStatus } from "contract";
import * as db from "./db.ts";
import { config } from "./config.ts";

/**
 * One address per free try: lower case; "googlemail.com" is "gmail.com"; +tags removed everywhere; dots removed for
 * Gmail (Gmail ignores them). Other providers may treat dots as significant, so they are kept.
 */
export function normalizeEmail(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at <= 0) return e;
  let local = e.slice(0, at).split("+")[0];
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** Hex HMAC-SHA256 of the normalized address, keyed by the engine's secret salt (the database alone can't reverse it). */
export const emailHash = (email: string) => createHmac("sha256", `${config.webhookSecretSalt}:trial-email-v1`).update(normalizeEmail(email)).digest("hex");

const secs = (d: Date | null) => (d ? Math.floor(new Date(d).getTime() / 1000) : null);
const view = (status: TrialStatus, wordsLeft = 0, usedAt: Date | null = null): AppTrial =>
  ({ status, eligible: status === "available", words: APP_TRIAL.words, words_left: status === "available" ? Math.max(0, wordsLeft) : 0, used_at: secs(usedAt) });

/** The free try as GET /app/v1/account shows it, granting it first when the account qualifies. */
export async function trialFor(w: db.WorkspaceRow): Promise<AppTrial> {
  let ws = w;
  if (!ws.trial_granted_at) {
    if (ws.plan !== "none" || ws.app_plan !== "none") return view("not_offered");
    const [u] = await db.sql<{ email: string | null }[]>`select email from auth.users where id = ${ws.owner_id}`;
    if (!u?.email) return view("needs_oauth");
    const [{ grant_trial: r }] = await db.sql<{ grant_trial: string }[]>`select public.grant_trial(${ws.id}::uuid, ${emailHash(u.email)}, ${APP_TRIAL.words}::int)`;
    if (r !== "granted") return view(r === "needs_oauth" ? "needs_oauth" : r === "email_used" ? "email_used" : "not_offered");
    ws = (await db.getWorkspace(ws.id))!;
  }
  if (ws.trial_used_at) return view("used", 0, ws.trial_used_at);
  if (ws.trial_ended_at || ws.plan !== "none" || ws.app_plan !== "none") return view("ended");
  // Without a web app plan the 'app' bucket holds only free-try words (less any held by a running free rewrite).
  return view("available", (await db.appAllowance(ws.id)).left);
}

export type TrialReserve = "ok" | "no_trial" | "busy" | "too_long";
/** Holds free-try words for one rewrite (see public.reserve_trial_credits). */
export async function reserveTrial(wsId: string, credits: number, jobId: string): Promise<TrialReserve> {
  const [{ reserve_trial_credits: r }] = await db.sql<{ reserve_trial_credits: TrialReserve }[]>`select public.reserve_trial_credits(${wsId}::uuid, ${credits}::bigint, ${jobId})`;
  return r;
}

export const TRIAL_TOO_LONG = `Your free try covers up to ${APP_TRIAL.words} words. Choose a plan to rewrite longer drafts.`;
export const TRIAL_NEEDS_OAUTH = `Free try needs Google or Microsoft sign-in. Sign in with one of them to rewrite up to ${APP_TRIAL.words} words free, or choose a plan on the Billing page.`;
