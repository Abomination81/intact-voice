/**
 * In-process job runner. Jobs are rows claimed with FOR UPDATE SKIP LOCKED, so the same code runs one job at a time on
 * the Mac (local mode, one model in memory) and several engine processes against one database.
 * Every stage becomes a job_events row: the SSE stream, the dashboard timeline and the webhooks all read those rows.
 *
 * Recovery: a claim is a lease (config.jobs.leaseSeconds) renewed by a heartbeat. Every write for the job is fenced by
 * the claim's lease token, and paid calls run through durable() (saved per job). When a process dies or stalls, its
 * lease expires, recoverJobs() re-queues the job (one more attempt) and the next claim replays the saved calls instead
 * of paying again. Failed attempts (crashes, lease expiries, internal failures) are bounded by JOB_MAX_ATTEMPTS;
 * waiting for capacity is not an attempt and is bounded only by the job deadline (JOB_DEADLINE_MINUTES). Past either
 * bound the job fails with nothing billed.
 */
import { EventEmitter } from "node:events";
import { creditsFor, ERROR_CODES, ERROR_TYPES, Rewrite, RewriteRequest, DetectRequest, Detection, type ErrorCode } from "contract";
import * as db from "../db.ts";
import { config } from "../config.ts";
import { rewrite } from "../pipeline/rewrite.ts";
import { detect } from "../pipeline/detect.ts";
import { buildVoice, VOICE_BUDGET_USD } from "../pipeline/voice.ts";
import { newBudget, type StyleCard } from "../luna.ts";
import { simulatedRewrite, simulatedDetection, simulatedVoice } from "../api/simulate.ts";
import { deliverDue } from "./webhooks.ts";
import { assertWorkersAvailable, withWorkerNotes } from "../workers/availability.ts";
import { billClosedOverage } from "../billing.ts";
import { JobAborted, JobContext, withJobContext } from "./durable.ts";
import { withSummary } from "../pipeline/shape.ts";

/** Wakes SSE listeners and sync waiters without polling the database in a tight loop. */
export const bus = new EventEmitter();
bus.setMaxListeners(0);

export const apiError = (code: ErrorCode, message: string, request_id: string, extra: Record<string, unknown> = {}) =>
  ({ type: ERROR_TYPES[code], code, message, request_id, doc_url: `/docs/errors#${code}`, ...extra });

export function jobView(job: db.JobRow) {
  return {
    id: job.id, object: "job" as const, type: job.type, env: job.env, status: job.status,
    created: Math.floor(new Date(job.created_at).getTime() / 1000),
    completed: job.completed_at ? Math.floor(new Date(job.completed_at).getTime() / 1000) : null,
    ...(job.estimated_seconds ? { estimated_seconds: job.estimated_seconds } : {}),
    poll_url: `/v1/jobs/${job.id}`,
    ...(job.progress ? { progress: job.progress } : {}),
    ...(job.result ? { result: job.result } : {}),
    // When an uncollected result is deleted (results are handed over once; see db.RESULT_TTL_MINUTES).
    ...(job.completed_at && (job.status === "succeeded" || job.status === "failed") ? { result_expires: Math.floor(new Date(job.completed_at).getTime() / 1000) + db.RESULT_TTL_MINUTES * 60 } : {}),
    ...(job.error ? { error: job.error } : {}),
  };
}

type Outcome = { status: "succeeded" | "failed"; result: unknown; error: unknown; billed: number; words: number };

/** Workers can be deliberately stopped; back off from 30 seconds to five minutes, with jitter (capped by the deadline). */
export const workerRetryDelay = (retryCount: number): number => Math.round(Math.min(300, 30 * 2 ** Math.min(retryCount, 4)) * (0.8 + Math.random() * 0.2));

