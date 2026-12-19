/**
 * Follow-up emails for people who signed up but haven't bought (the web app free try). The engine owns the state
 * (public.email_lifecycle) and the schedule; the website renders and sends each email (its React Email templates and
 * Resend) and reports back. Called only by the website's server, over /internal/v1 with `Authorization: Bearer
 * ${CRON_SECRET}` (server.ts):
 *   start        first sign-in (from /auth/callback): records consent, creates the row for a new account and claims the
 *                welcome email (T1) at once
 *   claim        the hourly cron: claims due rows with a lease (FOR UPDATE SKIP LOCKED, so two runs never take the same
 *                row), re-checks each against the account's current state and returns the emails to send now
 *   ack          the website's result per email: sent (advance the sequence) or failed (back off and retry, then stop)
 *   unsubscribe  the signed link in every email and the List-Unsubscribe one-click POST
 * Sequence (counted from the first sign-in): welcome (T1, transactional, always) → nudge (+1 day, only while the free
 * try is unused) → trial_done (≈1 hour after the free rewrite) → voice (+3 days) → proof (+6 days) → last (+10 days).
 * T2–T6 need marketing consent. Everything stops when the account buys any plan, unsubscribes, or is deleted (cascade).
 * At least 20 hours between two emails (48 after trial_done); T3 waits at least 6 hours after the previous email.
 * Payloads hold the address, a first name and numbers only, never any text the customer sent.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_TRIAL, type AppTrial, type TrialStatus } from "contract";
import * as db from "./db.ts";
import { config } from "./config.ts";
import { trialFor } from "./trial.ts";

export const LIFECYCLE_STEPS = ["welcome", "nudge", "trial_done", "voice", "proof", "last"] as const;
export type LifecycleStep = (typeof LIFECYCLE_STEPS)[number];
/** Scheduled steps in order, with their day offset from the first sign-in. */
const SCHEDULED = [["nudge", 1], ["voice", 3], ["proof", 6], ["last", 10]] as const;
type Scheduled = (typeof SCHEDULED)[number][0];
const H = 3_600_000, D = 24 * H;
/** The nudge only makes sense early: skipped if it can't go out within 3 days of sign-up. */
const NUDGE_UNTIL = 3 * D;
const GAP = 20 * H, GAP_AFTER_TRIAL_DONE = 48 * H, TRIAL_DONE_DELAY = H, TRIAL_DONE_MIN_GAP = 6 * H;
/** How long the website holds a claimed email before another run may take it. */
export const LEASE_SECONDS = 600;
/** Failed sends before the sequence stops for that address. */
export const MAX_ATTEMPTS = 6;

export type LifeRow = {
  user_id: string; workspace_id: string; created_at: Date; step: string; sent_steps: string[]; last_sent_at: Date | null; next_send_at: Date | null;
  marketing_opt_in: boolean; consent_required: boolean; consent_source: string | null; consent_at: Date | null; signup_country: string | null;
  unsubscribed_at: Date | null; stopped_at: Date | null; stop_reason: string | null; claim_token: string | null; claimed_until: Date | null;
  attempts: number; last_error: string | null;
};
export type LifeCtx = { hasPlan: boolean; trial: { status: TrialStatus; used_at: number | null } };
export type NextEmail = { kind: "send"; step: LifecycleStep; at: Date } | { kind: "stop"; reason: "purchased" | "unsubscribed" | "finished" } | { kind: "idle" };

