/**
 * The HTTP API (node:http, no framework).
 *   /v1/*            API-key routes from the docs: rewrite, detect, voices, jobs (+ SSE events), usage
 *   /dashboard/v1/*  the same routes for a signed-in dashboard user (playground, `X-Env: test|live`), plus workspace,
 *                    keys, request logs, webhooks and recent jobs
 *   /app/v1/*        the web app (GUI editor) for a signed-in user: rewrite and detect (always async jobs, followed over
 *                    the same SSE events), voices, account, usage, activity and billing. Charges the web app allowance
 *                    (bucket 'app') under the workspace's web app plan; same pipeline and result objects as /v1; never
 *                    sends webhooks. The page collects each result once (stream or GET), so retention is unchanged.
 * Every response carries X-Request-Id; errors use the documented shape and codes; requests are logged per workspace as
 * metadata only (never request or response bodies). A finished job's result is deleted as soon as it has been handed
 * over (sync response, GET /jobs/{id}, the SSE stream or a 2xx webhook) and at most 60 minutes after the job finished.
 * /internal/v1/* is the website's server only (`Authorization: Bearer ${CRON_SECRET}`): the follow-up email sequence
 * (engine/src/lifecycle.ts). It answers 503 until CRON_SECRET is set.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  ApiKeyCreate, DetectRequest, ERROR_CODES, LIMITS, OVERAGE, PLANS, RewriteRequest, UsageQuery, VoiceCreateRequest, WebhookEndpointCreate, WorkspaceUpdate,
  countWords, creditsFor, estimateSeconds, type ErrorCode,
} from "contract";
import * as db from "../db.ts";
import { config, validateProductionEnv } from "../config.ts";
import { workerHealth } from "../workers/availability.ts";
import { authenticate, requireScope, supabaseUser, AuthError, type Actor } from "./auth.ts";
import { take } from "./limits.ts";
import { apiError, bus, jobView, recoverJobs, startRunner } from "../jobs/runner.ts";
import { allowedTarget } from "../jobs/webhooks.ts";
import { APP_FAIR_USE, APP_OVERAGE, APP_PLANS, AppAccountUpdate, BillingCheckout, appFairUseOverdraft, isAppPlanId, voiceAllowance } from "contract";
import { billingEnabled, stripeConfig, checkoutForPlan, plansAvailable, portal, verifyStripeSignature, handleStripeEvent } from "../billing.ts";
import { TRIAL_NEEDS_OAUTH, TRIAL_TOO_LONG, reserveTrial, trialFor } from "../trial.ts";
import { previewSignals } from "../signals.ts";
import { LIFECYCLE_STEPS, ack as lifecycleAck, claim as lifecycleClaim, internalAuthorized, start as lifecycleStart, unsubscribe as lifecycleUnsubscribe } from "../lifecycle.ts";

export class HttpError extends Error {
  code: ErrorCode; param?: string; headers: Record<string, string>; extra: Record<string, unknown>;
  constructor(code: ErrorCode, message: string, param?: string, headers: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
    super(message); this.code = code; this.param = param; this.headers = headers; this.extra = extra;
  }
}

/**
 * log.replay: how an Idempotency-Key replay answers. "job": from the job's current state (never stored text);
 * "body": the stored reply, allowed only when it holds no customer text (a voice view).
 * log.collect: a job whose result this reply hands over; deleted once the response has been written.
 */
type Ctx = { req: IncomingMessage; res: ServerResponse; rid: string; actor: Actor; params: Record<string, string>; query: URLSearchParams; body: unknown; headers: Record<string, string>; log: { endpoint: string; job_id: string | null; words: number; skip?: boolean; replay?: "job" | "body"; collect?: string; platform?: string } };
type Reply = { status: number; body: unknown } | "streamed";
type Handler = (c: Ctx) => Promise<Reply>;
/** api = /v1 (API keys), dashboard = /dashboard/v1, app = /app/v1 (the web app). The last two use a Supabase session. */
type Area = "api" | "dashboard" | "app";
type Route = { method: string; pattern: RegExp; keys: string[]; handler: Handler; scope?: string; areas: Area[]; endpoint: string };

const routes: Route[] = [];
/** `area`: "both" = /v1 and /dashboard/v1 (the default), "dashboard" = /dashboard/v1 only, or an explicit list. */
function route(method: string, path: string, endpoint: string, handler: Handler, opts: { scope?: string; area?: "both" | "dashboard" | Area[] } = {}) {
  const keys: string[] = [];
  const pattern = new RegExp("^" + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "/?$");
  const areas: Area[] = Array.isArray(opts.area) ? opts.area : opts.area === "dashboard" ? ["dashboard"] : ["api", "dashboard"];
  routes.push({ method, pattern, keys, handler, scope: opts.scope, areas, endpoint });
}

const parse = <T extends z.ZodType>(schema: T, body: unknown): z.infer<T> => {
  const r = schema.safeParse(body ?? {});
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new HttpError("invalid_request", `${issue.path.join(".") || "body"}: ${issue.message}`, issue.path.join(".") || undefined);
  }
  return r.data;
};

function checkLength(text: string, min: number, what: string) {
  const words = countWords(text);
  if (words > LIMITS.max_words) throw new HttpError("text_too_long", `Input is ${words} words; the limit is ${LIMITS.max_words}.`, "text");
  if (words < min) throw new HttpError("text_too_short", `${what} needs at least ${min} words; got ${words}.`, "text");
  return words;
}

function webhookOk(url: string | undefined, actor: Actor) {
  if (url && !allowedTarget(url, config.mode === "local" || actor.env === "test")) throw new HttpError("invalid_request", "webhook_url must be a public https URL.", "webhook_url");
}

/** The documented 402: hard stop, never bypassed. */
export const INSUFFICIENT_WORDS = "Your allowance is used and pay as you go is off, or its monthly cap is reached. Nothing was processed.";

async function reserveOr402(actor: Actor, credits: number, jobId: string) {
  if (actor.env === "test" || credits <= 0) return 0;
  const ok = await db.reserveCredits(actor.workspace.id, credits, jobId);
  if (!ok) {
    const b = await db.balance(actor.workspace.id);
    const detail = actor.workspace.plan === "none" ? " This workspace has no plan yet; choose one on the Billing page." : ` This request needs ${credits} words; ${b.plan_words} are left in this period's allowance.`;
    throw new HttpError("insufficient_words", INSUFFICIENT_WORDS + detail, undefined, {}, { words_needed: credits, plan_words_remaining: b.plan_words });
  }
  return credits;
}

async function inFlightOk(actor: Actor) {
  if ((await db.jobsInFlight(actor.workspace.id)) >= actor.limits.jobs_in_flight) throw new HttpError("rate_limited", `More than ${actor.limits.jobs_in_flight} async jobs in flight.`, undefined, { "retry-after": "5" });
}

async function waitForJob(wsId: string, jobId: string, timeoutMs: number): Promise<db.JobRow> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const job = (await db.getJob(wsId, jobId))!;
    if (job.status === "succeeded" || job.status === "failed" || Date.now() >= until) return job;
    await new Promise<void>((r) => { const t = setTimeout(done, Math.min(2000, until - Date.now())); function done() { clearTimeout(t); bus.off(jobId, done); r(); } bus.on(jobId, done); });
  }
}