async function runRewrite(job: db.JobRow, emit: (stage: string, done?: number, total?: number, note?: string) => Promise<void>): Promise<Outcome> {
  const req = RewriteRequest.parse(job.request);
  const v = req.voice_id ? await db.getVoice(job.workspace_id, req.voice_id, job.env) : null;
  const voice = v && v.status === "ready" ? { id: v.id, traits: v.traits as never, style_card: v.style_card as StyleCard } : null;
  if (job.env === "test") {
    for (const st of ["sweep", "replan", "split", "humanize", "filter", "score", "select", "post", "verify", "detect"]) await emit(st, undefined, undefined, st === "replan" || st === "humanize" ? "test key: simulated" : undefined);
    const { result, failed } = await simulatedRewrite(req, voice?.traits ?? null);
    return failed ? fidelityFailure(job, result) : { status: "succeeded", result, error: null, billed: 0, words: 0 };
  }
  const out = await rewrite(req, { voice, onStage: (e) => emit(e.stage, e.done, e.total, e.note) });
  Rewrite.parse(out.result);
  if (out.failed) return fidelityFailure(job, out.result);
  const words = out.result.usage.words_in;
  return { status: "succeeded", result: withSummary({ ...out.result, usage: { ...out.result.usage, words_billed: words } }, req), error: null, billed: creditsFor("rewrite", words), words };
}

function fidelityFailure(job: db.JobRow, result: { fidelity: { changed_facts: unknown[] } }): Outcome {
  return {
    status: "failed", result: null, billed: 0, words: 0,
    error: apiError("fidelity_failed", "A protected fact changed in the rewrite and strict fidelity is on. Nothing was billed.", job.id, { changed_facts: result.fidelity.changed_facts }),
  };
}

async function runDetect(job: db.JobRow): Promise<Outcome> {
  const req = DetectRequest.parse(job.request);
  const v = req.calibrate_to ? await db.getVoice(job.workspace_id, req.calibrate_to, job.env) : null;
  const calibration = v?.baseline ? { voice_id: v.id, baseline: (v.baseline as { ai_likelihood_mean: number }).ai_likelihood_mean } : null;
  const det = job.env === "test" ? await simulatedDetection(req.text, { ...req, calibration }) : await detect(req.text, { granularity: req.granularity, explain: req.explain, calibration });
  const billed = job.env === "test" ? 0 : creditsFor("detect", det.words);
  const result = { ...det, usage: { ...det.usage, allowance_words: billed } };
  Detection.parse(result);
  return { status: "succeeded", result, error: null, billed, words: job.env === "test" ? 0 : det.words };
}

async function runVoice(job: db.JobRow, ctx: JobContext): Promise<Outcome> {
  const { voice_id, samples } = job.request as { voice_id: string; samples: string[] };
  const built = job.env === "test" ? simulatedVoice(samples) : await buildVoice(samples, newBudget(VOICE_BUDGET_USD));
  ctx.check();
  if (!await db.setVoice(voice_id, { status: "ready", traits: built.traits, baseline: built.baseline, style_card: built.style_card }, ctx.fence)) lost(ctx);
  const v = (await db.getVoice(job.workspace_id, voice_id))!;
  return { status: "succeeded", result: db.voiceView(v), error: null, billed: 0, words: 0 };
}

/** The claim is gone: stop this attempt (the caller abandons the job without writing anything else). */
function lost(ctx: JobContext): never {
  ctx.abort("lease_lost");
  throw new JobAborted("lease_lost");
}

const log = (event: string, job: db.JobRow, extra: Record<string, unknown> = {}) =>
  console.warn(JSON.stringify({ event, job_id: job.id, lease_token: String(job.lease_token), attempt: job.retry_count + 1, ...extra }));

/** The webhook for a finished job (voice.ready carries the voice, everything else the job view). */
const endingEvent = (job: db.JobRow, out: Outcome): db.EndingEvent => (final) => {
  const type = job.type === "voice" && out.status === "succeeded" ? "voice.ready" : out.status === "succeeded" ? "job.succeeded" : "job.failed";
  return { type, payload: { id: db.id("evt"), type, created: Math.floor(Date.now() / 1000), data: job.type === "voice" && out.status === "succeeded" ? out.result : jobView(final) } };
};

const CAPACITY_MESSAGE = "The job could not finish before its deadline because model capacity stayed unavailable. Nothing was billed and your text was deleted.";

/**
 * Fails a job for good (deadline passed, or failed attempts used up): the reservation is released with nothing billed, input and
 * saved steps are deleted and job.failed is delivered, once. `fence` = this process holds it; otherwise only a queued
 * job or one whose lease expired can be failed.
 */
