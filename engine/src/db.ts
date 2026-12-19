/**
 * Postgres access for the API: keys, workspaces, credits, jobs and events, request logs, voices, webhooks, idempotency.
 * The engine connects as the database owner (RLS bypassed); every query is scoped by workspace_id explicitly.
 */
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { APP_OVERAGE, APP_PLANS, OVERAGE, PLANS, type BillingPeriod, type WorkspaceAppPlan, type WorkspacePlan } from "contract";
import { config } from "./config.ts";

export const sql = postgres(config.db.url, { ...(process.env.NODE_ENV === "production" ? { ssl: { rejectUnauthorized: true, ...(process.env.DATABASE_CA_PATH ? { ca: readFileSync(process.env.DATABASE_CA_PATH, "utf8") } : {}) } } : {}), max: 10, idle_timeout: 30, connect_timeout: 5, connection: { statement_timeout: 10000 }, onnotice: () => {} });
export type Sql = typeof sql;
/** A connection or an open transaction. */
type Q = postgres.ISql<{}>;
type Json = Parameters<Sql["json"]>[0];
const j = (v: unknown) => sql.json(v as Json);

export const id = (prefix: string) => prefix + "_" + randomBytes(10).toString("base64url");
const secs = (d: Date | null | undefined) => (d ? Math.floor(new Date(d).getTime() / 1000) : null);

// ---------------------------------------------------------------- workspaces, allowance words and overage

export type WorkspaceRow = {
  id: string; owner_id: string; name: string; plan: WorkspacePlan; webhook_secret: string; hard_limit: boolean; alert_thresholds: number[]; plan_renews_at: Date;
  billing_interval: BillingPeriod | null; subscription_status: string | null; stripe_customer_id: string | null; stripe_subscription_id: string | null;
  period_started_at: Date; overage_enabled: boolean; overage_cap_usd: number;
  /** The web app subscription (a separate product with its own allowance, period and pay as you go). */
  app_plan: WorkspaceAppPlan; app_billing_interval: BillingPeriod | null; app_subscription_status: string | null; app_stripe_subscription_id: string | null;
  app_plan_renews_at: Date; app_period_started_at: Date; app_overage_enabled: boolean; app_overage_cap_usd: number;
  /** The web app free try (contract APP_TRIAL; engine/src/trial.ts): granted, charged (used) and ended times. */
  trial_granted_at: Date | null; trial_used_at: Date | null; trial_ended_at: Date | null;
};
const WS_COLS = sql`id, owner_id, name, plan, webhook_secret, hard_limit, alert_thresholds, plan_renews_at, billing_interval, subscription_status,
  stripe_customer_id, stripe_subscription_id, period_started_at, overage_enabled, overage_cap_usd,
  app_plan, app_billing_interval, app_subscription_status, app_stripe_subscription_id, app_plan_renews_at, app_period_started_at, app_overage_enabled, app_overage_cap_usd,
  trial_granted_at, trial_used_at, trial_ended_at`;

export async function ensureWorkspace(ownerId: string): Promise<WorkspaceRow> {
  const [{ ensure_workspace: wsId }] = await sql`select public.ensure_workspace(${ownerId}::uuid)`;
  return (await getWorkspace(wsId))!;
}

export async function getWorkspace(wsId: string): Promise<WorkspaceRow | null> {
  const [w] = await sql<WorkspaceRow[]>`select ${WS_COLS} from workspaces where id = ${wsId}`;
  return w ?? null;
}

export async function updateWorkspace(wsId: string, patch: { name?: string; hard_limit?: boolean; alert_thresholds?: number[]; overage_enabled?: boolean; overage_cap_usd?: number; app_overage_enabled?: boolean; app_overage_cap_usd?: number }) {
  const cols = Object.entries(patch).filter(([, v]) => v !== undefined).map(([k]) => k);
  if (cols.length) await sql`update workspaces set ${sql(patch as never, cols as never)} where id = ${wsId}`;
  return getWorkspace(wsId);
}

/** Plan words left this period (never negative: overage is tracked separately). */
export async function balance(wsId: string) {
  const [b] = await sql<{ plan_credits: string }[]>`select plan_credits from credit_balances where workspace_id = ${wsId}`;
  return { plan_words: Math.max(0, Number(b?.plan_credits ?? 0)) };
}

/** Pay-as-you-go usage in the current allowance period: charged plus reserved for running jobs. */
export async function overageThisPeriod(wsId: string) {
  const [o] = await sql<{ words: string; cents: string }[]>`
    select coalesce(sum(c.words), 0) words, coalesce(sum(c.amount_cents), 0) cents from overage_charges c join workspaces w on w.id = c.workspace_id
    where c.workspace_id = ${wsId} and c.period_start = w.period_started_at and c.state <> 'released'`;
  return { words: Number(o?.words ?? 0), cents: Number(o?.cents ?? 0) };
}

/**
 * Holds allowance words for a job before any work starts: plan words first, then pay-as-you-go words if the workspace
 * turned it on and the charge keeps it within its monthly cap. False = refuse the request (402); nothing is held.
 */
export async function reserveCredits(wsId: string, credits: number, jobId: string): Promise<boolean> {
  if (credits <= 0) return true;
  const [{ reserve_credits: ok }] = await sql`select public.reserve_credits(${wsId}::uuid, ${credits}::bigint, ${jobId}, ${OVERAGE.cents_per_1k}::int)`;
  return ok;
}

/** Returns the reservation and charges what the job actually used (0 for a failed job), exactly once. */
export async function settleCredits(wsId: string, jobId: string, actual: number) {
  await sql`select public.settle_credits(${wsId}::uuid, ${jobId}, ${Math.max(0, Math.ceil(actual))}::bigint, ${OVERAGE.cents_per_1k}::int)`;
}

/**
 * After a charge: if plan usage crossed one of the workspace's alert thresholds this period, record it and return the
 * thresholds that newly fired (each fires once per period).
 */
export async function crossedThresholds(wsId: string): Promise<{ thresholds: number[]; percent: number }> {
  const w = await getWorkspace(wsId);
  if (!w) return { thresholds: [], percent: 0 };
  const total = PLANS[w.plan].words;
  if (total <= 0) return { thresholds: [], percent: 0 };
  const [{ pct, thresholds, sent }] = await sql<{ pct: number; thresholds: number[]; sent: number[] }[]>`
    select public.plan_used_percent(${wsId}::uuid, ${total}::bigint) pct, alert_thresholds thresholds, alerts_sent sent from workspaces where id = ${wsId}`;
  const fired = thresholds.filter((t) => pct >= t && !sent.includes(t));
  if (fired.length) await sql`update workspaces set alerts_sent = alerts_sent || ${fired}::int[] where id = ${wsId}`;
  return { thresholds: fired, percent: pct };
}

/**
 * Monthly allowance reset on the renewal date. Stripe's invoice.paid drives it for monthly subscriptions (words only
 * after payment); this timer drives it for annual subscriptions (billed yearly, reset monthly) while the subscription
 * is active, and for plans assigned without Stripe. Each reset starts a new overage period.
 */