const resultExpired = (jobId: string) => new HttpError("result_expired",
  `The result of job ${jobId} was already delivered (sync response, an earlier GET, the event stream or a webhook) or was not collected within ${db.RESULT_TTL_MINUTES} minutes, and has been deleted. We don't keep a copy.`, "job_id");

/** A finished job as the synchronous API answers: the result itself, or its error with the documented status. */
function syncReply(job: db.JobRow, log?: Ctx["log"]): Reply {
  if (job.status === "succeeded") {
    if (db.resultGone(job) || !job.result) throw resultExpired(job.id);
    if (log) log.collect = job.id;
    return { status: 200, body: job.result };
  }
  if (job.status === "failed") {
    if (log && !db.resultGone(job)) log.collect = job.id;
    const err = job.error as { code: ErrorCode };
    return { status: ERROR_CODES[err.code] ?? 500, body: { error: { ...err } } };
  }
  return { status: 202, body: jobView(job) };
}

/** GET /jobs/{id} (and an async replay): the job with its result, which is then deleted; 410 once it is gone. */
function jobReply(job: db.JobRow, log: Ctx["log"]): Reply {
  if (job.status === "succeeded" || job.status === "failed") {
    if (db.resultGone(job)) {
      if (job.status === "succeeded") throw resultExpired(job.id);
      return { status: 200, body: jobView({ ...job, error: job.error ? textFreeError(job.error) : null }) };
    }
    log.collect = job.id;
  }
  return { status: 200, body: jobView(job) };
}
const textFreeError = (e: Record<string, unknown>) => Object.fromEntries(Object.entries(e).filter(([k]) => ["type", "code", "message", "request_id", "doc_url"].includes(k)));

const jobIds = () => { const suffix = db.id("x").slice(2); return { jobId: "job_" + suffix, reqId: "req_" + suffix }; };

// ---------------------------------------------------------------- /v1 routes (also mounted for the dashboard)

route("POST", "/rewrite", "rewrite", async (c) => {
  const body = parse(RewriteRequest, c.body);
  const words = checkLength(body.text, LIMITS.rewrite_min_words, "Rewrite");
  webhookOk(body.webhook_url, c.actor);
  if (body.strength === "deep" && !c.actor.limits.deep) throw new HttpError("permission_denied", "Deep strength needs the Pro API or Ultra API plan.", "strength");
  for (const p of body.preserve) if (!body.text.includes(p)) throw new HttpError("invalid_request", `preserve string not found in text: "${p.slice(0, 60)}"`, "preserve");
  if (body.voice_id) {
    const v = await db.getVoice(c.actor.workspace.id, body.voice_id);
    if (!v) throw new HttpError("not_found", `No voice ${body.voice_id} in this workspace.`, "voice_id");
    if (v.env !== c.actor.env) throw new HttpError("permission_denied", `Voice ${body.voice_id} belongs to ${v.env} mode; this request is ${c.actor.env}.`, "voice_id");
    if (v.status !== "ready") throw new HttpError("invalid_request", `Voice ${body.voice_id} is ${v.status}.`, "voice_id");
  }
  await inFlightOk(c.actor);
  const { jobId } = jobIds();
  const reserved = await reserveOr402(c.actor, creditsFor("rewrite", words), jobId);
  await db.createJob({ id: jobId, workspace_id: c.actor.workspace.id, key_id: c.actor.keyId, env: c.actor.env, type: "rewrite", request: body, webhook_url: body.webhook_url, estimated_seconds: estimateSeconds(words, body.strength), credits_reserved: reserved, billing_kind: "rewrite" });
  bus.emit("wake");
  c.log.job_id = jobId;
  c.log.replay = "job";
  if (body.async) return { status: 202, body: jobView((await db.getJob(c.actor.workspace.id, jobId))!) };
  const job = await waitForJob(c.actor.workspace.id, jobId, LIMITS.sync_timeout_s * 1000);
  const r = syncReply(job, c.log);
  if (r !== "streamed" && r.status === 200) c.log.words = (job.result as { usage: { words_billed: number } }).usage.words_billed;
  return r;
}, { scope: "rewrite" });

route("POST", "/detect", "detect", async (c) => {
  const body = parse(DetectRequest, c.body);
  const words = checkLength(body.text, LIMITS.detect_min_words, "Detect");
  webhookOk(body.webhook_url, c.actor);
  if (body.calibrate_to) {
    const v = await db.getVoice(c.actor.workspace.id, body.calibrate_to);
    if (!v) throw new HttpError("not_found", `No voice ${body.calibrate_to} in this workspace.`, "calibrate_to");
    if (v.env !== c.actor.env) throw new HttpError("permission_denied", `Voice ${body.calibrate_to} belongs to ${v.env} mode.`, "calibrate_to");
    if (!c.actor.limits.calibrate) throw new HttpError("permission_denied", "Calibrating Detect to a writer needs the Pro API or Ultra API plan.", "calibrate_to");
  }
  await inFlightOk(c.actor);
  const { jobId } = jobIds();
  const reserved = await reserveOr402(c.actor, creditsFor("detect", words), jobId);
  await db.createJob({ id: jobId, workspace_id: c.actor.workspace.id, key_id: c.actor.keyId, env: c.actor.env, type: "detection", request: body, webhook_url: body.webhook_url, estimated_seconds: Math.max(3, Math.ceil(words / 400)), credits_reserved: reserved, billing_kind: "detect" });
  bus.emit("wake");
  c.log.job_id = jobId;
  c.log.replay = "job";
  if (body.async) return { status: 202, body: jobView((await db.getJob(c.actor.workspace.id, jobId))!) };
  const job = await waitForJob(c.actor.workspace.id, jobId, LIMITS.sync_timeout_s * 1000);
  const r = syncReply(job, c.log);
  if (r !== "streamed" && r.status === 200) c.log.words = (job.result as { words: number }).words;
  return r;
}, { scope: "detect" });

route("POST", "/voices", "voices", async (c) => {
  const body = parse(VoiceCreateRequest, c.body);
  const words = body.samples.reduce((a, s) => a + countWords(s), 0);
  if (words < LIMITS.voice_min_words) throw new HttpError("text_too_short", `Voice samples need at least ${LIMITS.voice_min_words} words in total; got ${words}.`, "samples");
  if (words > LIMITS.max_words) throw new HttpError("text_too_long", `Voice samples are ${words} words; the limit is ${LIMITS.max_words}.`, "samples");
  // Voice profiles belong to the workspace and are shared by the API and the web app: the higher plan limit applies.
  const voiceLimit = voiceAllowance(c.actor.workspace.plan, c.actor.workspace.app_plan);
  if (c.actor.env === "live" && (await db.countVoices(c.actor.workspace.id)) >= voiceLimit)
    throw new HttpError("permission_denied", c.actor.workspace.plan === "none" && c.actor.workspace.app_plan === "none" ? "Voice profiles need a plan. Choose one on the Billing page."
      : `${PLANS[c.actor.workspace.plan].voices >= APP_PLANS[c.actor.workspace.app_plan].voices ? PLANS[c.actor.workspace.plan].name : `${APP_PLANS[c.actor.workspace.app_plan].name} (web app)`} includes ${voiceLimit} voice profile(s). Delete one or upgrade.`, "plan");
  const voiceId = db.id("voice");
  await db.createVoice({ id: voiceId, workspace_id: c.actor.workspace.id, env: c.actor.env, name: body.name, samples: body.samples.length, words, platforms: body.platforms });
  const { jobId } = jobIds();
  await db.createJob({ id: jobId, workspace_id: c.actor.workspace.id, key_id: c.actor.keyId, env: c.actor.env, type: "voice", request: { voice_id: voiceId, samples: body.samples }, estimated_seconds: 30, product: areaOf(c) === "app" ? "app" : "api" });
  bus.emit("wake");
  c.log.job_id = jobId;
  c.log.replay = "body";
  c.headers["x-job-id"] = jobId;
  return { status: 202, body: db.voiceView((await db.getVoice(c.actor.workspace.id, voiceId))!) };
}, { scope: "voices", area: ["api", "dashboard", "app"] });