export async function failTerminally(jobId: string, code: "capacity_unavailable" | "internal_error", message: string, fence?: db.Fence): Promise<boolean> {
  const failed = { status: "failed" as const, result: null, billed: 0, words: 0, error: apiError(code, message, jobId) };
  const final = await db.failJobTerminal(jobId, failed.error, (f) => ({ type: "job.failed", payload: { id: db.id("evt"), type: "job.failed", created: Math.floor(Date.now() / 1000), data: jobView(f) } }), fence);
  if (!final) return false;
  console.warn(JSON.stringify({ event: "job.failed_terminal", job_id: jobId, code, attempts: final.retry_count + 1 }));
  bus.emit(jobId);
  bus.emit("webhooks");
  return true;
}

/** Seconds left before the job's deadline. */
const secondsLeft = (job: db.JobRow) => (new Date(job.created_at).getTime() + config.jobs.deadlineMinutes * 60_000 - Date.now()) / 1000;

/**
 * Waits for capacity (no endpoint, cold start, in-doubt provider request) with jittered backoff capped by the time
 * left, keeping the reservation and the saved steps. Bounded only by the deadline: waits never use up attempts.
 */
async function deferOrFail(job: db.JobRow, ctx: JobContext, reason: string) {
  const left = secondsLeft(job);
  if (left < 1) return failHeld(job, ctx, "capacity_unavailable", CAPACITY_MESSAGE);
  const retryAfter = Math.max(1, Math.min(workerRetryDelay(job.defer_count), Math.floor(left)));
  const deferred = await db.deferJob(job.id, retryAfter, ctx.fence, { reason, retry_after: retryAfter, note: "Waiting for capacity; no credits have been charged." }, "defer");
  if (!deferred) return log("job.abandoned", job, { why: "claim lost before deferral" });
  log("job.deferred", job, { reason, retry_after: retryAfter, waits: job.defer_count + 1 });
  bus.emit(job.id);
}

/** This attempt failed on our side (step bookkeeping): retry later as a new attempt, within JOB_MAX_ATTEMPTS. */
async function retryOrFail(job: db.JobRow, ctx: JobContext, reason: string) {
  const left = secondsLeft(job);
  if (left < 1) return failHeld(job, ctx, "capacity_unavailable", CAPACITY_MESSAGE);
  if (job.retry_count + 1 >= config.jobs.maxAttempts) return failHeld(job, ctx, "internal_error", `The job failed ${job.retry_count + 1} times on our side. Nothing was billed and your text was deleted.`);
  const retryAfter = Math.max(1, Math.min(workerRetryDelay(job.retry_count), Math.floor(left)));
  const requeued = await db.deferJob(job.id, retryAfter, ctx.fence, { reason, retry_after: retryAfter, note: "Retrying from saved steps; no credits have been charged." }, "attempt");
  if (!requeued) return log("job.abandoned", job, { why: "claim lost before retry" });
  log("job.retrying", job, { reason, retry_after: retryAfter });
  bus.emit(job.id);
}

async function failHeld(job: db.JobRow, ctx: JobContext, code: "capacity_unavailable" | "internal_error", message: string) {
  if (!await failTerminally(job.id, code, message, ctx.fence)) log("job.abandoned", job, { why: "claim lost before terminal failure" });
}

/** Jobs being worked on in this process (for shutdown). */
const active = new Set<JobContext>();

/** Renews the lease every heartbeat; marks the attempt lost or overdue when renewal fails or the deadline passes. */
function heartbeat(ctx: JobContext) {
  let lastHeld = Date.now();
  const beat = async () => {
    try {
      const r = await db.renewLease(ctx.fence);
      if (!r.held) return ctx.abort("lease_lost");
      lastHeld = Date.now();
      if (r.overdue) ctx.abort("deadline");
    } catch (e) {
      // Without renewals the lease may already be gone; stop starting paid calls before another process takes over.
      if (Date.now() - lastHeld >= config.jobs.leaseSeconds * 1000) ctx.abort("lease_lost", e);
    }
  };
  const timer = setInterval(() => void beat(), config.jobs.heartbeatSeconds * 1000);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}

/** Runs one claimed job to its end, a deferral, or abandonment when the claim is lost. Never throws. */
export async function runJob(job: db.JobRow): Promise<void> {
  const ctx = new JobContext(db.fenceOf(job));
  active.add(ctx);
  const beat = heartbeat(ctx);
  try { await withJobContext(ctx, () => attempt(job, ctx)); }
  catch (e) {
    // A database failure while ending the job: the lease expires and recovery re-queues it (saved steps survive).
    console.error(JSON.stringify({ event: "job.attempt_error", job_id: job.id, error: (e as Error).message }));
  } finally { beat.stop(); active.delete(ctx); }
}