export async function refillDuePlans() {
  const due = await sql<{ id: string; plan: WorkspacePlan }[]>`select id, plan from workspaces
    where plan_renews_at <= now() and plan <> 'none'
      and (stripe_subscription_id is null or (billing_interval = 'annual' and subscription_status in ('active', 'trialing')))
    limit 100`;
  for (const w of due) {
    await sql.begin(async (tx) => {
      const [locked] = await tx<{ plan: WorkspacePlan }[]>`select plan from workspaces where id = ${w.id} and plan_renews_at <= now() for no key update`;
      if (!locked || locked.plan === "none") return;
      await tx`select public.refill_plan(${w.id}::uuid, ${PLANS[locked.plan].words}::bigint)`;
      await tx`update workspaces set alerts_sent = '{}', plan_renews_at = plan_renews_at + interval '1 month' where id = ${w.id}`;
    });
  }
  return due.length;
}

// ---------------------------------------------------------------- web app allowance (bucket 'app')

/**
 * The web app allowance this period: words granted since the period started (the refill, plus any upgrade difference),
 * what is left (negative only inside Unlimited's fair-use overdraft) and what has been used (reservations included).
 */
export async function appAllowance(wsId: string) {
  const [r] = await sql<{ granted: string; left: string }[]>`
    select coalesce(sum(l.credits) filter (where l.kind = 'grant' and l.created_at >= w.app_period_started_at), 0) granted, coalesce(sum(l.credits), 0) "left"
    from workspaces w left join credit_ledger l on l.workspace_id = w.id and l.bucket = 'app' where w.id = ${wsId} group by w.id`;
  const granted = Number(r?.granted ?? 0), left = Number(r?.left ?? 0);
  return { total: granted, left, used: Math.max(0, granted - left) };
}

/** Web app pay-as-you-go usage in the current web app period: charged plus reserved for running jobs. */
export async function appOverageThisPeriod(wsId: string) {
  const [o] = await sql<{ words: string; cents: string }[]>`
    select coalesce(sum(c.words), 0) words, coalesce(sum(c.amount_cents), 0) cents from overage_charges c join workspaces w on w.id = c.workspace_id
    where c.workspace_id = ${wsId} and c.product = 'app' and c.period_start = w.app_period_started_at and c.state <> 'released'`;
  return { words: Number(o?.words ?? 0), cents: Number(o?.cents ?? 0) };
}

/** Holds web app words for a job (allowance first, then pay as you go within the cap). `overdraft`: Unlimited only. */
export async function reserveAppCredits(wsId: string, credits: number, jobId: string, overdraft = 0): Promise<boolean> {
  if (credits <= 0) return true;
  const [{ reserve_app_credits: ok }] = await sql`select public.reserve_app_credits(${wsId}::uuid, ${credits}::bigint, ${jobId}, ${APP_OVERAGE.cents_per_1k}::int, ${Math.max(0, overdraft)}::bigint)`;
  return ok;
}

/** Settles a web app job's reservation once (normally done by the runner when the job ends). */
export async function settleAppCredits(wsId: string, jobId: string, actual: number) {
  await sql`select public.settle_app_credits(${wsId}::uuid, ${jobId}, ${Math.max(0, Math.ceil(actual))}::bigint, ${APP_OVERAGE.cents_per_1k}::int)`;
}

/**
 * Monthly reset of web app allowances, like refillDuePlans: Stripe's invoice.paid drives monthly subscriptions; this
 * timer drives annual ones (billed yearly, reset monthly) while active, and plans assigned without Stripe.
 */
export async function refillDueAppPlans() {
  const due = await sql<{ id: string }[]>`select id from workspaces
    where app_plan_renews_at <= now() and app_plan <> 'none'
      and (app_stripe_subscription_id is null or (app_billing_interval = 'annual' and app_subscription_status in ('active', 'trialing')))
    limit 100`;
  for (const w of due) {
    await sql.begin(async (tx) => {
      const [locked] = await tx<{ app_plan: WorkspaceAppPlan }[]>`select app_plan from workspaces where id = ${w.id} and app_plan_renews_at <= now() for no key update`;
      if (!locked || locked.app_plan === "none") return;
      await tx`select public.refill_app_plan(${w.id}::uuid, ${APP_PLANS[locked.app_plan].words}::bigint)`;
      await tx`update workspaces set app_plan_renews_at = app_plan_renews_at + interval '1 month' where id = ${w.id}`;
    });
  }
  return due.length;
}

// ---------------------------------------------------------------- API keys

export const hashKey = (secret: string) => createHash("sha256").update(config.webhookSecretSalt + ":" + secret).digest("hex");

export type KeyRow = { id: string; workspace_id: string; name: string; env: "test" | "live"; prefix: string; scopes: string[]; rpm: number; created_at: Date; last_used_at: Date | null; revoked_at: Date | null };

export async function createKey(wsId: string, name: string, env: "test" | "live", scopes: string[]) {
  const secret = `sk_${env}_` + randomBytes(24).toString("base64url");
  const row = { id: id("key"), workspace_id: wsId, name, env, prefix: secret.slice(0, 12) + "…" + secret.slice(-4), hash: hashKey(secret), scopes };
  await sql`insert into api_keys ${sql(row)}`;
  return { ...(await getKey(wsId, row.id))!, secret };
}

export async function findKeyBySecret(secret: string) {
  const [k] = await sql<(KeyRow & { plan: WorkspacePlan })[]>`
    select k.id, k.workspace_id, k.name, k.env, k.prefix, k.scopes, k.rpm, k.created_at, k.last_used_at, k.revoked_at, w.plan
    from api_keys k join workspaces w on w.id = k.workspace_id where k.hash = ${hashKey(secret)}`;
  return k ?? null;
}

export async function touchKey(keyId: string) {
  await sql`update api_keys set last_used_at = now() where id = ${keyId} and (last_used_at is null or last_used_at < now() - interval '1 minute')`;
}

export async function getKey(wsId: string, keyId: string) {
  const [k] = await sql<KeyRow[]>`select id, workspace_id, name, env, prefix, scopes, rpm, created_at, last_used_at, revoked_at from api_keys where workspace_id = ${wsId} and id = ${keyId}`;
  return k ?? null;
}

export const listKeys = (wsId: string) =>
  sql<KeyRow[]>`select id, workspace_id, name, env, prefix, scopes, rpm, created_at, last_used_at, revoked_at from api_keys where workspace_id = ${wsId} order by created_at desc`;

export async function revokeKey(wsId: string, keyId: string) {
  const r = await sql`update api_keys set revoked_at = now() where workspace_id = ${wsId} and id = ${keyId} and revoked_at is null`;
  return r.count > 0;
}

export const keyView = (k: KeyRow, secret?: string) => ({
  id: k.id, object: "api_key" as const, name: k.name, env: k.env, prefix: k.prefix, scopes: k.scopes,
  created: secs(k.created_at)!, last_used: secs(k.last_used_at), revoked: secs(k.revoked_at), ...(secret ? { secret } : {}),
});

// ---------------------------------------------------------------- jobs and events