route("GET", "/voices", "voices", async (c) => ({ status: 200, body: { object: "list", data: (await db.listVoices(c.actor.workspace.id, c.actor.env)).map(db.voiceView) } }), { scope: "voices", area: ["api", "dashboard", "app"] });

route("GET", "/voices/:id", "voices", async (c) => {
  const v = await db.getVoice(c.actor.workspace.id, c.params.id, c.actor.env);
  if (!v) throw new HttpError("not_found", `No voice ${c.params.id}.`, "voice_id");
  return { status: 200, body: db.voiceView(v) };
}, { scope: "voices", area: ["api", "dashboard", "app"] });

route("DELETE", "/voices/:id", "voices", async (c) => {
  const v = await db.getVoice(c.actor.workspace.id, c.params.id, c.actor.env);
  if (!v || !(await db.deleteVoice(c.actor.workspace.id, c.params.id))) throw new HttpError("not_found", `No voice ${c.params.id}.`, "voice_id");
  return { status: 200, body: { id: c.params.id, object: "voice", deleted: true } };
}, { scope: "voices", area: ["api", "dashboard", "app"] });

route("GET", "/jobs/:id", "jobs", async (c) => {
  const job = await db.getJob(c.actor.workspace.id, c.params.id);
  if (!job || job.env !== c.actor.env) throw new HttpError("not_found", `No job ${c.params.id}.`, "job_id");
  c.log.skip = c.actor.kind === "user";
  // The dashboard may look at a job an API key created (Logs), but never collects its result: that's the caller's.
  if (c.actor.kind === "user" && job.key_id) return { status: 200, body: jobView({ ...job, result: null, error: job.error ? textFreeError(job.error) : null }) };
  return jobReply(job, c.log);
}, { area: ["api", "dashboard", "app"] });

/** Server-sent events: every job_events row, then the job itself when it finishes. Resumable with Last-Event-ID. */
route("GET", "/jobs/:id/events", "jobs", async (c) => {
  const job = await db.getJob(c.actor.workspace.id, c.params.id);
  if (!job || job.env !== c.actor.env) throw new HttpError("not_found", `No job ${c.params.id}.`, "job_id");
  c.log.skip = true;
  const res = c.res;
  res.writeHead(200, { ...c.headers, "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" });
  let after = Number(String(c.req.headers["last-event-id"] ?? "").replace(/^evt_/, "")) || 0;
  let closed = false;
  c.req.on("close", () => { closed = true; });
  const ping = setInterval(() => { if (!closed) res.write(": ping\n\n"); }, 15_000);
  try {
    while (!closed) {
      for (const e of await db.eventsAfter(job.id, after)) {
        after = Number(e.id);
        res.write(`id: evt_${e.id}\nevent: ${e.type}\ndata: ${JSON.stringify(db.eventView(e))}\n\n`);
        if (e.type === "job.succeeded" || e.type === "job.failed") {
          const done = (await db.getJob(c.actor.workspace.id, job.id))!;
          // The dashboard can watch an API key's job but doesn't see or collect its result: that's the caller's.
          const watchOnly = c.actor.kind === "user" && !!done.key_id;
          const gone = db.resultGone(done);
          const meta = jobView({ ...done, result: null, error: done.error ? textFreeError(done.error) : null });
          const view = watchOnly ? meta : !gone ? jobView(done)
            : done.status === "succeeded" ? { ...meta, error: { type: "invalid_request_error", code: "result_expired", message: "The result was already delivered or expired and has been deleted.", request_id: c.rid } } : meta;
          await new Promise<void>((r) => res.write(`event: job\ndata: ${JSON.stringify(view)}\n\n`, () => r()));
          if (!gone && !watchOnly) await db.deleteJobResult(done.id, "fetched");
          closed = true;
        }
      }
      if (!closed) await new Promise<void>((r) => { const t = setTimeout(done, 5000); function done() { clearTimeout(t); bus.off(job.id, done); r(); } bus.on(job.id, done); });
    }
  } finally { clearInterval(ping); res.end(); }
  return "streamed";
}, { area: ["api", "dashboard", "app"] });

route("GET", "/usage", "usage", async (c) => {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const q = parse(UsageQuery, { start: c.query.get("start") ?? monthStart, end: c.query.get("end") ?? today, group_by: c.query.get("group_by") ?? undefined, key_id: c.query.get("key_id") ?? undefined });
  const rows = await db.usage(c.actor.workspace.id, q.start, q.end, q.group_by, q.key_id, c.actor.env);
  const b = await db.balance(c.actor.workspace.id);
  const o = await db.overageThisPeriod(c.actor.workspace.id);
  c.log.skip = c.actor.kind === "user";
  return { status: 200, body: { object: "list", data: rows, balance: { plan_words_remaining: b.plan_words, overage_words: o.words, overage_usd: o.cents / 100 } } };
}, { scope: "usage" });

// ---------------------------------------------------------------- dashboard-only routes

const workspaceView = async (w: db.WorkspaceRow, withSecret = false) => {
  const b = await db.balance(w.id);
  const o = await db.overageThisPeriod(w.id);
  const p = PLANS[w.plan];
  return { id: w.id, object: "workspace", name: w.name, plan: w.plan, billing: w.billing_interval, hard_limit: true as const, alert_thresholds: w.alert_thresholds,
    plan_renews: Math.floor(new Date(w.plan_renews_at).getTime() / 1000), ...(withSecret ? { webhook_secret: w.webhook_secret } : {}),
    balance: { plan_words: b.plan_words, plan_words_total: p.words, plan_words_used: Math.max(0, p.words - b.plan_words) },
    overage: { enabled: w.overage_enabled, cap_usd: w.overage_cap_usd, rate_per_1k: OVERAGE.usd_per_1k, words_over: o.words, accrued_usd: o.cents / 100, period_start: Math.floor(new Date(w.period_started_at).getTime() / 1000) },
    limits: { rpm: p.rpm, concurrent: p.concurrent, words_per_min: p.words_per_min, jobs_in_flight: p.jobs_in_flight, voices: p.voices, deep: p.deep, calibrate: p.calibrate },
    app_plan: w.app_plan, trial: await trialFor(w) };
};
const dash = { area: "dashboard" as const };
/** Routes the dashboard and the web app share (same session, same workspace). */
const dashAndApp = { area: ["dashboard", "app"] as Area[] };
const areaOf = (c: Ctx): Area => (c.req.url ?? "").startsWith("/app/") ? "app" : (c.req.url ?? "").startsWith("/dashboard/") ? "dashboard" : "api";