/** What this row sends next, and when. Pure: the claim and the ack both re-run it against the account's current state. */
export function planNext(row: Pick<LifeRow, "created_at" | "step" | "sent_steps" | "last_sent_at" | "marketing_opt_in" | "unsubscribed_at">, ctx: LifeCtx, now = Date.now()): NextEmail {
  if (row.unsubscribed_at) return { kind: "stop", reason: "unsubscribed" };
  if (ctx.hasPlan) return { kind: "stop", reason: "purchased" };
  const sent = new Set(row.sent_steps);
  const created = new Date(row.created_at).getTime();
  if (!sent.has("welcome")) return { kind: "send", step: "welcome", at: new Date(created) };
  if (sent.has("last")) return { kind: "stop", reason: "finished" };
  // Without consent only the welcome goes out; a later opt-in (start with an explicit tick) re-plans the row.
  if (!row.marketing_opt_in) return { kind: "idle" };
  const last = row.last_sent_at ? new Date(row.last_sent_at).getTime() : created;
  const options: { step: LifecycleStep; at: number }[] = [];

  if (ctx.trial.used_at && !sent.has("trial_done")) options.push({ step: "trial_done", at: Math.max(ctx.trial.used_at * 1000 + TRIAL_DONE_DELAY, last + TRIAL_DONE_MIN_GAP) });

  const gap = row.step === "trial_done" ? GAP_AFTER_TRIAL_DONE : GAP;
  const reached = Math.max(-1, ...SCHEDULED.map(([s], i) => (sent.has(s) ? i : -1)));
  const open = SCHEDULED.filter(([s], i) => i > reached && !sent.has(s))
    // T2 only while the free try can still be used, and only early on.
    .filter(([s, day]) => s !== "nudge" || (ctx.trial.status === "available" && Math.max(created + day * D, last + gap) <= created + NUDGE_UNTIL));
  // After an outage, send the latest step that is due (earlier ones are skipped), never a burst.
  const due = open.filter(([, day]) => created + day * D <= now);
  const pick = due.at(-1) ?? open[0];
  if (pick) options.push({ step: pick[0] as Scheduled, at: Math.max(created + pick[1] * D, last + gap) });

  if (!options.length) return { kind: "stop", reason: "finished" };
  const next = options.reduce((a, b) => (b.at < a.at ? b : a));
  return { kind: "send", step: next.step, at: new Date(next.at) };
}

// ---------------------------------------------------------------- unsubscribe tokens

/** HMAC key for unsubscribe links, derived from the engine's long-lived secret salt (links keep working for years). */
const unsubKey = () => `${config.webhookSecretSalt}:lifecycle-unsubscribe-v1`;
const sig = (userId: string) => createHmac("sha256", unsubKey()).update(`unsubscribe:${userId}`).digest("base64url");
/** `<user id>.<signature>`: no email address in the link. */
export const unsubscribeToken = (userId: string) => `${userId}.${sig(userId)}`;
export function verifyUnsubscribeToken(token: string): string | null {
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(token.trim());
  if (!m) return null;
  const want = Buffer.from(sig(m[1])), got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? m[1] : null;
}

// ---------------------------------------------------------------- the payload the website renders

export type LifecycleEmail = {
  user_id: string; claim_token: string; step: LifecycleStep; to: string; first_name: string | null;
  unsubscribe_token: string; idempotency_key: string;
  trial: { status: TrialStatus; words: number; words_left: number };
};

type UserRow = { email: string | null; created_at: Date; meta: Record<string, unknown> | null };
const userOf = async (userId: string) => (await db.sql<UserRow[]>`select email, created_at, raw_user_meta_data meta from auth.users where id = ${userId}`)[0] ?? null;
/** A first name only, from what Google or Microsoft shared (never required). */
function firstName(meta: Record<string, unknown> | null): string | null {
  const pick = (k: string) => (typeof meta?.[k] === "string" ? (meta[k] as string).trim() : "");
  const name = pick("given_name") || pick("first_name") || pick("full_name").split(/\s+/)[0] || pick("name").split(/\s+/)[0];
  return name && name.length <= 40 && !/[@<>]/.test(name) ? name : null;
}

async function contextOf(row: LifeRow): Promise<{ ctx: LifeCtx; trial: AppTrial } | null> {
  const ws = await db.getWorkspace(row.workspace_id);
  if (!ws) return null;
  const trial = await trialFor(ws);
  return { ctx: { hasPlan: ws.plan !== "none" || ws.app_plan !== "none", trial: { status: trial.status, used_at: trial.used_at } }, trial };
}