export type JobType = "rewrite" | "detection" | "voice";
/** Which product a job belongs to: the API (keys, dashboard playground) or the web app (allowance bucket 'app'). */
export type Product = "api" | "app";
export type JobRow = {
  id: string; workspace_id: string; key_id: string | null; env: "test" | "live"; type: JobType; status: "queued" | "running" | "succeeded" | "failed";
  request: Record<string, unknown>; result: Record<string, unknown> | null; error: Record<string, unknown> | null; progress: { stage: string | null; done: number; total: number } | null;
  webhook_url: string | null; estimated_seconds: number | null; credits_reserved: number; billing_kind: "rewrite" | "detect" | null;
  created_at: Date; started_at: Date | null; completed_at: Date | null; next_attempt_at: Date; retry_count: number;
  result_deleted_at: Date | null; result_deleted_reason: "fetched" | "delivered" | "expired" | null;
  lease_owner: string | null; lease_token: string; lease_expires_at: Date | null; settled_at: Date | null;
  /** Capacity waits (bounded by the deadline only). retry_count = failed attempts (bounded by JOB_MAX_ATTEMPTS). */
  defer_count: number;
  product: Product;
  /** Queue priority fixed at creation (lower runs first); null = from the API plan. */
  priority: number | null;
  /** A web app rewrite paid for by the free try (its words come from the try, not a plan). */
  trial: boolean;
  /** Metadata retained after the result text is deleted; null for legacy jobs. */
  words_processed: number | null;
};

export async function createJob(row: { id: string; workspace_id: string; key_id: string | null; env: "test" | "live"; type: JobType; request: unknown; webhook_url?: string | null; estimated_seconds?: number; credits_reserved?: number; billing_kind?: "rewrite" | "detect" | null; product?: Product; priority?: number | null; trial?: boolean }) {
  await sql`insert into jobs (id, workspace_id, key_id, env, type, request, webhook_url, estimated_seconds, credits_reserved, billing_kind, product, priority, trial)
    values (${row.id}, ${row.workspace_id}, ${row.key_id}, ${row.env}, ${row.type}, ${j(row.request)}, ${row.webhook_url ?? null}, ${row.estimated_seconds ?? null}, ${row.credits_reserved ?? 0}, ${row.billing_kind ?? null}, ${row.product ?? "api"}, ${row.priority ?? null}, ${row.trial ?? false})`;
  await addEvent(row.id, "job.queued", null, {});
}

/** Identifies this engine process in jobs.lease_owner (diagnostics only; the lease token does the fencing). */
export const PROCESS_ID = `${hostname()}:${process.pid}:${randomBytes(3).toString("hex")}`;

/**
 * A claim on a running job: its id and the lease token the claim was given. Every write a runner makes for the job
 * checks both, so after the lease expired and another process claimed the job (token + 1), or the job was failed or
 * re-queued, a stale process's writes do nothing.
 */
export type Fence = { jobId: string; token: string };
export const fenceOf = (job: Pick<JobRow, "id" | "lease_token">): Fence => ({ jobId: job.id, token: String(job.lease_token) });
const deadlineSecs = () => config.jobs.deadlineMinutes * 60;

/**
 * Claims the oldest due queued job and gives it a lease (owner, a new token, an expiry). SKIP LOCKED lets several
 * engine processes share the queue; a job can only be claimed while queued, so two claims of one job are impossible.
 * Jobs past their deadline are left for the recovery sweep to fail. `jobId`/`anyTime` target one job (tests, tools).
 */
export async function claimJob(opts: { owner?: string; jobId?: string; anyTime?: boolean } = {}): Promise<JobRow | null> {
  // Plan priority first (Ultra, Pro, Basic, then test keys), then oldest due.
  const [job] = await sql<JobRow[]>`
    update jobs set status = 'running', started_at = now(), lease_owner = ${opts.owner ?? PROCESS_ID}, lease_token = lease_token + 1,
      lease_expires_at = now() + make_interval(secs => ${config.jobs.leaseSeconds})
    where status = 'queued' and id = (
      select j.id from jobs j join workspaces w on w.id = j.workspace_id
      where j.status = 'queued' ${opts.anyTime ? sql`` : sql`and j.next_attempt_at <= now()`}
        and j.created_at > now() - make_interval(secs => ${deadlineSecs()}) ${opts.jobId ? sql`and j.id = ${opts.jobId}` : sql``}
      order by case when j.env = 'test' then 3 when j.priority is not null then j.priority when w.plan = 'api-ultra' then 0 when w.plan = 'api-pro' then 1 else 2 end, j.next_attempt_at, j.created_at
      for update of j skip locked limit 1
    ) returning *`;
  return job ?? null;
}

/** Extends the lease while this process still holds it. `overdue` = the job has passed its deadline. */
export async function renewLease(f: Fence): Promise<{ held: boolean; overdue: boolean }> {
  const [r] = await sql<{ overdue: boolean }[]>`update jobs set lease_expires_at = now() + make_interval(secs => ${config.jobs.leaseSeconds})
    where id = ${f.jobId} and lease_token = ${f.token} and status = 'running'
    returning created_at < now() - make_interval(secs => ${deadlineSecs()}) as overdue`;
  return r ? { held: true, overdue: r.overdue } : { held: false, overdue: false };
}

/** Gives a lease up early (shutdown): the recovery sweep re-queues the job without waiting for expiry. */
export async function releaseLease(f: Fence) {
  await sql`update jobs set lease_expires_at = now() where id = ${f.jobId} and lease_token = ${f.token} and status = 'running'`;
}

/** Runs `fn` in a transaction only while the claim still holds (row share-locked, so a new claim waits for it). */
async function whileHeld<T>(f: Fence, fn: (tx: Q) => Promise<T>): Promise<{ held: true; value: T } | { held: false }> {
  return sql.begin(async (tx) => {
    const [own] = await tx`select 1 from jobs where id = ${f.jobId} and lease_token = ${f.token} and status = 'running' for share`;
    if (!own) return { held: false as const };
    return { held: true as const, value: await fn(tx) };
  }) as Promise<{ held: true; value: T } | { held: false }>;
}

export async function getJob(wsId: string, jobId: string) {
  const [job] = await sql<JobRow[]>`select * from jobs where workspace_id = ${wsId} and id = ${jobId}`;
  return job ?? null;
}

/** With a fence, writes only while the claim holds; returns false when it no longer does. */
export async function setProgress(jobId: string, progress: { stage: string | null; done: number; total: number }, fence?: Fence): Promise<boolean> {
  const r = await sql`update jobs set progress = ${j(progress)} where id = ${jobId}
    ${fence ? sql`and lease_token = ${fence.token} and status = 'running'` : sql``}`;
  return r.count > 0;
}

/**
 * Stores the outcome and deletes the job's input (the customer's text) and saved steps in the same transaction.
 * Unfenced (tests, tools). The runner ends jobs with completeJob / failJobTerminal, which check the lease.
 */
export async function finishJob(jobId: string, status: "succeeded" | "failed", result: unknown, error: unknown) {
  await sql.begin(async (tx) => {
    await tx`update jobs set status = ${status}, result = ${result ? j(result) : null}, error = ${error ? j(error) : null}, completed_at = now(),
      request = '{}'::jsonb, lease_owner = null, lease_expires_at = null where id = ${jobId}`;
    await tx`delete from job_steps where job_id = ${jobId}`;
  });
}