route("GET", "/workspace", "workspace", async (c) => ({ status: 200, body: await workspaceView(c.actor.workspace, true) }), dash);
route("PATCH", "/workspace", "workspace", async (c) => {
  const { overage, ...patch } = parse(WorkspaceUpdate, c.body);
  if (overage?.enabled) {
    // Pay as you go is billed in arrears through Stripe: only a workspace with a paid subscription can turn it on.
    if (!billingEnabled()) throw billingOff();
    if (c.actor.workspace.plan === "none" || !c.actor.workspace.stripe_subscription_id) throw new HttpError("permission_denied", "Pay as you go needs an active paid plan.", "overage.enabled");
  }
  const w = await db.updateWorkspace(c.actor.workspace.id, { ...patch, overage_enabled: overage?.enabled, overage_cap_usd: overage?.cap_usd });
  return { status: 200, body: await workspaceView(w!, true) };
}, dash);
route("GET", "/usage/daily", "usage", async (c) => {
  const end = c.query.get("end") ?? new Date().toISOString().slice(0, 10);
  const start = c.query.get("start") ?? new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new HttpError("invalid_request", "start and end must be YYYY-MM-DD.", "start");
  return { status: 200, body: { object: "list", env: c.actor.env, data: await db.usageDaily(c.actor.workspace.id, start, end, c.actor.env) } };
}, dash);
const billingOff = () => new HttpError("billing_unavailable", "Billing is not connected yet. Add STRIPE_SECRET_KEY on the server to turn it on.");
const ownerEmail = async (c: Ctx) => (c.actor.userId ? (await db.sql<{ email: string | null }[]>`select email from auth.users where id = ${c.actor.userId}`)[0]?.email ?? null : null);
route("GET", "/billing", "billing", async (c) => {
  const w = c.actor.workspace;
  return { status: 200, body: { object: "billing", enabled: billingEnabled(), plan: w.plan, billing: w.billing_interval, subscribed: !!w.stripe_subscription_id,
    plans_available: plansAvailable(), overage: { rate_per_1k: OVERAGE.usd_per_1k, cap_options_usd: [...OVERAGE.cap_options_usd], default_cap_usd: OVERAGE.default_cap_usd },
    app: { plan: w.app_plan, billing: w.app_billing_interval, subscribed: !!w.app_stripe_subscription_id, fair_use_words: APP_FAIR_USE.words,
      overage: { rate_per_1k: APP_OVERAGE.usd_per_1k, cap_options_usd: [...APP_OVERAGE.cap_options_usd], default_cap_usd: APP_OVERAGE.default_cap_usd } } } };
}, dashAndApp);
route("POST", "/billing/checkout", "billing", async (c) => {
  if (!billingEnabled()) throw billingOff();
  if (c.actor.kind !== "user") throw new HttpError("permission_denied", "Billing is managed in the dashboard.");
  const b = parse(BillingCheckout, c.body);
  const email = await ownerEmail(c);
  try {
    // One subscription per product: an API plan and a web app plan can be held side by side.
    if (isAppPlanId(b.plan) && c.actor.workspace.app_stripe_subscription_id) throw new HttpError("invalid_request", "You already have a web app subscription. Switch plans in the customer portal.", "plan");
    if (!isAppPlanId(b.plan) && c.actor.workspace.stripe_subscription_id) throw new HttpError("invalid_request", "This workspace already has a subscription. Switch plans in the customer portal.", "plan");
    const s = await checkoutForPlan(c.actor.workspace, email, b.plan, b.billing);
    return { status: 200, body: { object: "checkout_session", id: s.id, url: s.url } };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const err = e as Error & { code?: string };
    throw new HttpError(err.code === "billing_unavailable" ? "billing_unavailable" : "internal_error", err.message);
  }
}, dashAndApp);
route("POST", "/billing/portal", "billing", async (c) => {
  if (!billingEnabled()) throw billingOff();
  const s = await portal(c.actor.workspace, await ownerEmail(c), undefined, areaOf(c) === "app" ? "app" : "api");
  return { status: 200, body: { object: "portal_session", url: s.url } };
}, dashAndApp);
route("GET", "/keys", "keys", async (c) => ({ status: 200, body: { object: "list", data: (await db.listKeys(c.actor.workspace.id)).map((k) => db.keyView(k)) } }), dash);
route("POST", "/keys", "keys", async (c) => {
  const b = parse(ApiKeyCreate, c.body);
  const k = await db.createKey(c.actor.workspace.id, b.name, b.env, b.scopes);
  return { status: 201, body: db.keyView(k, k.secret) };
}, dash);
route("DELETE", "/keys/:id", "keys", async (c) => {
  if (!(await db.revokeKey(c.actor.workspace.id, c.params.id))) throw new HttpError("not_found", `No active key ${c.params.id}.`);
  await db.enqueueDeliveries(c.actor.workspace.id, "key.revoked", { id: db.id("evt"), type: "key.revoked", created: Math.floor(Date.now() / 1000), data: { key_id: c.params.id } });
  bus.emit("webhooks");
  return { status: 200, body: db.keyView((await db.getKey(c.actor.workspace.id, c.params.id))!) };
}, dash);
route("GET", "/requests", "logs", async (c) => {
  const rows = await db.listRequests(c.actor.workspace.id, { limit: Number(c.query.get("limit") ?? 50), before: c.query.get("before") ?? undefined, status: (c.query.get("status") as "ok" | "error") ?? undefined, endpoint: c.query.get("endpoint") ?? undefined, key_id: c.query.get("key_id") ?? undefined, env: c.query.get("env") ?? undefined });
  return { status: 200, body: { object: "list", data: rows.map((r) => db.requestView(r)), has_more: rows.length === Number(c.query.get("limit") ?? 50) } };
}, dash);
route("GET", "/requests/:id", "logs", async (c) => {
  const r = await db.getRequest(c.actor.workspace.id, c.params.id);
  if (!r) throw new HttpError("not_found", `No request ${c.params.id}.`);
  return { status: 200, body: db.requestView(r) };
}, dash);
route("GET", "/jobs", "jobs", async (c) => ({ status: 200, body: { object: "list", data: (await db.listJobs(c.actor.workspace.id, Number(c.query.get("limit") ?? 50), c.actor.env)).map(jobView) } }), dash);
route("GET", "/webhooks", "webhooks", async (c) => ({ status: 200, body: { object: "list", data: (await db.listEndpoints(c.actor.workspace.id)).map(db.endpointView) } }), dash);
route("POST", "/webhooks", "webhooks", async (c) => {
  const b = parse(WebhookEndpointCreate, c.body);
  if (!allowedTarget(b.url, config.mode === "local")) throw new HttpError("invalid_request", "Webhook URLs must be public https URLs.", "url");
  return { status: 201, body: db.endpointView(await db.createEndpoint(c.actor.workspace.id, b.url, b.events)) };
}, dash);
route("PATCH", "/webhooks/:id", "webhooks", async (c) => {
  const b = parse(WebhookEndpointCreate.partial().extend({ enabled: z.boolean().optional() }), c.body);
  if (b.url && !allowedTarget(b.url, config.mode === "local")) throw new HttpError("invalid_request", "Webhook URLs must be public https URLs.", "url");
  const e = await db.updateEndpoint(c.actor.workspace.id, c.params.id, b);
  if (!e) throw new HttpError("not_found", `No webhook ${c.params.id}.`);
  return { status: 200, body: db.endpointView(e) };
}, dash);
route("POST", "/webhooks/:id/test", "webhooks", async (c) => {
  const e = (await db.listEndpoints(c.actor.workspace.id)).find((x) => x.id === c.params.id);
  if (!e) throw new HttpError("not_found", `No webhook ${c.params.id}.`);
  const evt = { id: db.id("evt"), type: "job.succeeded", created: Math.floor(Date.now() / 1000), data: { test: true, message: "Test event from the dashboard." } };
  await db.sql`insert into webhook_deliveries (id, workspace_id, endpoint_id, url, event_type, payload) values (${db.id("whd")}, ${c.actor.workspace.id}, ${e.id}, ${e.url}, 'job.succeeded', ${db.sql.json(evt)})`;
  bus.emit("webhooks");
  return { status: 202, body: { id: evt.id, object: "webhook_test", queued: true } };
}, dash);
route("POST", "/webhook-secret/rotate", "webhooks", async (c) => ({ status: 200, body: { webhook_secret: await db.rotateWebhookSecret(c.actor.workspace.id) } }), dash);
route("DELETE", "/webhooks/:id", "webhooks", async (c) => {
  if (!(await db.deleteEndpoint(c.actor.workspace.id, c.params.id))) throw new HttpError("not_found", `No webhook ${c.params.id}.`);
  return { status: 200, body: { id: c.params.id, object: "webhook_endpoint", deleted: true } };
}, dash);
route("GET", "/webhook-deliveries", "webhooks", async (c) => ({ status: 200, body: { object: "list", data: (await db.listDeliveries(c.actor.workspace.id)).map((d) => ({ id: d.id, url: d.url, event_type: d.event_type, status: d.status, attempts: d.attempts, last_status: d.last_status, last_error: d.last_error, created: Math.floor(new Date(d.created_at).getTime() / 1000) })) } }), dash);