async function attempt(job: db.JobRow, ctx: JobContext): Promise<void> {
  const fence = ctx.fence;
  let progress = { stage: null as string | null, done: 0, total: 0 };
  let lastWrite = 0;
  const emit = async (stage: string, done?: number, total?: number, note?: string) => {
    ctx.check();
    const changed = stage !== progress.stage;
    progress = { stage, done: done ?? (changed ? 0 : progress.done), total: total ?? (changed ? 0 : progress.total) };
    // Stage changes are always events; within-stage progress is throttled to one write per second.
    if (changed || Date.now() - lastWrite > 1000 || (done && done === total)) {
      lastWrite = Date.now();
      if (!await db.setProgress(job.id, progress, fence)) lost(ctx);
      if (!await db.addEvent(job.id, "job.stage", stage, { done: progress.done, total: progress.total, ...(note ? { note } : {}) }, fence)) lost(ctx);
      bus.emit(job.id);
    }
  };
  if (!await db.addEvent(job.id, "job.running", null, job.retry_count ? { attempt: job.retry_count + 1 } : {}, fence)) return log("job.abandoned", job, { why: "claim lost before start" });
  bus.emit(job.id);
  let out: Outcome | null = null;
  let failure: unknown = null;
  try {
    // GPU pool notes (e.g. "warming GPU workers" during a provider cold start) become job.stage events on the current stage.
    const note = async (text: string) => { if (await db.addEvent(job.id, "job.stage", progress.stage, { done: progress.done, total: progress.total, note: text }, fence)) bus.emit(job.id); };
    out = await withWorkerNotes(note, async () => {
      if (job.env === "live") await assertWorkersAvailable(job.type);
      return job.type === "rewrite" ? await runRewrite(job, emit) : job.type === "detection" ? await runDetect(job) : await runVoice(job, ctx);
    });
  } catch (e) { failure = e; }

  // The attempt's own state decides first: the pipeline may have caught an abort and carried on with a fallback.
  if (ctx.reason === "lease_lost" || ctx.reason === "shutdown") return log("job.abandoned", job, { why: ctx.reason, steps: ctx.stats });
  if (ctx.reason === "deadline") return failHeld(job, ctx, "capacity_unavailable", CAPACITY_MESSAGE);
  if (ctx.reason === "infra") return retryOrFail(job, ctx, "recovering");
  if (failure) {
    const err = failure as Error & { code?: string; workersUnavailable?: boolean };
    const code: ErrorCode = err.code && err.code in ERROR_CODES ? (err.code as ErrorCode) : "internal_error";
    if (code === "overloaded") return deferOrFail(job, ctx, err.workersUnavailable ? "workers_unreachable" : "capacity_unavailable");
    console.error(`[job ${job.id}] ${err.stack ?? err.message}`);
    out = { status: "failed", result: null, billed: 0, words: 0, error: apiError(code, code === "internal_error" ? "The job failed on our side. Nothing was billed." : err.message, job.id) };
    if (job.type === "voice" && !await db.setVoice((job.request as { voice_id: string }).voice_id, { status: "failed", error: err.message.slice(0, 300) }, fence)) return log("job.abandoned", job, { why: "claim lost before voice failure" });
  }
  const done = out!;
  const final = await db.completeJob(fence, done, endingEvent(job, done));
  if (!final) return log("job.abandoned", job, { why: "claim lost before completion", steps: ctx.stats });
  if (ctx.stats.replayed || ctx.stats.resumed) log("job.resumed_finished", job, { steps: ctx.stats });
  // Usage-threshold webhooks are about the API allowance; web app jobs draw on their own allowance and send no webhooks.
  if (job.credits_reserved > 0 && job.product !== "app") {
    const crossed = await db.crossedThresholds(job.workspace_id).catch(() => ({ thresholds: [] as number[], percent: 0 }));
    for (const t of crossed.thresholds)
      await db.enqueueDeliveries(job.workspace_id, "usage.threshold", { id: db.id("evt"), type: "usage.threshold", created: Math.floor(Date.now() / 1000), data: { threshold_percent: t, used_percent: crossed.percent } }).catch((e) => console.error("[thresholds]", e.message));
  }
  bus.emit(job.id);
  bus.emit("webhooks");
}