export type JobEnding = { status: "succeeded" | "failed"; result: unknown; error: unknown; billed: number; words: number };
/** The webhook event for a finished job, built from the final row (the runner's jobView), or null for none. */
export type EndingEvent = (final: JobRow) => { type: string; payload: unknown } | null;

/**
 * One transaction ends a job: settle credits (once: settled_at plus the ledger's own receipt check), store the
 * outcome, delete the input and saved steps, record the outcome on the request log, add the job.succeeded /
 * job.failed event and queue the webhook deliveries. A new lease token fences out any process still working on it.
 */
async function endLocked(tx: Q, job: JobRow, end: JobEnding, event: EndingEvent): Promise<JobRow> {
  if (job.credits_reserved > 0 && !job.settled_at) {
    // Never charge more than was reserved up front (the pipeline's own word count can differ slightly).
    const charge = Math.max(0, Math.ceil(Math.min(end.billed, Number(job.credits_reserved))));
    if (job.product === "app") await tx`select public.settle_app_credits(${job.workspace_id}::uuid, ${job.id}, ${charge}::bigint, ${APP_OVERAGE.cents_per_1k}::int)`;
    else await tx`select public.settle_credits(${job.workspace_id}::uuid, ${job.id}, ${charge}::bigint, ${OVERAGE.cents_per_1k}::int)`;
    // A charged free-try rewrite uses the try up (a fidelity failure charges 0 and leaves it unused, as for a plan).
    if (job.trial && charge > 0) await tx`select public.finish_trial(${job.workspace_id}::uuid)`;
  }
  const [final] = await tx<JobRow[]>`update jobs set status = ${end.status}, result = ${end.result ? j(end.result) : null}, error = ${end.error ? j(end.error) : null},
    completed_at = now(), words_processed = ${end.words}, request = '{}'::jsonb, settled_at = coalesce(settled_at, now()), lease_owner = null, lease_expires_at = null, lease_token = lease_token + 1
    where id = ${job.id} returning *`;
  await tx`delete from job_steps where job_id = ${job.id}`;
  await recordJobOutcome(job.id, end.status, end.status === "failed" ? (end.error as { code?: string })?.code ?? null : null, end.words, tx);
  await tx`insert into job_events (job_id, type, stage, data) values (${job.id}, ${end.status === "succeeded" ? "job.succeeded" : "job.failed"}, null,
    ${j(end.status === "failed" ? { code: (end.error as { code?: string })?.code ?? null } : {})})`;
  // Web app jobs are collected by the signed-in page only: they never go to the workspace's API webhook endpoints.
  const evt = final.product === "app" ? null : event(final);
  if (evt) await enqueueDeliveries(final.workspace_id, evt.type, evt.payload, final.webhook_url, final.id, tx);
  return final;
}

/** Ends a job this process holds. Null = the claim was lost (re-queued, reclaimed or failed elsewhere): nothing written. */
export async function completeJob(f: Fence, end: JobEnding, event: EndingEvent): Promise<JobRow | null> {
  return sql.begin(async (tx) => {
    const [job] = await tx<JobRow[]>`select * from jobs where id = ${f.jobId} and lease_token = ${f.token} and status = 'running' for update`;
    return job ? endLocked(tx, job, end, event) : null;
  }) as Promise<JobRow | null>;
}

/**
 * Fails an unfinished job for good (deadline passed, attempts used up): releases its reservation with nothing
 * billed, deletes its input and steps and fires job.failed. Allowed for the holder of `fence`, or for anyone when the
 * job is queued or its lease has expired. Null = someone else finished or holds it.
 */
export async function failJobTerminal(jobId: string, error: Record<string, unknown>, event: EndingEvent, fence?: Fence): Promise<JobRow | null> {
  return sql.begin(async (tx) => {
    const [job] = await tx<JobRow[]>`select * from jobs where id = ${jobId} and (status = 'queued' or (status = 'running' and
      ${fence ? sql`(lease_token = ${fence.token} or lease_expires_at < now())` : sql`lease_expires_at < now()`})) for update`;
    if (!job) return null;
    if (job.type === "voice") await tx`update voices set status = 'failed', traits = null, baseline = null, style_card = null, error = ${String(error.message ?? "").slice(0, 300)}
      where id = ${(job.request as { voice_id?: string }).voice_id ?? ""} and deleted_at is null and status = 'processing'`;
    return endLocked(tx, job, { status: "failed", result: null, error, billed: 0, words: 0 }, event);
  }) as Promise<JobRow | null>;
}

/** Running jobs whose lease expired (their process stopped renewing it). */
export const expiredLeases = (limit = 100) =>
  sql<{ id: string; retry_count: number; overdue: boolean }[]>`select id, retry_count, created_at < now() - make_interval(secs => ${deadlineSecs()}) as overdue
    from jobs where status = 'running' and lease_expires_at < now() order by lease_expires_at limit ${limit}`;

/** Queued jobs past their deadline (never ran, or waited too long for capacity). */
export const overdueQueued = (limit = 100) =>
  sql<{ id: string }[]>`select id from jobs where status = 'queued' and created_at < now() - make_interval(secs => ${deadlineSecs()}) order by created_at limit ${limit}`;

/** Re-queues a job whose lease expired, counting the attempt. Only the first of several sweeping processes wins. */
export async function requeueExpired(jobId: string): Promise<boolean> {
  return sql.begin(async (tx) => {
    const [job] = await tx<{ retry_count: number }[]>`update jobs set status = 'queued', started_at = null, progress = null, lease_owner = null, lease_expires_at = null,
      retry_count = retry_count + 1, next_attempt_at = greatest(next_attempt_at, now())
      where id = ${jobId} and status = 'running' and lease_expires_at < now() returning retry_count`;
    if (!job) return false;
    await tx`insert into job_events (job_id, type, stage, data) values (${jobId}, 'job.queued', null, ${j({ reason: "lease_expired", attempt: job.retry_count + 1, note: "Resuming from saved steps; no credits have been charged." })})`;
    return true;
  }) as Promise<boolean>;
}

/** Results are held at most this long after a job finishes, then deleted even if never collected. */
export const RESULT_TTL_MINUTES = 60;

/** True once a finished job's result (or failure detail) has been delivered, fetched or expired and deleted. */
export const resultGone = (job: JobRow) =>
  (job.status === "succeeded" || job.status === "failed") &&
  (job.result_deleted_at !== null || (job.completed_at !== null && Date.now() - new Date(job.completed_at).getTime() > RESULT_TTL_MINUTES * 60_000));

/**
 * Deletes a finished job's result once it has been handed over (fetched, streamed, answered synchronously or delivered
 * by webhook) or has expired. Failed jobs keep a text-free error (type, code, message) for the dashboard.
 */
export async function deleteJobResult(jobId: string, reason: "fetched" | "delivered" | "expired") {
  await sql`update jobs set result = null, error = public.text_free_error(error), result_deleted_at = now(), result_deleted_reason = ${reason}
    where id = ${jobId} and status in ('succeeded', 'failed') and result_deleted_at is null`;
}