// ---------------------------------------------------------------- web app routes (/app/v1, Supabase session)

const app = { area: ["app"] as Area[] };
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Fair-use state for Unlimited: past the ceiling = lowest queue priority; at pause_multiple × the ceiling = 402. */
async function fairUse(w: db.WorkspaceRow) {
  if (!APP_PLANS[w.app_plan].unlimited) return null;
  const a = await db.appAllowance(w.id);
  const pauseAt = APP_FAIR_USE.words * APP_FAIR_USE.pause_multiple;
  return { words: APP_FAIR_USE.words, pause_at: pauseAt, over: a.used >= APP_FAIR_USE.words, paused: a.used >= pauseAt };
}

async function appAccountView(w: db.WorkspaceRow) {
  const spec = APP_PLANS[w.app_plan];
  const [a, o, voices, fu, trial] = await Promise.all([db.appAllowance(w.id), db.appOverageThisPeriod(w.id), db.countVoices(w.id), fairUse(w), trialFor(w)]);
  return {
    object: "app_account" as const, plan: w.app_plan, name: spec.name, billing: w.app_billing_interval, subscribed: !!w.app_stripe_subscription_id, status: w.app_subscription_status,
    renews: Math.floor(new Date(w.app_plan_renews_at).getTime() / 1000), period_start: Math.floor(new Date(w.app_period_started_at).getTime() / 1000),
    // Without a web app plan the bucket holds only free-try words, which are reported under `trial`, not as an allowance.
    allowance: { total: w.app_plan === "none" ? 0 : a.total, used: w.app_plan === "none" ? 0 : a.used, left: w.app_plan === "none" ? 0 : Math.max(0, a.left), unlimited: spec.unlimited },
    fair_use: fu,
    overage: { available: w.app_plan !== "none" && !spec.unlimited, enabled: w.app_overage_enabled, cap_usd: w.app_overage_cap_usd, cap_options_usd: [...APP_OVERAGE.cap_options_usd],
      rate_per_1k: APP_OVERAGE.usd_per_1k, words_over: o.words, accrued_usd: o.cents / 100 },
    limits: { voices: voiceAllowance(w.plan, w.app_plan), voices_used: voices, deep: spec.deep, queue_priority: fu?.over ? 3 : spec.priority },
    api_plan: w.plan, billing_enabled: billingEnabled(), trial,
  };
}

route("GET", "/account", "account", async (c) => ({ status: 200, body: await appAccountView(c.actor.workspace) }), app);
route("PATCH", "/account", "account", async (c) => {
  const { overage } = parse(AppAccountUpdate, c.body);
  const w = c.actor.workspace;
  if (overage.enabled) {
    // Billed in arrears through Stripe: only a paid web app subscription with a word allowance can turn it on.
    if (!billingEnabled()) throw billingOff();
    if (w.app_plan === "none" || !w.app_stripe_subscription_id) throw new HttpError("permission_denied", "Pay as you go needs an active web app plan.", "overage.enabled");
    if (APP_PLANS[w.app_plan].unlimited) throw new HttpError("permission_denied", "Unlimited has no allowance to run past, so it has no pay as you go.", "overage.enabled");
  }
  const updated = await db.updateWorkspace(w.id, { app_overage_enabled: overage.enabled, app_overage_cap_usd: overage.cap_usd });
  return { status: 200, body: await appAccountView(updated!) };
}, app);

/** The documented 402 for the web app, with the numbers the page needs to offer upgrade / pay as you go / wait. */
async function reserveAppOr402(actor: Actor, credits: number, jobId: string) {
  if (actor.env === "test" || credits <= 0) return 0;
  const w = actor.workspace;
  const overdraft = APP_PLANS[w.app_plan].unlimited ? appFairUseOverdraft() : 0;
  if (await db.reserveAppCredits(w.id, credits, jobId, overdraft)) return credits;
  const a = await db.appAllowance(w.id);
  const resets = new Date(w.app_plan_renews_at).toISOString().slice(0, 10);
  const detail = w.app_plan === "none" ? " You don't have a web app plan yet; choose one on the Billing page."
    : APP_PLANS[w.app_plan].unlimited ? ` You've reached this month's fair-use pause (${(APP_FAIR_USE.words * APP_FAIR_USE.pause_multiple).toLocaleString("en-US")} words). It lifts on ${resets}, or write to support.`
    : ` This needs ${credits.toLocaleString("en-US")} words; ${Math.max(0, a.left).toLocaleString("en-US")} are left until ${resets}.`;
  throw new HttpError("insufficient_words", INSUFFICIENT_WORDS + detail, undefined, {}, { words_needed: credits, plan_words_remaining: Math.max(0, a.left), product: "app", app_plan: w.app_plan });
}

/** Queue priority for a new web app job: the plan's, or the lowest once Unlimited is past its fair-use ceiling. */
async function appPriority(actor: Actor) {
  if (actor.env === "test") return 3;
  const fu = await fairUse(actor.workspace);
  return fu?.over ? 3 : APP_PLANS[actor.workspace.app_plan].priority;
}

async function appInFlightOk(actor: Actor) {
  if ((await db.jobsInFlight(actor.workspace.id, "app")) >= actor.limits.jobs_in_flight) throw new HttpError("rate_limited", `More than ${actor.limits.jobs_in_flight} runs at once. Wait for one to finish.`, undefined, { "retry-after": "5" });
}

/**
 * Reserves a free-try rewrite. True = reserved from the try; false = no try to use (the plan path then answers 402 as
 * before). Throws the free try's own errors: over its words, a voice, one already running, or email-link sign-in only.
 */