/**
 * Lease-expiry recovery, safe to run in every process at once: running jobs whose lease expired are re-queued (one
 * more attempt; saved steps make the retry resume) or, past the attempt limit or the deadline, failed for good.
 * Queued jobs past the deadline (including ones that never ran) fail the same way, so their input does not linger.
 */
export async function recoverJobs(): Promise<{ requeued: number; failed: number }> {
  let requeued = 0, failed = 0;
  for (const r of await db.expiredLeases()) {
    if (r.overdue) failed += Number(await failTerminally(r.id, "capacity_unavailable", CAPACITY_MESSAGE));
    else if (r.retry_count + 1 >= config.jobs.maxAttempts) failed += Number(await failTerminally(r.id, "internal_error", `The job stopped unexpectedly ${r.retry_count + 1} times. Nothing was billed and your text was deleted.`));
    else if (await db.requeueExpired(r.id)) { requeued++; console.warn(JSON.stringify({ event: "job.lease_expired", job_id: r.id, attempt: r.retry_count + 2 })); bus.emit(r.id); }
  }
  for (const r of await db.overdueQueued()) failed += Number(await failTerminally(r.id, "capacity_unavailable", CAPACITY_MESSAGE));
  if (requeued) bus.emit("wake");
  return { requeued, failed };
}

/** How often the runner enforces retention (the requirement is at least every 10 minutes). */
export const RETENTION_INTERVAL_MS = 60_000;

/** Polls the queue; `wake()` skips the wait when a job is created in this process. */
export function startRunner(opts: { concurrency?: number; pollMs?: number } = {}) {
  const concurrency = opts.concurrency ?? (config.mode === "local" ? 1 : Number(process.env.JOB_CONCURRENCY ?? 4));
  const pollMs = opts.pollMs ?? 1000;
  let stopped = false;
  let wakeUp: (() => void) | null = null;
  const sleep = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); wakeUp = () => { clearTimeout(t); r(); }; });
  const wake = () => wakeUp?.();
  bus.on("wake", wake);
  const loops = Array.from({ length: concurrency }, async () => {
    while (!stopped) {
      const job = await db.claimJob().catch((e) => { console.error("[runner] claim failed:", e.message); return null; });
      if (job) await runJob(job); else await sleep(pollMs);
    }
  });
  const hooks = (async () => {
    while (!stopped) {
      await deliverDue(fetch, config.mode === "local").catch((e) => console.error("[webhooks]", e.message));
      await new Promise<void>((r) => { const t = setTimeout(r, 2000); bus.once("webhooks", () => { clearTimeout(t); r(); }); });
    }
  })();
  // Lease recovery every heartbeat interval. Retention and allowance resets every minute (results are held at most 60
  // minutes); closed overage periods are invoiced every ten minutes. Several engine processes may run these at once:
  // every step is idempotent.
  const recover = () => recoverJobs().catch((e) => console.error("[recovery]", e.message));
  void recover();
  const recovery = setInterval(recover, config.jobs.heartbeatSeconds * 1000);
  const housekeeping = () => {
    db.enforceRetention().catch((e) => console.error("[retention]", e.message));
    db.refillDuePlans().catch((e) => console.error("[refill]", e.message));
    db.refillDueAppPlans().catch((e) => console.error("[refill app]", e.message));
  };
  let ticks = 0;
  const tick = () => {
    housekeeping();
    if (ticks++ % 10 === 0) billClosedOverage().catch((e) => console.error("[overage billing]", e.message));
  };
  tick();
  const retention = setInterval(tick, RETENTION_INTERVAL_MS);
  return {
    wake,
    async stop() {
      stopped = true; wake(); bus.emit("webhooks"); clearInterval(retention); clearInterval(recovery); bus.off("wake", wake);
      // Hand running jobs back at once: no new paid calls here, and recovery anywhere can re-queue them now.
      for (const ctx of active) { ctx.abort("shutdown"); await db.releaseLease(ctx.fence).catch(() => {}); }
      await Promise.race([Promise.all([...loops, hooks]), new Promise((r) => setTimeout(r, 5000))]);
    },
  };
}