/**
 * Puts a running job back in the queue after a delay, keeping its reservation and saved steps (the next attempt
 * resumes). The delay survives API restarts. `counter`: "defer" = waiting for capacity (defer_count, bounded by the
 * deadline only); "attempt" = the attempt failed (retry_count, bounded by JOB_MAX_ATTEMPTS). With a fence, only while
 * the claim holds; returns whether it was re-queued.
 */
export async function deferJob(jobId: string, delaySeconds: number, fence?: Fence, queuedEvent?: Record<string, unknown>, counter: "defer" | "attempt" = "defer"): Promise<boolean> {
  return sql.begin(async (tx) => {
    const r = await tx`update jobs set status = 'queued', started_at = null, progress = null, lease_owner = null, lease_expires_at = null,
      next_attempt_at = now() + make_interval(secs => ${delaySeconds}),
      ${counter === "defer" ? tx`defer_count = defer_count + 1` : tx`retry_count = retry_count + 1`}
      where id = ${jobId} and status = 'running' ${fence ? sql`and lease_token = ${fence.token}` : sql``}`;
    if (r.count && queuedEvent) await tx`insert into job_events (job_id, type, stage, data) values (${jobId}, 'job.queued', null, ${j(queuedEvent)})`;
    return r.count > 0;
  }) as Promise<boolean>;
}

export async function jobsInFlight(wsId: string, product?: Product) {
  const [{ n }] = await sql<{ n: string }[]>`select count(*) n from jobs where workspace_id = ${wsId} and status in ('queued', 'running') ${product ? sql`and product = ${product}` : sql``}`;
  return Number(n);
}

export const listJobs = (wsId: string, limit = 50, env?: "test" | "live") =>
  sql<JobRow[]>`select id, workspace_id, key_id, env, type, status, progress, estimated_seconds, created_at, started_at, completed_at, public.text_free_error(error) error,
    result_deleted_at, result_deleted_reason from jobs where workspace_id = ${wsId} and product = 'api' ${env ? sql`and env = ${env}` : sql``} order by created_at desc limit ${limit}`;

export type EventRow = { id: string; job_id: string; type: string; stage: string | null; data: Record<string, unknown> | null; created_at: Date };

/** With a fence, inserts only while the claim holds (null otherwise). */
export async function addEvent(jobId: string, type: string, stage: string | null, data: unknown, fence?: Fence): Promise<EventRow> {
  if (fence) {
    const [e] = await sql<EventRow[]>`insert into job_events (job_id, type, stage, data)
      select id, ${type}, ${stage}, ${j(data ?? {})} from jobs where id = ${jobId} and lease_token = ${fence.token} and status = 'running' for share returning *`;
    return e ?? null as unknown as EventRow;
  }
  const [e] = await sql<EventRow[]>`insert into job_events (job_id, type, stage, data) values (${jobId}, ${type}, ${stage}, ${j(data ?? {})}) returning *`;
  return e;
}

export const eventsAfter = (jobId: string, afterId = 0) =>
  sql<EventRow[]>`select * from job_events where job_id = ${jobId} and id > ${afterId} order by id`;

export const eventView = (e: EventRow) => ({ id: "evt_" + e.id, job_id: e.job_id, type: e.type, created: secs(e.created_at)!, stage: e.stage, ...(e.data && Object.keys(e.data).length ? { data: e.data } : {}) });

// ---------------------------------------------------------------- request log and usage

/** Request log rows are metadata only. There is no way to write a request or response body (the table refuses it). */
export type RequestLogRow = { id: string; workspace_id: string; key_id: string | null; env: string; method: string; path: string; endpoint: string; status: number; words_billed: number; duration_ms: number; job_id: string | null; error_code: string | null; created_at: Date; job_status?: string | null; job_error_code?: string | null; job_duration_ms?: number | null; product?: Product; platform?: string | null };
const LOG_COLS = sql`id, workspace_id, key_id, env, method, path, endpoint, status, words_billed, duration_ms, job_id, error_code, created_at, job_status, job_error_code, job_duration_ms`;

export async function logRequest(r: Omit<RequestLogRow, "created_at" | "job_status" | "job_error_code" | "job_duration_ms">) {
  await sql.begin(async tx => {
    // Use the same lock order as completion. Whether the log or job finishes first, both see the outcome.
    const [job] = r.job_id ? await tx<JobRow[]>`select * from jobs where id = ${r.job_id} and workspace_id = ${r.workspace_id} for update` : [];
    await tx`insert into requests (id, workspace_id, key_id, env, method, path, endpoint, status, words_billed, duration_ms, job_id, error_code, product, platform)
      values (${r.id}, ${r.workspace_id}, ${r.key_id}, ${r.env}, ${r.method}, ${r.path}, ${r.endpoint}, ${r.status}, ${r.words_billed}, ${r.duration_ms}, ${r.job_id}, ${r.error_code}, ${r.product ?? "api"}, ${r.platform ?? null})`;
    if (job && (job.status === "succeeded" || job.status === "failed")) {
      await recordJobOutcome(job.id, job.status, typeof job.error?.code === "string" ? job.error.code : null,
        job.words_processed ?? r.words_billed, tx);
    }
  });
}

export async function addBilledWords(requestId: string, words: number) {
  await sql`update requests set words_billed = ${words} where id = ${requestId}`;
}

/** Records how an async job ended on the request that created it (the request itself answered 202). */
export async function recordJobOutcome(jobId: string, status: "succeeded" | "failed", errorCode: string | null, words: number, q: Q = sql) {
  await q`update requests r set job_status = ${status}, job_error_code = ${errorCode}, words_billed = greatest(r.words_billed, ${words}),
    job_duration_ms = (extract(epoch from (coalesce(j.completed_at, now()) - j.created_at)) * 1000)::int
    from jobs j where j.id = r.job_id and r.job_id = ${jobId}`;
}

export async function listRequests(wsId: string, opts: { limit?: number; before?: string; status?: "ok" | "error"; endpoint?: string; key_id?: string; env?: string } = {}) {
  const limit = Math.min(opts.limit ?? 50, 200);
  return sql<RequestLogRow[]>`select ${LOG_COLS} from requests where workspace_id = ${wsId} and product = 'api'
    ${opts.before ? sql`and created_at < (select created_at from requests where id = ${opts.before})` : sql``}
    ${opts.status === "ok" ? sql`and status < 400 and coalesce(job_status, '') <> 'failed'` : opts.status === "error" ? sql`and (status >= 400 or job_status = 'failed')` : sql``}
    ${opts.endpoint ? sql`and endpoint = ${opts.endpoint}` : sql``}
    ${opts.key_id ? sql`and key_id = ${opts.key_id}` : sql``}
    ${opts.env ? sql`and env = ${opts.env}` : sql``}
    order by created_at desc limit ${limit}`;
}

export async function getRequest(wsId: string, reqId: string) {
  const [r] = await sql<RequestLogRow[]>`select ${LOG_COLS} from requests where workspace_id = ${wsId} and id = ${reqId}`;
  return r ?? null;
}