async function trialRewrite(actor: Actor, credits: number, jobId: string, withVoice: boolean): Promise<boolean> {
  const t = await trialFor(actor.workspace);
  const extra = { product: "app", app_plan: "none", trial: t.status, trial_words_left: t.words_left, words_needed: credits };
  if (t.status === "needs_oauth") throw new HttpError("insufficient_words", TRIAL_NEEDS_OAUTH, undefined, {}, extra);
  if (t.status !== "available") return false;
  if (withVoice) throw new HttpError("permission_denied", "Voice profiles need a plan. Your free try rewrites without one.", "voice_id");
  if (credits > t.words_left) throw new HttpError("insufficient_words", TRIAL_TOO_LONG, "text", {}, extra);
  const r = await reserveTrial(actor.workspace.id, credits, jobId);
  if (r === "busy") throw new HttpError("rate_limited", "Your free rewrite is already running. Wait for it to finish.", undefined, { "retry-after": "10" });
  if (r === "too_long") throw new HttpError("insufficient_words", TRIAL_TOO_LONG, "text", {}, extra);
  return r === "ok";
}

/** The web app sends no webhooks and always follows the job (SSE or GET), so the page gets exactly the /v1 result. */
function appOnly(body: { webhook_url?: string }) {
  if (body.webhook_url) throw new HttpError("invalid_request", "The web app doesn't send webhooks. Use the API for webhooks.", "webhook_url");
}

route("POST", "/rewrite", "rewrite", async (c) => {
  const body = { ...parse(RewriteRequest, c.body), async: true };
  appOnly(body);
  const words = checkLength(body.text, LIMITS.rewrite_min_words, "Rewrite");
  if (body.strength === "deep" && !c.actor.limits.deep) throw new HttpError("permission_denied", "Deep strength needs the Pro, Ultra or Unlimited web app plan.", "strength");
  for (const p of body.preserve) if (!body.text.includes(p)) throw new HttpError("invalid_request", `preserve string not found in text: "${p.slice(0, 60)}"`, "preserve");
  if (body.voice_id) {
    const v = await db.getVoice(c.actor.workspace.id, body.voice_id);
    if (!v) throw new HttpError("not_found", `No voice ${body.voice_id} in this workspace.`, "voice_id");
    if (v.env !== c.actor.env) throw new HttpError("permission_denied", `Voice ${body.voice_id} belongs to ${v.env} mode; this request is ${c.actor.env}.`, "voice_id");
    if (v.status !== "ready") throw new HttpError("invalid_request", `Voice ${body.voice_id} is ${v.status}.`, "voice_id");
  }
  await appInFlightOk(c.actor);
  const { jobId } = jobIds();
  const credits = creditsFor("rewrite", words);
  // No web app plan: the free try (contract APP_TRIAL) pays for one rewrite, through the same reserve/settle path.
  const trial = c.actor.env === "live" && c.actor.workspace.app_plan === "none" ? await trialRewrite(c.actor, credits, jobId, !!body.voice_id) : false;
  const reserved = trial ? credits : await reserveAppOr402(c.actor, credits, jobId);
  await db.createJob({ id: jobId, workspace_id: c.actor.workspace.id, key_id: null, env: c.actor.env, type: "rewrite", request: body, estimated_seconds: estimateSeconds(words, body.strength), credits_reserved: reserved, billing_kind: "rewrite", product: "app",
    priority: trial ? APP_PLANS["app-basic"].priority : await appPriority(c.actor), trial });
  bus.emit("wake");
  c.log.job_id = jobId;
  c.log.replay = "job";
  c.log.platform = body.platform;
  return { status: 202, body: jobView((await db.getJob(c.actor.workspace.id, jobId))!) };
}, { scope: "rewrite", ...app });

route("POST", "/detect", "detect", async (c) => {
  const body = { ...parse(DetectRequest, c.body), async: true };
  appOnly(body);
  const words = checkLength(body.text, LIMITS.detect_min_words, "Detect");
  if (body.calibrate_to) throw new HttpError("permission_denied", "Calibrating Detect to a writer is an API feature (Pro API and Ultra API).", "calibrate_to");
  await appInFlightOk(c.actor);
  const { jobId } = jobIds();
  const reserved = await reserveAppOr402(c.actor, creditsFor("detect", words), jobId);
  await db.createJob({ id: jobId, workspace_id: c.actor.workspace.id, key_id: null, env: c.actor.env, type: "detection", request: body, estimated_seconds: Math.max(3, Math.ceil(words / 400)), credits_reserved: reserved, billing_kind: "detect", product: "app", priority: await appPriority(c.actor) });
  bus.emit("wake");
  c.log.job_id = jobId;
  c.log.replay = "job";
  return { status: 202, body: jobView((await db.getJob(c.actor.workspace.id, jobId))!) };
}, { scope: "detect", ...app });

/** This allowance period, per day (metadata only). */
route("GET", "/usage", "usage", async (c) => {
  const w = c.actor.workspace;
  const start = isoDay(new Date(w.app_period_started_at));
  const end = isoDay(new Date(Math.max(Date.now(), new Date(w.app_plan_renews_at).getTime() - 86_400_000)));
  const u = await db.appUsageDaily(w.id, start, end, c.actor.env);
  return { status: 200, body: { object: "app_usage", period_start: start, period_end: end, ...u } };
}, app);

/** Web app runs, newest first: kind, preset, words, status and timing. Never text. */
route("GET", "/activity", "activity", async (c) => {
  const limit = Math.max(1, Math.min(200, Number(c.query.get("limit") ?? 50) || 50));
  const data = await db.appActivity(c.actor.workspace.id, c.actor.env, { limit, before: c.query.get("before") ?? undefined });
  return { status: 200, body: { object: "list", data, has_more: data.length === limit } };
}, app);

// ---------------------------------------------------------------- server

const WEB_ORIGINS = (process.env.WEB_ORIGINS ?? "http://127.0.0.1:3411,http://localhost:3411").split(",");

function cors(req: IncomingMessage, area: Area): Record<string, string> {
  const origin = String(req.headers.origin ?? "");
  const allow = area === "api" ? "*" : WEB_ORIGINS.includes(origin) ? origin : "";
  return allow ? {
    "access-control-allow-origin": allow, "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization,content-type,idempotency-key,x-env,last-event-id",
    "access-control-expose-headers": "x-request-id,x-job-id,x-ratelimit-limit,x-ratelimit-remaining,x-ratelimit-reset,x-wordlimit-remaining,retry-after",
    "access-control-max-age": "600", ...(area !== "api" ? { vary: "origin" } : {}),
  } : {};
}

