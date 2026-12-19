/**
 * Durable steps: every PAID or SLOW external call (Luna/OpenAI, GPU humanize, GPU detect) inside a job runs through
 * `durable()`, which saves its output per job. If the job is retried after a crash, a worker loss or a lease expiry,
 * the pipeline re-runs from the top and every saved call returns its stored output instead of paying again. The
 * pipeline is deterministic apart from these calls, so the replay follows the same path up to the failure point.
 *
 * INTERFACE (shared by engine/src/workers/** and engine/src/luna.ts). Keep it stable:
 *   durable(kind, input, fn, opts?)
 *     kind   short stable name, e.g. "luna.json", "humanize.completion", "detect.score"
 *     input  JSON-serialisable call input; with kind and an occurrence counter it forms the step key
 *     fn     performs the call. ctx.ref is a provider reference saved by an earlier attempt (e.g. a RunPod request id)
 *            or null; ctx.saveRef(ref) persists one BEFORE waiting on a long remote call, so a retry can poll the
 *            existing provider job instead of submitting (and paying for) it again.
 *     opts.onReplay(output)  called when a saved output is returned, e.g. to re-apply recorded Luna usage to the budget.
 *     opts.usage(output)     optional: usage/cost metadata to store beside the output (job_steps.usage).
 *     opts.cacheError(err)   optional: true = save this failure and throw it again on replay instead of calling fn
 *                            (only for failures the pipeline treats as final; never for retryable `overloaded`).
 * Outside a job context (CLI, eval, tests that don't opt in) it simply runs fn({ ref: null, saveRef: async () => {} }).
 *
 * Step key = kind + ":" + sha256(stable JSON of input) + ":" + n, where n counts earlier calls with the same kind and
 * input in this attempt (n identical rewrites of one draft get n keys). Outputs must be JSON-serialisable: the first
 * run already returns the JSON round-trip of fn's result, so a replay returns exactly the same value.
 *
 * Writes are fenced by the job's lease token. Once the lease is lost (heartbeat failed, another process reclaimed the
 * job) or the job's deadline passed, durable() refuses to start new calls and throws JobAborted; the runner then
 * abandons (lease lost) or fails the job (deadline) without settling or delivering anything from this process.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import * as db from "../db.ts";
import { diagnosticCall } from "../pipeline/diagnostics.ts";

export type StepCtx = { ref: unknown | null; saveRef(ref: unknown): Promise<void> };
export type DurableOpts<T> = { onReplay?: (output: T) => void; usage?: (output: T) => unknown; cacheError?: (error: unknown) => boolean };

/** Why a job attempt stopped early. lease_lost / shutdown: another process owns the job now. infra: step bookkeeping failed. */
export type AbortReason = "lease_lost" | "deadline" | "shutdown" | "infra";

export class JobAborted extends Error {
  readonly reason: AbortReason;
  constructor(reason: AbortReason, message = `job attempt stopped: ${reason}`) { super(message); this.reason = reason; this.name = "JobAborted"; }
}

export type StepStats = { started: number; replayed: number; resumed: number; failedReplayed: number };

/** One attempt at one job: the claim (fence), per-key occurrence counters and the abort state. */
export class JobContext {
  readonly fence: db.Fence;
  readonly counters = new Map<string, number>();
  readonly stats: StepStats = { started: 0, replayed: 0, resumed: 0, failedReplayed: 0 };
  readonly controller = new AbortController();
  reason: AbortReason | null = null;
  constructor(fence: db.Fence) { this.fence = fence; }
  get signal() { return this.controller.signal; }
  /** First reason wins; aborts the signal so long waits (e.g. polling a provider) can stop. */
  abort(reason: AbortReason, cause?: unknown) {
    if (this.reason) return;
    this.reason = reason;
    if (cause) console.error(JSON.stringify({ event: "job.attempt_aborted", job_id: this.fence.jobId, reason, error: (cause as Error)?.message }));
    this.controller.abort(new JobAborted(reason));
  }
  check() { if (this.reason) throw new JobAborted(this.reason); }
}