export const requestView = (r: RequestLogRow) => ({
  id: r.id, created: secs(r.created_at)!, method: r.method, path: r.path, endpoint: r.endpoint, status: r.status, env: r.env as "test" | "live",
  key_id: r.key_id, words_billed: r.words_billed, duration_ms: r.duration_ms, job_id: r.job_id, error_code: r.error_code ?? r.job_error_code ?? null,
  job_status: (r.job_status ?? null) as "queued" | "running" | "succeeded" | "failed" | null, job_duration_ms: r.job_duration_ms ?? null,
});

/** Usage buckets: words processed, and the allowance words they drew (Detect counts 1 per 5 scanned). */
export async function usage(wsId: string, start: string, end: string, groupBy: "day" | "endpoint" | "key", keyId?: string, env: "test" | "live" = "live") {
  const bucket = groupBy === "day" ? sql`to_char(date_trunc('day', created_at), 'YYYY-MM-DD')` : groupBy === "endpoint" ? sql`endpoint` : sql`coalesce(key_id, 'dashboard')`;
  const rows = await sql<{ bucket: string; requests: string; words: string; credits: string }[]>`
    select ${bucket} as bucket, count(*) requests, coalesce(sum(words_billed), 0) words,
      coalesce(sum(case when endpoint = 'detect' then ceil(words_billed * 0.2) else words_billed end), 0) credits
    from requests where workspace_id = ${wsId} and product = 'api' and env = ${env} and created_at >= ${start}::date and created_at < (${end}::date + 1)
    ${keyId ? sql`and key_id = ${keyId}` : sql``}
    group by 1 order by 1`;
  return rows.map((r) => ({ bucket: r.bucket, requests: Number(r.requests), words: Number(r.words), allowance_words: Number(r.credits) }));
}

/** Per-day series for the dashboard charts: words per endpoint, credits, latency percentiles and error classes. */
export async function usageDaily(wsId: string, start: string, end: string, env: "test" | "live" = "live") {
  const rows = await sql`
    with d as (select generate_series(${start}::date, ${end}::date, interval '1 day')::date as day)
    select to_char(d.day, 'YYYY-MM-DD') as date,
      count(r.id)::int as requests,
      coalesce(sum(r.words_billed) filter (where r.endpoint = 'rewrite'), 0)::int as rewrite_words,
      coalesce(sum(r.words_billed) filter (where r.endpoint = 'detect'), 0)::int as detect_words,
      coalesce(sum(case when r.endpoint = 'detect' then ceil(r.words_billed * 0.2) else r.words_billed end), 0)::int as allowance_words,
      coalesce(percentile_cont(0.5) within group (order by coalesce(r.job_duration_ms, r.duration_ms)) filter (where r.endpoint = 'rewrite' and r.status < 400), 0)::int as rewrite_p50_ms,
      coalesce(percentile_cont(0.95) within group (order by coalesce(r.job_duration_ms, r.duration_ms)) filter (where r.endpoint = 'rewrite' and r.status < 400), 0)::int as rewrite_p95_ms,
      coalesce(percentile_cont(0.5) within group (order by coalesce(r.job_duration_ms, r.duration_ms)) filter (where r.endpoint = 'detect' and r.status < 400), 0)::int as detect_p50_ms,
      coalesce(percentile_cont(0.95) within group (order by coalesce(r.job_duration_ms, r.duration_ms)) filter (where r.endpoint = 'detect' and r.status < 400), 0)::int as detect_p95_ms,
      count(r.id) filter (where r.status = 422 or r.job_error_code in ('fidelity_failed', 'platform_constraint'))::int as errors_422,
      count(r.id) filter (where r.status = 429)::int as errors_429,
      count(r.id) filter (where r.status between 400 and 499 and r.status not in (422, 429))::int as errors_4xx,
      count(r.id) filter (where r.status >= 500 or r.job_error_code in ('internal_error', 'overloaded'))::int as errors_5xx
    from d left join requests r on r.workspace_id = ${wsId} and r.product = 'api' and r.env = ${env} and r.created_at >= d.day and r.created_at < d.day + 1
    group by d.day order by d.day`;
  return rows;
}

/** Allowance words a logged request drew (Detect counts 1 per 5 scanned; failed jobs and refusals draw nothing). */
const DRAWN = sql`case when coalesce(r.job_status, '') = 'failed' or r.status >= 400 then 0 when r.endpoint = 'detect' then ceil(r.words_billed * 0.2) else r.words_billed end`;

/** Web app runs, newest first: metadata only (kind, preset, words, status, timing). Never text. */
export async function appActivity(wsId: string, env: "test" | "live", opts: { limit?: number; before?: string } = {}) {
  const limit = Math.min(opts.limit ?? 50, 200);
  const rows = await sql<{ id: string; created_at: Date; endpoint: string; platform: string | null; status: number; words_billed: number; drawn: string; job_status: string | null; error_code: string | null; job_error_code: string | null; duration: number | null }[]>`
    select r.id, r.created_at, r.endpoint, r.platform, r.status, r.words_billed, ${DRAWN} drawn, r.job_status, r.error_code, r.job_error_code, coalesce(r.job_duration_ms, r.duration_ms) duration
    from requests r where r.workspace_id = ${wsId} and r.product = 'app' and r.env = ${env} and r.method = 'POST'
    ${opts.before ? sql`and r.created_at < (select created_at from requests where id = ${opts.before})` : sql``}
    order by r.created_at desc limit ${limit}`;
  return rows.map((r) => ({
    id: r.id, created: secs(r.created_at)!, kind: (r.endpoint === "detect" ? "detect" : r.endpoint === "voices" ? "voice" : "rewrite") as "rewrite" | "detect" | "voice",
    platform: (r.platform ?? null) as "blog" | "x" | "thread" | "linkedin" | "email" | "generic" | null, words_used: Number(r.drawn), words: r.status >= 400 ? 0 : r.words_billed,
    status: (r.status >= 400 ? "rejected" : (r.job_status ?? (r.status === 202 ? "queued" : "succeeded"))) as "queued" | "running" | "succeeded" | "failed" | "rejected",
    error_code: r.error_code ?? r.job_error_code ?? null, duration_ms: r.duration ?? null,
  }));
}