async function readBody(req: IncomingMessage): Promise<{ raw: string; json: unknown }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const ch of req) { size += (ch as Buffer).length; if (size > 4_000_000) throw new HttpError("text_too_long", "Request body over 4 MB."); chunks.push(ch as Buffer); }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return { raw, json: undefined };
  try { return { raw, json: JSON.parse(raw) }; } catch { throw new HttpError("invalid_request", "Body is not valid JSON."); }
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string>) {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

/** Sends and resolves true once the whole response was handed to the OS, false if the connection closed first. */
function sendAndWait(res: ServerResponse, status: number, body: unknown, headers: Record<string, string>): Promise<boolean> {
  if (res.headersSent) return Promise.resolve(res.writableFinished);
  return new Promise((resolve) => {
    res.once("finish", () => resolve(true));
    res.once("close", () => resolve(res.writableFinished));
    send(res, status, body, headers);
  });
}

// ---------------------------------------------------------------- /public/v1/signals: the home page's try box
/**
 * Unauthenticated, CPU-only preview of the named signals in a pasted draft (the slopless rules, no detector models,
 * no scores, nothing stored, nothing logged but the request id). Lets a visitor see what reads as AI before signing in.
 * Per-IP limits keep it cheap: 20 requests and 6,000 words a minute, 2 at once; bodies over PUBLIC_MAX_WORDS are refused.
 */
const PUBLIC_MAX_WORDS = 2_000;
const PublicSignals = z.object({ text: z.string().min(1).max(40_000), platform: z.enum(["blog", "x", "linkedin", "email"]).default("blog") });
async function publicSignals(req: IncomingMessage, res: ServerResponse, rid: string, headers: Record<string, string>) {
  if (req.method !== "POST") return send(res, 405, { error: apiError("not_found", "Use POST.", rid) }, headers);
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "?").split(",")[0].trim();
  try {
    const { json } = await readBody(req);
    const body = parse(PublicSignals, json);
    const words = countWords(body.text);
    if (words > PUBLIC_MAX_WORDS) throw new HttpError("text_too_long", `Input is ${words} words; the preview covers up to ${PUBLIC_MAX_WORDS}.`, "text");
    const lim = take(`public:${ip}`, { rpm: 20, concurrent: 2, words_per_min: 6_000 }, words);
    if (!lim.ok) return send(res, 429, { error: apiError("rate_limited", lim.reason, rid) }, { ...headers, ...lim.headers });
    try {
      const out = await previewSignals(body.text, body.platform);
      return send(res, 200, { ...out, words }, { ...headers, "cache-control": "no-store" });
    } finally { lim.release(); }
  } catch (e) {
    if (e instanceof HttpError) return send(res, ERROR_CODES[e.code] ?? 400, { error: apiError(e.code, e.message, rid, e.param ? { param: e.param } : {}) }, { ...headers, ...e.headers });
    console.error(`[public signals] ${(e as Error).message}`);
    return send(res, 500, { error: apiError("internal_error", "The preview is unavailable right now.", rid) }, headers);
  }
}

// ---------------------------------------------------------------- /internal/v1: the website's server (follow-up emails)

const InternalStart = z.object({
  access_token: z.string().min(10).max(8192),
  country: z.string().regex(/^[A-Z]{2}$/).nullable().default(null),
  consent_required: z.boolean(),
  marketing: z.boolean().nullable().default(null),
  source: z.enum(["signup_checkbox", "consent_step"]).nullable().default(null),
});
const InternalClaim = z.object({ limit: z.number().int().min(1).max(100).default(25) });
const InternalAck = z.object({ results: z.array(z.object({
  user_id: z.uuid(), claim_token: z.uuid(), step: z.enum(LIFECYCLE_STEPS), ok: z.boolean(), error: z.string().max(500).optional(),
})).max(100) });
const InternalUnsubscribe = z.object({ token: z.string().min(1).max(200) });

/** Server-to-server only: no CORS, no request log (these carry email addresses), the shared secret checked in constant time. */
async function internal(req: IncomingMessage, res: ServerResponse, url: URL, headers: Record<string, string>) {
  const auth = internalAuthorized(req.headers.authorization);
  if (auth === "unconfigured") return send(res, 503, { error: { code: "not_configured", message: "CRON_SECRET is not set on the engine." } }, headers);
  if (auth !== "ok") return send(res, 401, { error: { code: "invalid_api_key", message: "Unauthorized." } }, headers);
  if (req.method !== "POST") return send(res, 404, { error: { code: "not_found", message: "Unknown endpoint." } }, headers);
  try {
    const { json } = await readBody(req);
    switch (url.pathname) {
      case "/internal/v1/lifecycle/start": {
        const b = parse(InternalStart, json);
        const user = await supabaseUser(b.access_token);
        if (!user) return send(res, 401, { error: { code: "invalid_api_key", message: "The session expired." } }, headers);
        const r = await lifecycleStart({ userId: user.id, country: b.country, consentRequired: b.consent_required, marketing: b.marketing, source: b.source });
        return send(res, 200, { object: "lifecycle_start", ...r }, headers);
      }
      case "/internal/v1/lifecycle/claim":
        return send(res, 200, { object: "list", data: await lifecycleClaim(parse(InternalClaim, json ?? {}).limit) }, headers);
      case "/internal/v1/lifecycle/ack":
        return send(res, 200, { object: "lifecycle_ack", ...(await lifecycleAck(parse(InternalAck, json).results)) }, headers);
      case "/internal/v1/lifecycle/unsubscribe":
        return send(res, 200, { object: "unsubscribe", ok: await lifecycleUnsubscribe(parse(InternalUnsubscribe, json).token) }, headers);
      default:
        return send(res, 404, { error: { code: "not_found", message: "Unknown endpoint." } }, headers);
    }
  } catch (e) {
    if (e instanceof HttpError) return send(res, ERROR_CODES[e.code], { error: { code: e.code, message: e.message } }, headers);
    console.error(`[internal] ${(e as Error).message}`);
    return send(res, 500, { error: { code: "internal_error", message: "Something failed on our side." } }, headers);
  }
}