const store = new AsyncLocalStorage<JobContext>();

/** Runs fn with ctx as the current job context (the runner does this for every claimed job). */
export const withJobContext = <T>(ctx: JobContext, fn: () => Promise<T>): Promise<T> => store.run(ctx, fn);

/** For worker adapters: the current job's id and an AbortSignal that fires when this attempt must stop. */
export function currentJob(): { jobId: string; signal: AbortSignal } | null {
  const ctx = store.getStore();
  return ctx ? { jobId: ctx.fence.jobId, signal: ctx.signal } : null;
}

/** JSON with object keys sorted recursively; undefined members dropped as JSON.stringify does. */
export function stableJson(v: unknown): string {
  return JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val)
    ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, (val as Record<string, unknown>)[k]]))
    : val));
}

export const stepHash = (input: unknown) => createHash("sha256").update(stableJson(input ?? null)).digest("hex");

const roundTrip = <T>(v: T): T => (v === undefined ? (null as T) : JSON.parse(JSON.stringify(v)));

/** Errors that must never be saved: aborts and anything the queue retries. */
const retryable = (e: unknown) => e instanceof JobAborted || (e as { code?: string })?.code === "overloaded";

export async function durable<T>(kind: string, input: unknown, fn: (ctx: StepCtx) => Promise<T>, opts: DurableOpts<T> = {}): Promise<T> {
  return diagnosticCall(kind, input, () => performDurable(kind, input, fn, opts));
}

async function performDurable<T>(kind: string, input: unknown, fn: (ctx: StepCtx) => Promise<T>, opts: DurableOpts<T> = {}): Promise<T> {
  const ctx = store.getStore();
  if (!ctx) return fn({ ref: null, saveRef: async () => {} });
  // The key is fixed synchronously, before any await, so the order of calls alone decides occurrence numbers.
  const base = `${kind}:${stepHash(input)}`;
  const n = ctx.counters.get(base) ?? 0;
  ctx.counters.set(base, n + 1);
  const key = `${base}:${n}`;
  ctx.check();

  // Bookkeeping failures stop the attempt (the runner re-queues it) rather than risk paying twice or diverging.
  const book = async <R>(op: () => Promise<R>): Promise<R> => {
    try { return await op(); }
    catch (e) { ctx.abort("infra", e); throw new JobAborted("infra"); }
  };
  const held = (ok: boolean) => { if (!ok) { ctx.abort("lease_lost"); throw new JobAborted("lease_lost"); } };

  const saved = await book(() => db.getStep(ctx.fence.jobId, key));
  if (saved?.status === "done") {
    ctx.stats.replayed++;
    const out = saved.output as T;
    opts.onReplay?.(out);
    return out;
  }
  if (saved?.status === "failed" && saved.error) {
    ctx.stats.failedReplayed++;
    throw Object.assign(new Error(saved.error.message), saved.error.code ? { code: saved.error.code } : {}, { replayed: true });
  }
  ctx.check();
  if (!saved) held(await book(() => db.startStep(ctx.fence, key, kind)));
  else ctx.stats.resumed++;
  ctx.stats.started++;

  const ref = saved?.status === "ref_saved" ? saved.ref ?? null : null;
  let out: T;
  try {
    out = roundTrip(await fn({
      ref,
      saveRef: async (r: unknown) => { ctx.check(); held(await book(() => db.saveStepRef(ctx.fence, key, kind, roundTrip(r)))); },
    }));
  } catch (e) {
    if (!retryable(e) && !ctx.reason && opts.cacheError?.(e)) {
      const err = e as Error & { code?: string };
      held(await book(() => db.finishStep(ctx.fence, key, kind, { error: { message: String(err?.message ?? e).slice(0, 500), ...(typeof err?.code === "string" ? { code: err.code } : {}) } })));
    }
    throw e;
  }
  held(await book(() => db.finishStep(ctx.fence, key, kind, { output: out, usage: opts.usage?.(out) })));
  return out;
}