/** Records the plan for a row this caller holds (claim token) and releases the claim. */
async function applyPlan(row: LifeRow, next: NextEmail, token: string | null) {
  const guard = token ? db.sql`and claim_token = ${token}` : db.sql`and claim_token is null`;
  if (next.kind === "stop") {
    await db.sql`update email_lifecycle set stopped_at = coalesce(stopped_at, now()), stop_reason = coalesce(stop_reason, ${next.reason}), next_send_at = null,
      claim_token = null, claimed_until = null where user_id = ${row.user_id} ${guard}`;
  } else {
    await db.sql`update email_lifecycle set next_send_at = ${next.kind === "send" ? next.at : null}, claim_token = null, claimed_until = null
      where user_id = ${row.user_id} ${guard}`;
  }
}

/**
 * Claims up to `limit` due rows (or one user's row) and returns the emails to send now. Rows that turn out not to be due
 * (a plan was bought, consent is missing, the next step is later) are re-scheduled or stopped and not returned.
 */
export async function claim(limit = 25, opts: { userId?: string } = {}): Promise<LifecycleEmail[]> {
  const rows = await db.sql<LifeRow[]>`
    update email_lifecycle l set claim_token = gen_random_uuid(), claimed_until = now() + make_interval(secs => ${LEASE_SECONDS})
    where l.user_id in (
      select user_id from email_lifecycle
      where next_send_at <= now() and stopped_at is null and unsubscribed_at is null and (claimed_until is null or claimed_until < now())
        ${opts.userId ? db.sql`and user_id = ${opts.userId}` : db.sql``}
      order by next_send_at limit ${Math.max(1, Math.min(100, limit))}
      for update skip locked
    ) returning l.*`;
  const out: LifecycleEmail[] = [];
  for (const row of rows) {
    const c = await contextOf(row);
    const user = await userOf(row.user_id);
    const next: NextEmail = c && user?.email ? planNext(row, c.ctx) : { kind: "stop", reason: "finished" };
    if (next.kind === "send" && next.at.getTime() <= Date.now() && c && user?.email) {
      out.push({
        user_id: row.user_id, claim_token: row.claim_token!, step: next.step, to: user.email, first_name: firstName(user.meta),
        unsubscribe_token: unsubscribeToken(row.user_id), idempotency_key: `lifecycle-${row.user_id}-${next.step}`,
        trial: { status: c.trial.status, words: APP_TRIAL.words, words_left: c.trial.words_left },
      });
    } else {
      await applyPlan(row, next, row.claim_token);
    }
  }
  return out;
}

export type AckResult = { user_id: string; claim_token: string; step: LifecycleStep; ok: boolean; error?: string };

/** Records what the website did with each claimed email. Only the claim holder can; a stale or repeated ack does nothing. */
export async function ack(results: AckResult[]): Promise<{ recorded: number }> {
  let recorded = 0;
  for (const r of results) {
    if (r.ok) {
      const [row] = await db.sql<LifeRow[]>`update email_lifecycle set step = ${r.step},
          sent_steps = case when ${r.step} = any(sent_steps) then sent_steps else array_append(sent_steps, ${r.step}) end,
          last_sent_at = now(), attempts = 0, last_error = null
        where user_id = ${r.user_id} and claim_token = ${r.claim_token} returning *`;
      if (!row) continue;
      recorded++;
      const c = await contextOf(row);
      await applyPlan(row, c ? planNext(row, c.ctx) : { kind: "stop", reason: "finished" }, r.claim_token);
    } else {
      // Back off 30 minutes per failed attempt (at most 6 hours); stop after MAX_ATTEMPTS. Provider error text only.
      const n = await db.sql`update email_lifecycle set attempts = attempts + 1, last_error = ${String(r.error ?? "send failed").slice(0, 300)},
          next_send_at = case when attempts + 1 >= ${MAX_ATTEMPTS} then null else now() + least((attempts + 1) * interval '30 minutes', interval '6 hours') end,
          stopped_at = case when attempts + 1 >= ${MAX_ATTEMPTS} then now() else stopped_at end,
          stop_reason = case when attempts + 1 >= ${MAX_ATTEMPTS} then 'undeliverable' else stop_reason end,
          claim_token = null, claimed_until = null
        where user_id = ${r.user_id} and claim_token = ${r.claim_token}`;
      recorded += n.count;
    }
  }
  return { recorded };
}