/** The web app's daily usage from `start` (the allowance period's first day) through `end`, plus totals. */
export async function appUsageDaily(wsId: string, start: string, end: string, env: "test" | "live" = "live") {
  const data = await sql<{ date: string; rewrite_words: number; detect_words: number; allowance_words: number; runs: number; detect_scanned: number; failed: number }[]>`
    with d as (select generate_series(${start}::date, ${end}::date, interval '1 day')::date as day)
    select to_char(d.day, 'YYYY-MM-DD') as date,
      coalesce(sum(${DRAWN}) filter (where r.endpoint = 'rewrite'), 0)::int as rewrite_words,
      coalesce(sum(${DRAWN}) filter (where r.endpoint = 'detect'), 0)::int as detect_words,
      coalesce(sum(${DRAWN}) filter (where r.endpoint in ('rewrite', 'detect')), 0)::int as allowance_words,
      coalesce(sum(r.words_billed) filter (where r.endpoint = 'detect' and r.status < 400 and coalesce(r.job_status, '') <> 'failed'), 0)::int as detect_scanned,
      count(r.id) filter (where r.endpoint in ('rewrite', 'detect'))::int as runs,
      count(r.id) filter (where r.endpoint in ('rewrite', 'detect') and (r.status >= 400 or r.job_status = 'failed'))::int as failed
    from d left join requests r on r.workspace_id = ${wsId} and r.product = 'app' and r.env = ${env} and r.method = 'POST' and r.created_at >= d.day and r.created_at < d.day + 1
    group by d.day order by d.day`;
  const sum = (k: keyof (typeof data)[number]) => data.reduce((s, x) => s + Number(x[k]), 0);
  return {
    data: data.map(({ date, rewrite_words, detect_words, allowance_words, runs }) => ({ date, rewrite_words, detect_words, allowance_words, runs })),
    totals: { rewrite_words: sum("rewrite_words"), detect_words: sum("detect_words"), detect_scanned: sum("detect_scanned"), allowance_words: sum("allowance_words"), runs: sum("runs"), failed: sum("failed") },
  };
}

// ---------------------------------------------------------------- voices

export type VoiceRow = { id: string; workspace_id: string; env: "test" | "live"; name: string; status: "processing" | "ready" | "failed"; samples: number; words: number; platforms: string[]; traits: unknown; baseline: unknown; style_card: unknown; error: string | null; created_at: Date };

/**
 * Raw samples are never stored with the voice: they travel only in the profile job's input, which is deleted when
 * the profile has been built (or has failed). The voice keeps counts, the derived traits, baseline and style card.
 */
export async function createVoice(v: { id: string; workspace_id: string; env: "test" | "live"; name: string; samples: number; words: number; platforms: string[] }) {
  await sql`insert into voices (id, workspace_id, env, name, samples, words, platforms) values (${v.id}, ${v.workspace_id}, ${v.env}, ${v.name}, ${v.samples}, ${v.words}, ${v.platforms})`;
}

/** With a fence (the profile job's claim), writes only while the claim holds. */
export async function setVoice(voiceId: string, patch: { status: "ready" | "failed"; traits?: unknown; baseline?: unknown; style_card?: unknown; error?: string }, fence?: Fence): Promise<boolean> {
  const r = await sql`update voices set status = ${patch.status}, traits = ${patch.traits ? j(patch.traits) : null}, baseline = ${patch.baseline ? j(patch.baseline) : null},
    style_card = ${patch.style_card ? j(patch.style_card) : null}, error = ${patch.error ?? null} where id = ${voiceId} and deleted_at is null
    ${fence ? sql`and exists (select 1 from jobs where id = ${fence.jobId} and lease_token = ${fence.token} and status = 'running')` : sql``}`;
  return r.count > 0;
}

export async function getVoice(wsId: string, voiceId: string, env?: "test" | "live") {
  const [v] = await sql<VoiceRow[]>`select * from voices where workspace_id = ${wsId} and id = ${voiceId} and deleted_at is null ${env ? sql`and env = ${env}` : sql``}`;
  return v ?? null;
}

export const listVoices = (wsId: string, env?: "test" | "live") =>
  sql<VoiceRow[]>`select * from voices where workspace_id = ${wsId} and deleted_at is null ${env ? sql`and env = ${env}` : sql``} order by created_at desc`;

export async function countVoices(wsId: string) {
  const [{ n }] = await sql<{ n: string }[]>`select count(*) n from voices where workspace_id = ${wsId} and deleted_at is null and env = 'live'`;
  return Number(n);
}

export async function deleteVoice(wsId: string, voiceId: string) {
  return sql.begin(async tx => {
    const r = await tx`update voices set deleted_at = now(), traits = null, baseline = null, style_card = null, error = null
      where workspace_id = ${wsId} and id = ${voiceId} and deleted_at is null returning id`;
    if (!r.length) return false;
    await tx`delete from voice_samples where voice_id = ${voiceId}`;
    // A profile job that has not started yet still carries the samples: cancel it and drop them now.
    const cancelled = await tx<{ id: string }[]>`update jobs set status = 'failed', request = '{}'::jsonb, completed_at = now(),
      error = ${j({ type: "invalid_request_error", code: "not_found", message: "The voice was deleted before its profile was built." })}
      where workspace_id = ${wsId} and type = 'voice' and status = 'queued' and request->>'voice_id' = ${voiceId} returning id`;
    if (cancelled.length) await tx`delete from job_steps where job_id in ${tx(cancelled.map((c) => c.id))}`;
    return true;
  });
}

export const voiceView = (v: VoiceRow) => {
  const card = v.style_card as { summary: string; exemplars: string[] } | null;
  return {
    id: v.id, object: "voice" as const, name: v.name, created: secs(v.created_at)!, status: v.status, samples: v.samples, words: v.words,
    platforms: v.platforms, traits: v.traits ?? null, baseline: v.baseline ?? null, style_card: card ? { summary: card.summary, exemplars: card.exemplars } : null,
    ...(v.status === "failed" && v.error ? { error: v.error } : {}),
  };
};

// ---------------------------------------------------------------- webhooks

export type EndpointRow = { id: string; workspace_id: string; url: string; events: string[]; enabled: boolean; created_at: Date };

export async function createEndpoint(wsId: string, url: string, events: string[]) {
  const [e] = await sql<EndpointRow[]>`insert into webhook_endpoints (id, workspace_id, url, events) values (${id("we")}, ${wsId}, ${url}, ${events}) returning *`;
  return e;
}
export const listEndpoints = (wsId: string) => sql<EndpointRow[]>`select * from webhook_endpoints where workspace_id = ${wsId} order by created_at`;
export async function deleteEndpoint(wsId: string, endpointId: string) {
  return (await sql`delete from webhook_endpoints where workspace_id = ${wsId} and id = ${endpointId}`).count > 0;
}
export async function updateEndpoint(wsId: string, endpointId: string, patch: { enabled?: boolean; events?: string[]; url?: string }) {
  const cols = Object.entries(patch).filter(([, v]) => v !== undefined).map(([k]) => k);
  if (cols.length) await sql`update webhook_endpoints set ${sql(patch as never, cols as never)} where workspace_id = ${wsId} and id = ${endpointId}`;
  const [e] = await sql<EndpointRow[]>`select * from webhook_endpoints where workspace_id = ${wsId} and id = ${endpointId}`;
  return e ?? null;
}
export async function rotateWebhookSecret(wsId: string) {
  const secret = "whsec_" + randomBytes(24).toString("base64");
  await sql`update workspaces set webhook_secret = ${secret} where id = ${wsId}`;
  return secret;
}

export const endpointView = (e: EndpointRow) => ({ id: e.id, object: "webhook_endpoint" as const, url: e.url, events: e.events, enabled: e.enabled, created: secs(e.created_at)! });

export type DeliveryRow = { id: string; workspace_id: string; endpoint_id: string | null; url: string; event_type: string; payload: Record<string, unknown>; attempts: number; status: string; last_status: number | null; last_error: string | null; next_attempt_at: Date; created_at: Date; delivered_at: Date | null; job_id: string | null };