export function createApi() {
  return createServer(async (req, res) => {
    const t0 = Date.now();
    const rid = db.id("req");
    const url = new URL(req.url ?? "/", "http://x");
    const area: Area = url.pathname.startsWith("/dashboard/") ? "dashboard" : url.pathname.startsWith("/app/") ? "app" : "api";
    const headers: Record<string, string> = { "x-request-id": rid, ...cors(req, area) };
    if (req.method === "OPTIONS") { res.writeHead(204, headers); res.end(); return; }
    if (url.pathname === "/health" || url.pathname === "/v1/health") return send(res, 200, { ok: true, mode: config.mode }, headers);
    if (url.pathname === "/ready") {
      const database = await db.sql`select 1`.then(() => true, () => false);
      const workers = await workerHealth();
      return send(res, database ? 200 : 503, { ok: database, database, workers, mode: config.mode }, headers);
    }
    if (url.pathname === "/webhooks/stripe" && req.method === "POST") {
      // Stripe calls this directly: no API key, the signature is the authentication. Raw body is needed to verify it.
      try {
        const { raw, json } = await readBody(req);
        if (!verifyStripeSignature(raw, String(req.headers["stripe-signature"] ?? ""), stripeConfig().webhookSecret)) return send(res, 400, { error: "bad signature" }, headers);
        const done = await handleStripeEvent(json as never);
        return send(res, 200, { received: true, result: done }, headers);
      } catch (e) {
        console.error(`[stripe webhook] ${(e as Error).message}`);
        return send(res, 500, { error: "webhook failed" }, headers); // Stripe retries 5xx
      }
    }
    if (url.pathname.startsWith("/internal/v1/")) return internal(req, res, url, headers);
    if (url.pathname === "/public/v1/signals") return publicSignals(req, res, rid, headers);
    const prefix = area === "dashboard" ? "/dashboard/v1" : area === "app" ? "/app/v1" : "/v1";
    if (!url.pathname.startsWith(prefix + "/")) return send(res, 404, { error: apiError("not_found", "Unknown endpoint.", rid) }, headers);
    const path = url.pathname.slice(prefix.length);
    let matched: { r: Route; params: Record<string, string> } | null = null;
    for (const r of routes) {
      if (!r.areas.includes(area)) continue;
      const m = r.pattern.exec(path);
      if (m && r.method === req.method) { matched = { r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }; break; }
    }
    if (!matched) return send(res, 404, { error: apiError("not_found", "Unknown endpoint.", rid) }, headers);

    let actor: Actor | null = null;
    let body: unknown;
    let status = 500;
    let out: unknown;
    let release: (() => void) | null = null;
    const log: Ctx["log"] = { endpoint: matched.r.endpoint, job_id: null, words: 0, skip: false };
    let idem: { key: string; hash: string } | null = null;
    try {
      actor = await authenticate(req.headers.authorization, String(req.headers["x-env"] ?? ""), area);
      if (matched.r.scope) requireScope(actor, matched.r.scope);
      const parsed = req.method === "POST" || req.method === "PATCH" ? await readBody(req) : { raw: "", json: undefined };
      body = parsed.json;
      const words = body && typeof body === "object" && typeof (body as { text?: unknown }).text === "string" ? countWords((body as { text: string }).text) : 0;
      // Dashboard and web app page loads (GETs) are the product's own UI, not API traffic: they don't count against plan limits.
      if (!(area !== "api" && req.method === "GET")) {
        const lim = take(actor.limitKey, actor.limits, words);
        Object.assign(headers, lim.headers);
        if (!lim.ok) throw new HttpError("rate_limited", lim.reason);
        release = lim.release;
      }
      const ik = req.method === "POST" ? String(req.headers["idempotency-key"] ?? "") : "";
      let replayed: Reply | null = null;
      if (ik) {
        idem = { key: ik.slice(0, 200), hash: createHash("sha256").update(req.url + "\0" + parsed.raw).digest("hex") };
        const prev = await db.idempotencyGet(actor.workspace.id, actor.env, idem.key);
        if (prev && prev.request_hash !== idem.hash) throw new HttpError("idempotency_conflict", "This Idempotency-Key was used with a different request body.");
        if (prev && prev.status) {
          log.skip = true; idem = null;
          headers["idempotent-replayed"] = "true";
          if (prev.job_id) headers["x-job-id"] = prev.job_id;
          if (prev.response !== null) replayed = { status: prev.status, body: prev.response };
          else {
            // The original reply may have held text, which is never stored: answer from the job's current state instead
            // (an async request gets the job; a sync one gets its result if it was never collected, else 410).
            const job = prev.job_id ? await db.getJob(actor.workspace.id, prev.job_id) : null;
            if (!job) throw new HttpError("not_found", "The job created by this Idempotency-Key no longer exists.");
            replayed = prev.status === 202 ? (job.status === "queued" || job.status === "running" ? { status: 202, body: jobView(job) } : jobReply(job, log)) : syncReply(job, log);
          }
        }
      }
      const reply = replayed ?? await matched.r.handler({ req, res, rid, actor, params: matched.params, query: url.searchParams, body, headers, log });
      if (reply === "streamed") { status = 200; return; }
      status = reply.status; out = reply.body;
      if (status >= 400 && out && typeof out === "object" && "error" in out) (out as { error: { request_id: string } }).error.request_id = rid;
    } catch (e) {
      if (e instanceof HttpError) { status = ERROR_CODES[e.code]; Object.assign(headers, e.headers); out = { error: apiError(e.code, e.message, rid, { ...(e.param ? { param: e.param } : {}), ...e.extra }) }; }
      else if (e instanceof AuthError) { status = ERROR_CODES[e.code]; out = { error: apiError(e.code, e.message, rid, e.param ? { param: e.param } : {}) }; }
      else {
        const err = e as Error & { code?: string };
        const code: ErrorCode = err.code === "overloaded" ? "overloaded" : "internal_error";
        console.error(`[${rid}] ${err.stack ?? err.message}`);
        status = ERROR_CODES[code]; out = { error: apiError(code, code === "overloaded" ? "Temporary capacity limit. Retry with backoff or use async jobs." : "Something failed on our side.", rid) };
      }
    } finally {
      release?.();
    }
    // Only requests that created a job are remembered (before answering, so an immediate retry finds the key): the key,
    // a hash, the job id and, for a voice, its text-free reply.
    if (actor && idem && log.job_id && log.replay && status < 500 && status !== 429)
      await db.idempotencyPut(actor.workspace.id, actor.env, idem.key, idem.hash, status, log.job_id, log.replay === "body" ? out : null).catch((e) => console.error("[idempotency]", e.message));
    if (log.job_id) headers["x-job-id"] = log.job_id;
    // A result handed over in this response is deleted once the response has been written in full; if the client went
    // away first, the result stays (at most 60 minutes) so a retry with the same Idempotency-Key can still collect it.
    const written = await sendAndWait(res, status, out, headers);
    if (log.collect && written) await db.deleteJobResult(log.collect, "fetched").catch((e) => console.error("[collect]", e.message));
    const loggable = actor && !log.skip && (area === "api" || ["rewrite", "detect", "voices"].includes(log.endpoint) && req.method !== "GET");
    // A web app run whose body was invalid still shows in Activity (as rejected), with its preset when it parsed.
    if (area === "app" && log.endpoint === "rewrite" && !log.platform && body && typeof body === "object") {
      const pf = (body as { platform?: unknown }).platform;
      if (typeof pf === "string" && ["blog", "x", "thread", "linkedin", "email", "generic"].includes(pf)) log.platform = pf;
    }
    if (loggable) {
      const err = status >= 400 ? (out as { error?: { code?: string } })?.error?.code ?? null : null;
      const reqId = log.job_id ? "req_" + log.job_id.slice(4) : rid;
      await db.logRequest({
        id: reqId, workspace_id: actor!.workspace.id, key_id: actor!.keyId, env: actor!.env, method: req.method!, path: url.pathname, endpoint: log.endpoint,
        status, words_billed: actor!.env === "test" ? 0 : log.words, duration_ms: Date.now() - t0, job_id: log.job_id, error_code: err,
        product: area === "app" ? "app" : "api", platform: log.platform ?? null,
      }).catch((e) => console.error("[log]", e.message));
    }
  });
}

if ((import.meta as ImportMeta & { main?: boolean }).main) {
  validateProductionEnv();
  // Only jobs whose lease expired are recovered (other processes may be running theirs); the runner repeats this.
  const recovered = await recoverJobs();
  if (recovered.requeued || recovered.failed) console.log(`[engine] recovered interrupted jobs: ${recovered.requeued} re-queued, ${recovered.failed} failed`);
  const runner = process.env.RUN_JOBS === "0" ? null : startRunner();
  const server = createApi().listen(config.port, process.env.ENGINE_HOST ?? "127.0.0.1", () => console.log(`[engine] API on http://${process.env.ENGINE_HOST ?? "127.0.0.1"}:${config.port} (${config.mode} mode${runner ? ", job runner on" : ""})`));
  const shutdown = async () => {
    server.close();
    await runner?.stop();
    const { releaseAll } = await import("../workers/gate.ts");
    await releaseAll();
    await db.sql.end({ timeout: 5 });
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