export type StartInput = {
  userId: string;
  /** Two-letter country from the hosting edge, or null. */
  country: string | null;
  /** EU/EEA/UK/CH (or unknown country): marketing emails need an explicit tick. Decided by the website. */
  consentRequired: boolean;
  /** The signup or consent-step checkbox: true = ticked, false = unticked, null = not shown. */
  marketing: boolean | null;
  source: "signup_checkbox" | "consent_step" | null;
};
/** Accounts first seen this long after they were created are not new sign-ups: they get no sequence. */
const NEW_ACCOUNT_MS = D;

/**
 * Sign-in: records consent and, for a new account, starts the sequence and claims the welcome email. Safe to call on
 * every sign-in: the row is created once, consent is only ever added by an explicit tick, and a claim is held once.
 */
export async function start(input: StartInput): Promise<{ trial: AppTrial; started: boolean; email: LifecycleEmail | null }> {
  const ws = await db.ensureWorkspace(input.userId);
  const trial = await trialFor(ws);
  const user = await userOf(input.userId);
  if (!user) return { trial, started: false, email: null };
  const optIn = input.marketing === true || (!input.consentRequired && input.marketing !== false);
  const source = input.marketing === true ? (input.source ?? "signup_checkbox") : optIn ? "default_notice" : null;
  const country = input.country && /^[A-Z]{2}$/.test(input.country) ? input.country : null;
  let started = false;
  if (Date.now() - new Date(user.created_at).getTime() <= NEW_ACCOUNT_MS) {
    const r = await db.sql`insert into email_lifecycle (user_id, workspace_id, marketing_opt_in, consent_required, consent_source, consent_at, signup_country, next_send_at)
      values (${input.userId}, ${ws.id}, ${optIn}, ${input.consentRequired}, ${source}, ${optIn ? db.sql`now()` : null}, ${country}, now())
      on conflict (user_id) do nothing`;
    started = r.count > 0;
  }
  if (!started && input.marketing === true) {
    // A later explicit tick (e.g. the consent step after an email-link sign-up) opts in, unless they unsubscribed.
    await db.sql`update email_lifecycle set marketing_opt_in = true, consent_source = ${input.source ?? "signup_checkbox"}, consent_at = now(),
        next_send_at = coalesce(next_send_at, now())
      where user_id = ${input.userId} and not marketing_opt_in and unsubscribed_at is null and stopped_at is null`;
  }
  const [email] = await claim(1, { userId: input.userId });
  return { trial, started, email: email ?? null };
}

/** One-click unsubscribe. True for any valid token (also when there is no row: nothing to stop). */
export async function unsubscribe(token: string): Promise<boolean> {
  const userId = verifyUnsubscribeToken(token);
  if (!userId) return false;
  await db.sql`update email_lifecycle set unsubscribed_at = coalesce(unsubscribed_at, now()), marketing_opt_in = false, next_send_at = null,
      stopped_at = coalesce(stopped_at, now()), stop_reason = coalesce(stop_reason, 'unsubscribed'), claim_token = null, claimed_until = null
    where user_id = ${userId}`;
  return true;
}

// ---------------------------------------------------------------- the internal API's shared secret

/** CRON_SECRET (the same value as on the website). Internal routes answer 503 until it is set (at least 32 characters). */
export function internalAuthorized(header: string | undefined): "ok" | "unauthorized" | "unconfigured" {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 32) return "unconfigured";
  const got = Buffer.from(/^Bearer\s+(.+)$/i.exec(header ?? "")?.[1]?.trim() ?? "");
  const want = Buffer.from(secret);
  return got.length === want.length && timingSafeEqual(got, want) ? "ok" : "unauthorized";
}