/** Queues a signed delivery per target. `jobId` links a job's result copy so delivery can delete the job's result. */
export async function enqueueDeliveries(wsId: string, eventType: string, payload: unknown, jobWebhookUrl?: string | null, jobId: string | null = null, q: Q = sql) {
  const targets: { url: string; endpoint_id: string | null }[] = [];
  if (jobWebhookUrl) targets.push({ url: jobWebhookUrl, endpoint_id: null });
  for (const e of await listEndpoints(wsId)) if (e.enabled && e.events.includes(eventType) && e.url !== jobWebhookUrl) targets.push({ url: e.url, endpoint_id: e.id });
  for (const t of targets) await q`insert into webhook_deliveries (id, workspace_id, endpoint_id, url, event_type, payload, job_id) values (${id("whd")}, ${wsId}, ${t.endpoint_id}, ${t.url}, ${eventType}, ${j(payload)}, ${jobId})`;
  return targets.length;
}

export async function claimDueDeliveries(limit = 10) {
  return sql<(DeliveryRow & { secret: string })[]>`
    update webhook_deliveries d set next_attempt_at = now() + interval '60 seconds'
    from workspaces w where w.id = d.workspace_id and d.id in (
      select id from webhook_deliveries where status = 'pending' and next_attempt_at <= now() order by next_attempt_at for update skip locked limit ${limit}
    ) returning d.*, w.webhook_secret as secret`;
}

/**
 * Records an attempt. A delivered (2xx) or finally failed delivery loses its payload copy at once; a 2xx for a job's
 * event also deletes that job's stored result (the customer has it now).
 */
export async function markDelivery(deliveryId: string, ok: boolean, httpStatus: number | null, err: string | null, nextInSeconds: number | null) {
  const done = ok || nextInSeconds === null;
  const [d] = await sql<{ job_id: string | null }[]>`update webhook_deliveries set attempts = attempts + 1, last_status = ${httpStatus}, last_error = ${err},
    status = ${ok ? "delivered" : nextInSeconds === null ? "failed" : "pending"},
    delivered_at = ${ok ? sql`now()` : null}, next_attempt_at = now() + make_interval(secs => ${nextInSeconds ?? 0}),
    payload = ${done ? sql`'{}'::jsonb` : sql`payload`}
    where id = ${deliveryId} returning job_id`;
  if (ok && d?.job_id) await deleteJobResult(d.job_id, "delivered");
}

export const listDeliveries = (wsId: string, limit = 50) =>
  sql<Omit<DeliveryRow, "payload">[]>`select id, workspace_id, endpoint_id, url, event_type, attempts, status, last_status, last_error, next_attempt_at, created_at, delivered_at, job_id
    from webhook_deliveries where workspace_id = ${wsId} order by created_at desc limit ${limit}`;

// ---------------------------------------------------------------- idempotency

/**
 * Idempotency keys are kept 24 hours: the key, a hash of the request, the status, the job it created and, only for
 * text-free replies (a 202 job or voice view), that reply. Never a body that contains customer text.
 */
export async function idempotencyGet(wsId: string, env: string, key: string) {
  const [r] = await sql<{ request_hash: string; status: number | null; response: unknown; job_id: string | null }[]>`
    select request_hash, status, response, job_id from idempotency_keys where workspace_id = ${wsId} and env = ${env} and key = ${key} and created_at > now() - interval '24 hours'`;
  return r ?? null;
}
export async function idempotencyPut(wsId: string, env: string, key: string, hash: string, status: number, jobId: string | null, textFreeResponse: unknown = null) {
  const response = textFreeResponse === null || textFreeResponse === undefined ? null : j(textFreeResponse);
  await sql`insert into idempotency_keys (workspace_id, env, key, request_hash, status, response, job_id) values (${wsId}, ${env}, ${key}, ${hash}, ${status}, ${response}, ${jobId})
    on conflict (workspace_id, env, key) do update set request_hash = excluded.request_hash, status = excluded.status, response = excluded.response, job_id = excluded.job_id, created_at = now()`;
}

// ---------------------------------------------------------------- saved pipeline steps (engine/src/jobs/durable.ts)

export type StepRow = { status: "started" | "ref_saved" | "done" | "failed"; ref: unknown; output: unknown; error: { message: string; code?: string } | null };

export async function getStep(jobId: string, key: string): Promise<StepRow | null> {
  const [s] = await sql<StepRow[]>`select status, ref, output, error from job_steps where job_id = ${jobId} and step_key = ${key}`;
  return s ?? null;
}

/** json (not jsonb) columns: the stored text is exactly JSON.stringify(value). */
const jsonText = (v: unknown) => sql`${JSON.stringify(v ?? null)}::text::json`;

/** Records that a step is starting. False = the claim no longer holds. */
export async function startStep(f: Fence, key: string, kind: string): Promise<boolean> {
  const r = await whileHeld(f, (tx) => tx`insert into job_steps (job_id, step_key, kind) values (${f.jobId}, ${key}, ${kind}) on conflict (job_id, step_key) do nothing`);
  return r.held;
}

/** Saves a provider reference (e.g. a remote request id) before waiting on it. */
export async function saveStepRef(f: Fence, key: string, kind: string, ref: unknown): Promise<boolean> {
  const r = await whileHeld(f, (tx) => tx`insert into job_steps (job_id, step_key, kind, status, ref) values (${f.jobId}, ${key}, ${kind}, 'ref_saved', ${jsonText(ref)})
    on conflict (job_id, step_key) do update set status = 'ref_saved', ref = excluded.ref, updated_at = now() where job_steps.status <> 'done'`);
  return r.held;
}

/** Saves a finished step's output (or a failure that is safe to replay). */
export async function finishStep(f: Fence, key: string, kind: string, done: { output: unknown; usage?: unknown } | { error: { message: string; code?: string } }): Promise<boolean> {
  const status = "output" in done ? "done" : "failed";
  const output = "output" in done ? jsonText(done.output) : sql`null`;
  const usage = "output" in done && done.usage != null ? j(done.usage) : null;
  const error = "error" in done ? j(done.error) : null;
  const r = await whileHeld(f, (tx) => tx`insert into job_steps (job_id, step_key, kind, status, output, usage, error) values (${f.jobId}, ${key}, ${kind}, ${status}, ${output}, ${usage}, ${error})
    on conflict (job_id, step_key) do update set status = excluded.status, output = excluded.output, usage = excluded.usage, error = excluded.error, updated_at = now()
    where job_steps.status <> 'done'`);
  return r.held;
}

// ---------------------------------------------------------------- retention

/**
 * Runs public.enforce_retention() (supabase/migrations/20261007000000_api_plans_overage_retention.sql): clears finished
 * job inputs, deletes results not collected within 60 minutes, webhook payload copies once delivered/failed or after
 * 60 minutes, any stored voice sample, idempotency keys after 24 hours. Request logs never hold bodies.
 */
export async function enforceRetention() {
  const [{ enforce_retention: counts }] = await sql<{ enforce_retention: Record<string, number> }[]>`select public.enforce_retention()`;
  return counts;
}

export const planLimits = (plan: WorkspacePlan | "test") => PLANS[plan];
