/**
 * GPU worker pool: routes each atomic GPU call (one humanize completion, one detect score batch) to an endpoint.
 *
 * Routing, per kind of work:
 *   - priority tiers: the lowest `priority` tier with spare capacity wins; higher tiers absorb overflow and failures
 *   - least in flight within a tier (ratio to maxInFlight), round-robin on ties
 *   - per-endpoint concurrency cap (maxInFlight): when every usable endpoint is full the call waits for a slot
 *   - circuit breaker per endpoint: N consecutive retryable failures open it for a cooldown (doubling, max 5 min);
 *     after the cooldown one half-open probe call decides whether it closes again. Repeated openings without a success,
 *     or auth/404/TLS errors, mark the endpoint misconfigured (alert log line, rechecked every 10 minutes)
 *   - failover: a retryable failure moves the SAME call to the next endpoint/provider, sequentially. A call is never sent
 *     to two endpoints at once (no hedging: it would double GPU cost)
 *
 * Cold starts: dispatch itself triggers provider scale-up. While a provider reports queued/no worker ready, the call
 * waits up to WORKER_COLD_START_SECONDS, emitting a "warming GPU workers" job note; past the budget it throws a
 * retryable `overloaded` error so the job is deferred (nothing billed) instead of failing.
 *
 * Durable steps: callers wrap every call in durable() (engine/src/jobs/durable.ts) and pass its ctx here. Async
 * providers save their request id via ctx.saveRef right after submission; with ctx.ref set the pool resumes (polls) that
 * request instead of submitting it again.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { config, loadWorkerPool, type EndpointConfig, type WorkKind } from "../config.ts";
import { WorkerError } from "./errors.ts";
import { unavailable } from "./unavailable.ts";
import { directAdapter } from "./providers/direct.ts";
import { runpodAdapter } from "./providers/runpod.ts";
import { vastGatewayAdapter, PREPARE_TIMEOUT_MS } from "./providers/vast-gateway.ts";

export type { EndpointConfig, WorkKind };

export type StepCtx = { ref: unknown | null; saveRef(ref: unknown): Promise<void> };

/** Injected side effects, so tests drive providers with mocked fetch and a virtual clock. */
export type Deps = {
  fetch: typeof fetch;
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  now(): number;
  env: Record<string, string | undefined>;
  log(line: Record<string, unknown>): void;
};

export type ProviderRef = { provider: "runpod"; endpoint: string; endpointId: string; requestId: string; submittedAt: number };

export type EndpointHealth = "unknown" | "ready" | "cold" | "degraded" | "misconfigured" | "down";

export type EndpointState = {
  cfg: EndpointConfig;
  inFlight: number;
  breaker: { state: "closed" | "open" | "half_open"; failures: number; openedAt: number; cooldownMs: number; probing: boolean; opens: number };
  health: EndpointHealth;
  reason?: string;
  misconfiguredAt?: number;
  lastError?: { kind: string; status?: number; at: number };
  lastOkAt?: number;
  /** In-flight shared POST /prepare (vast-gateway): concurrent jobs wait on one preparation. */
  preparing?: Promise<void>;
};

/** What an adapter gets for one call. */
export type CallContext = {
  kind: WorkKind;
  body: Record<string, unknown>;
  /** Execution deadline once a worker is running the call. */
  timeoutMs: number;
  /** Cold-start budget for this call (WORKER_COLD_START_SECONDS). */
  coldStartMs: number;
  step: StepCtx;
  signal?: AbortSignal;
  cold: ColdTracker;
  deps: Deps;
  token(): string | undefined;
};

export type Probe = { state: EndpointHealth; reason?: string; kinds?: Partial<Record<WorkKind, boolean>> };

export interface Adapter {
  /** Run one atomic call. Throws WorkerError. */
  call(ep: EndpointState, c: CallContext): Promise<unknown>;
  /** Resume a call submitted by an earlier attempt (async providers). Throws WorkerError("gone") if it no longer exists. */
  resume?(ep: EndpointState, ref: ProviderRef, c: CallContext): Promise<unknown>;
  /** Readiness without triggering scale-up or paid work. */
  probe(ep: EndpointState, deps: Deps): Promise<Probe>;
  /** Explicit capacity preparation (may start a worker). Only the Vast gateway has one. */
  prepare?(ep: EndpointState, deps: Deps, signal?: AbortSignal): Promise<void>;
}

const ADAPTERS: Record<EndpointConfig["provider"], Adapter> = { direct: directAdapter, runpod: runpodAdapter, "vast-gateway": vastGatewayAdapter };

// ---------------------------------------------------------------- job notes ("warming GPU workers")

type NoteFn = (note: string) => unknown;
const notes = new AsyncLocalStorage<NoteFn>();

/** The job runner wraps a job in this so pool calls deep in the pipeline can add a job event note. */
export function withWorkerNotes<T>(onNote: NoteFn, fn: () => Promise<T>): Promise<T> {
  return notes.run(onNote, fn);
}

function currentNote(): NoteFn {
  const fn = notes.getStore();
  return (text) => { try { void Promise.resolve(fn?.(text)).catch(() => {}); } catch { /* notes are best effort */ } };
}

export const WARMING_NOTE = "Warming GPU workers (cold start). The job waits for capacity; nothing is billed while it waits.";

/** Tracks continuous "queued / no worker ready" time for one call against the cold-start budget. */
export class ColdTracker {
  private since: number | null = null;
  private lastNote = 0;
  private notedOnce = false;
  private readonly budgetMs: number;
  private readonly note: NoteFn;
  private readonly now: () => number;
  private readonly noteAfterMs: number;
  constructor(budgetMs: number, note: NoteFn, now: () => number, noteAfterMs = 3000) {
    this.budgetMs = budgetMs; this.note = note; this.now = now; this.noteAfterMs = noteAfterMs;
  }
  /** Provider reports the call queued with no worker ready yet. Returns false once the budget is spent. */
  waiting(provider: string): boolean {
    const t = this.now();
    this.since ??= t;
    const waited = t - this.since;
    if (waited >= this.noteAfterMs && (!this.notedOnce || t - this.lastNote >= 60_000)) {
      this.note(this.notedOnce ? `Still warming GPU workers on ${provider} (${Math.round(waited / 1000)}s).` : WARMING_NOTE);
      this.notedOnce = true;
      this.lastNote = t;
    }
    return waited < this.budgetMs;
  }
  /** A worker picked the call up. */
  warm() { this.since = null; }
  get waitedMs() { return this.since === null ? 0 : this.now() - this.since; }
}

// ---------------------------------------------------------------- the pool

export type PoolOptions = {
  coldStartMs: number;
  breakerFailures: number;
  breakerCooldownMs: number;
  breakerMaxCooldownMs: number;
  /** Breaker openings in a row (no success between) that mark an endpoint misconfigured. */
  misconfiguredAfterOpens: number;
  misconfiguredRecheckMs: number;
  /** Cache for status() probes. */
  probeCacheMs: number;
  /** True for the DETECT_URL/HUMANIZE_URL compatibility pool (local spawn and the model gate stay in charge). */
  legacy: boolean;
};

export const defaultDeps: Deps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms, signal) => new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); signal?.removeEventListener("abort", done); resolve(); }
    signal?.addEventListener("abort", done, { once: true });
  }),
  now: () => Date.now(),
  env: process.env,
  log: (line) => console.warn(JSON.stringify(line)),
};

export type CallOptions = { timeoutMs?: number; signal?: AbortSignal; onNote?: NoteFn };

export type EndpointStatus = {
  name: string; provider: string; kinds: WorkKind[]; region?: string; priority: number;
  state: EndpointHealth; reason?: string; breaker: string; in_flight: number; max_in_flight: number | null;
  last_error?: { kind: string; status?: number; at: string }; last_ok?: string;
};

const isRef = (r: unknown): r is ProviderRef => !!r && typeof r === "object" && (r as ProviderRef).provider === "runpod" && typeof (r as ProviderRef).requestId === "string";

export class WorkerPool {
  readonly endpoints: EndpointState[];
  readonly opts: PoolOptions;
  readonly deps: Deps;
  private rr = 0;
  private waiters = new Set<() => void>();
  private probeCache: { at: number; value: Probe[] } | null = null;

  constructor(endpoints: EndpointConfig[], opts: Partial<PoolOptions> = {}, deps: Partial<Deps> = {}) {
    this.opts = {
      coldStartMs: config.workers.coldStartSeconds * 1000, breakerFailures: config.workers.breakerFailures,
      breakerCooldownMs: config.workers.breakerCooldownSeconds * 1000, breakerMaxCooldownMs: 300_000,
      misconfiguredAfterOpens: 3, misconfiguredRecheckMs: 600_000, probeCacheMs: 10_000, legacy: false, ...opts,
    };
    this.deps = { ...defaultDeps, ...deps };
    this.endpoints = endpoints.map((cfg) => ({ cfg, inFlight: 0, health: "unknown", breaker: { state: "closed", failures: 0, openedAt: 0, cooldownMs: this.opts.breakerCooldownMs, probing: false, opens: 0 } }));
  }

  get legacy() { return this.opts.legacy; }
  endpointsFor(kind: WorkKind) { return this.endpoints.filter((e) => e.cfg.kinds.includes(kind)); }

  /** Run one atomic call. Resolves to the worker's JSON body (llama-server /completion, detect /score). */
  async call(kind: WorkKind, body: Record<string, unknown>, step: StepCtx, o: CallOptions = {}): Promise<unknown> {
    const cold = new ColdTracker(this.opts.coldStartMs, o.onNote ?? currentNote(), this.deps.now);
    const ctxFor = (ep: EndpointState): CallContext => ({
      kind, body, step, signal: o.signal, cold, deps: this.deps, timeoutMs: o.timeoutMs ?? 10 * 60_000, coldStartMs: this.opts.coldStartMs,
      token: () => (ep.cfg.tokenEnv ? this.deps.env[ep.cfg.tokenEnv]?.trim() || undefined : undefined),
    });

    // 1. A previous attempt already submitted this call: poll it rather than pay for it again.
    if (step.ref) {
      const ref = step.ref;
      const ep = isRef(ref) ? this.endpoints.find((e) => e.cfg.name === ref.endpoint && e.cfg.provider === ref.provider) : undefined;
      const adapter = ep && ADAPTERS[ep.cfg.provider];
      if (ep && adapter?.resume && isRef(ref)) {
        ep.inFlight++;
        try {
          const out = await adapter.resume(ep, ref, ctxFor(ep));
          this.succeeded(ep);
          return out;
        } catch (e) {
          const err = e instanceof WorkerError ? e : new WorkerError("worker_failed", "Saved GPU request could not be resumed.", { cause: e });
          if (err.kind === "cold_timeout") throw this.coldTimeout(err);
          if (err.kind === "in_doubt") throw this.inDoubt(ep, err);
          if (err.kind === "aborted" || err.kind === "bad_request") throw this.terminal(err, o.signal);
          if (err.kind === "misconfigured") this.misconfigured(ep, err);
          else if (err.kind !== "gone") this.failed(ep, err);
          this.deps.log({ event: "gpu.resume_resubmit", endpoint: ep.cfg.name, kind, reason: err.kind });
        } finally { this.release(ep, false); }
      } else {
        // Only reachable after an operator removed/renamed the endpoint: resubmitting may repeat paid work once.
        this.deps.log({ event: "gpu.resume_unknown_endpoint", kind, endpoint: isRef(ref) ? ref.endpoint : null });
      }
    }

    // 2. Fresh dispatch with sequential failover.
    const tried = new Set<string>();
    let last: WorkerError | null = null;
    for (;;) {
      const slot = await this.acquire(kind, tried, o.signal);
      if (!slot) break;
      const ep = slot.ep;
      tried.add(ep.cfg.name);
      try {
        const out = await ADAPTERS[ep.cfg.provider].call(ep, ctxFor(ep));
        this.succeeded(ep);
        return out;
      } catch (e) {
        const err = e instanceof WorkerError ? e : new WorkerError("worker_failed", `GPU endpoint ${ep.cfg.name} failed.`, { cause: e });
        last = err;
        if (err.kind === "misconfigured") { this.misconfigured(ep, err); continue; }
        if (err.kind === "gone") { this.failed(ep, err); continue; }
        if (err.retryable) { this.failed(ep, err); continue; }
        if (err.kind === "cold_timeout") { ep.health = "cold"; throw this.coldTimeout(err); }
        if (err.kind === "in_doubt") throw this.inDoubt(ep, err);
        if (err.kind === "bad_request") this.succeeded(ep); // the endpoint works; the input was rejected
        throw this.terminal(err, o.signal);
      } finally { this.release(ep, slot.probe); }
    }
    if (o.signal?.aborted) throw this.terminal(new WorkerError("aborted", "GPU call abandoned."), o.signal);
    throw unavailable(last
      ? `GPU workers unavailable for ${kind} (${last.kind}). Your job will wait for capacity.`
      : `No usable GPU endpoint for ${kind}. Your job will wait for capacity.`, last ?? undefined);
  }

  /**
   * Cold-start preparation for Vast gateway endpoints, before a job spends on Luna: one shared POST {detect}/prepare per
   * endpoint at a time (concurrent jobs wait on the same request; bounded at 16 minutes). Each waiter gets the
   * "warming GPU workers" note after a few seconds and stops waiting when its own job is aborted. Resolves false when the
   * pool has no gateway to prepare; throws the retryable `overloaded` error when preparation fails.
   */
  async prepareGateways(o: { signal?: AbortSignal; onNote?: NoteFn; kinds?: WorkKind[] } = {}): Promise<boolean> {
    const kinds = o.kinds ?? ["humanize", "detect"];
    const gateways = this.endpoints.filter((ep) => ep.cfg.provider === "vast-gateway" && ep.cfg.kinds.some((k) => kinds.includes(k)));
    if (!gateways.length) return false;
    const ep = gateways.filter((g) => this.usable(g)).sort((a, b) => a.cfg.priority - b.cfg.priority)[0];
    if (!ep) throw unavailable("The Vast gateway is unavailable. Your job will wait for capacity.");
    ep.preparing ??= ADAPTERS["vast-gateway"].prepare!(ep, this.deps, AbortSignal.timeout(PREPARE_TIMEOUT_MS))
      .then(() => { if (ep.health !== "misconfigured") ep.health = "ready"; })
      .finally(() => { ep.preparing = undefined; });
    const note = o.onNote ?? currentNote();
    const timer = setTimeout(() => note(WARMING_NOTE), 3000);
    timer.unref?.();
    try {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(o.signal!.reason instanceof Error ? o.signal!.reason : unavailable("GPU preparation abandoned."));
        if (o.signal?.aborted) return onAbort();
        o.signal?.addEventListener("abort", onAbort, { once: true });
        ep.preparing!.then(resolve, reject).finally(() => o.signal?.removeEventListener("abort", onAbort));
      });
      return true;
    } catch (e) {
      if (e instanceof WorkerError) {
        ep.lastError = { kind: e.kind, status: e.status, at: this.deps.now() };
        throw unavailable("GPU preparation failed. Your job will wait for capacity.", e);
      }
      throw e;
    } finally { clearTimeout(timer); }
  }

  /** Probe every endpoint (cached briefly). Never triggers scale-up or paid work. */
  async status(): Promise<EndpointStatus[]> {
    const now = this.deps.now();
    if (!this.probeCache || now - this.probeCache.at >= this.opts.probeCacheMs) {
      const value = await Promise.all(this.endpoints.map(async (ep) => {
        if (ep.health === "misconfigured" && now - (ep.misconfiguredAt ?? 0) < this.opts.misconfiguredRecheckMs) return { state: "misconfigured", reason: ep.reason } as Probe;
        const probe = await ADAPTERS[ep.cfg.provider].probe(ep, this.deps).catch(() => ({ state: "down" }) as Probe);
        if (probe.state === "misconfigured") this.misconfigured(ep, new WorkerError("misconfigured", probe.reason ?? "rejected by provider"));
        else if (probe.state !== "unknown" && ep.health !== "degraded") ep.health = probe.state;
        return probe;
      }));
      this.probeCache = { at: now, value };
    }
    const probes = this.probeCache.value;
    return this.endpoints.map((ep, i) => ({
      name: ep.cfg.name, provider: ep.cfg.provider, kinds: ep.cfg.kinds, ...(ep.cfg.region ? { region: ep.cfg.region } : {}), priority: ep.cfg.priority,
      state: ep.breaker.state === "open" && ep.health !== "misconfigured" ? "degraded" : (probes[i]?.state === "unknown" ? ep.health : probes[i]?.state ?? ep.health),
      ...(ep.reason || probes[i]?.reason ? { reason: ep.reason ?? probes[i]?.reason } : {}),
      breaker: ep.breaker.state, in_flight: ep.inFlight, max_in_flight: Number.isFinite(ep.cfg.maxInFlight) ? ep.cfg.maxInFlight : null,
      ...(ep.lastError ? { last_error: { kind: ep.lastError.kind, ...(ep.lastError.status ? { status: ep.lastError.status } : {}), at: new Date(ep.lastError.at).toISOString() } } : {}),
      ...(ep.lastOkAt ? { last_ok: new Date(ep.lastOkAt).toISOString() } : {}),
    }));
  }

  /** Per-kind availability for /ready: scaled-to-zero ("cold") and not-yet-observed serverless endpoints count as fine. */
  async kindHealth(): Promise<Record<WorkKind, boolean> & { pool: EndpointStatus[] }> {
    const pool = await this.status();
    const probes = this.probeCache?.value ?? [];
    const ok = (kind: WorkKind) => this.endpoints.some((ep, i) => ep.cfg.kinds.includes(kind) && (probes[i]?.kinds?.[kind] ?? ["ready", "cold", "unknown"].includes(pool[i].state)));
    return { humanize: ok("humanize"), detect: ok("detect"), pool };
  }

  // -------------------------------------------------------------- selection and capacity

  private usable(ep: EndpointState): boolean {
    const now = this.deps.now();
    if (ep.health === "misconfigured") {
      if (now - (ep.misconfiguredAt ?? 0) < this.opts.misconfiguredRecheckMs) return false;
      return !ep.breaker.probing; // recheck: one probe call at a time
    }
    if (ep.breaker.state === "open") return now - ep.breaker.openedAt >= ep.breaker.cooldownMs && !ep.breaker.probing;
    if (ep.breaker.state === "half_open") return !ep.breaker.probing;
    return true;
  }

  /** Pick and reserve a slot; waits while every usable endpoint is at capacity; null when none is usable. */
  private async acquire(kind: WorkKind, exclude: Set<string>, signal?: AbortSignal): Promise<{ ep: EndpointState; probe: boolean } | null> {
    for (;;) {
      if (signal?.aborted) return null;
      const candidates = this.endpointsFor(kind).filter((ep) => !exclude.has(ep.cfg.name) && this.usable(ep));
      if (!candidates.length) return null;
      const tiers = [...new Set(candidates.map((ep) => ep.cfg.priority))].sort((a, b) => a - b);
      for (const tier of tiers) {
        const free = candidates.filter((ep) => ep.cfg.priority === tier && ep.inFlight < ep.cfg.maxInFlight);
        if (!free.length) continue;
        const load = (ep: EndpointState) => ep.inFlight / ep.cfg.maxInFlight;
        const best = Math.min(...free.map(load));
        const tied = free.filter((ep) => load(ep) === best);
        const ep = tied[this.rr++ % tied.length];
        ep.inFlight++;
        const probe = ep.health === "misconfigured" || ep.breaker.state !== "closed";
        if (probe) {
          ep.breaker.state = ep.breaker.state === "open" ? "half_open" : ep.breaker.state;
          ep.breaker.probing = true;
        }
        return { ep, probe };
      }
      // Every usable endpoint is full: wait for a release (or re-evaluate after a second, e.g. a cooldown ending).
      await new Promise<void>((resolve) => {
        const done = () => { this.waiters.delete(done); clearTimeout(t); signal?.removeEventListener("abort", done); resolve(); };
        const t = setTimeout(done, 1000);
        this.waiters.add(done);
        signal?.addEventListener("abort", done, { once: true });
      });
    }
  }

  private release(ep: EndpointState, probe: boolean) {
    ep.inFlight = Math.max(0, ep.inFlight - 1);
    if (probe) ep.breaker.probing = false;
    for (const w of [...this.waiters]) w();
  }

  private succeeded(ep: EndpointState) {
    if (ep.health === "misconfigured") this.deps.log({ event: "gpu.endpoint.recovered", endpoint: ep.cfg.name, provider: ep.cfg.provider });
    ep.breaker = { state: "closed", failures: 0, openedAt: 0, cooldownMs: this.opts.breakerCooldownMs, probing: false, opens: 0 };
    ep.health = "ready";
    ep.reason = undefined;
    ep.misconfiguredAt = undefined;
    ep.lastOkAt = this.deps.now();
  }

  private failed(ep: EndpointState, err: WorkerError) {
    const b = ep.breaker;
    ep.lastError = { kind: err.kind, status: err.status, at: this.deps.now() };
    b.failures++;
    if (b.state === "half_open" || (b.state === "closed" && b.failures >= this.opts.breakerFailures)) {
      if (b.state === "half_open") b.cooldownMs = Math.min(b.cooldownMs * 2, this.opts.breakerMaxCooldownMs);
      b.state = "open";
      b.openedAt = this.deps.now();
      b.opens++;
      ep.health = "degraded";
      this.deps.log({ event: "gpu.endpoint.breaker_open", endpoint: ep.cfg.name, provider: ep.cfg.provider, failures: b.failures, cooldown_s: Math.round(b.cooldownMs / 1000), last: err.kind });
      if (b.opens >= this.opts.misconfiguredAfterOpens) this.misconfigured(ep, new WorkerError("misconfigured", `repeated failures (${err.kind})`, { status: err.status }));
    }
  }

  private misconfigured(ep: EndpointState, err: WorkerError) {
    ep.lastError = { kind: err.kind, status: err.status, at: this.deps.now() };
    const first = ep.health !== "misconfigured";
    ep.health = "misconfigured";
    ep.reason = err.message.slice(0, 200);
    ep.misconfiguredAt = this.deps.now();
    ep.breaker.state = "open";
    ep.breaker.openedAt = this.deps.now();
    // ALERT line for log-based monitoring. Contains no credentials (messages are composed by the adapters).
    if (first) console.error(JSON.stringify({ event: "gpu.endpoint.misconfigured", alert: true, endpoint: ep.cfg.name, provider: ep.cfg.provider, reason: ep.reason }));
  }

  /** A submitted request may still be running: never fail over (it could bill twice); defer and resume its saved ref. */
  private inDoubt(ep: EndpointState, err: WorkerError) {
    ep.lastError = { kind: err.kind, status: err.status, at: this.deps.now() };
    this.deps.log({ event: "gpu.request_in_doubt", endpoint: ep.cfg.name, provider: ep.cfg.provider });
    return unavailable("Lost contact with a submitted GPU request. Your job will resume it; nothing has been billed.", err);
  }

  private coldTimeout(err: WorkerError) {
    return unavailable("GPU workers are still starting (cold start). Your job will wait for capacity; nothing has been billed.", err);
  }

  private terminal(err: WorkerError, signal?: AbortSignal) {
    // An abandoned call surfaces the abort reason (e.g. the job's JobAborted) so the runner handles it as such.
    if (err.kind === "aborted") return signal?.reason instanceof Error ? signal.reason : Object.assign(new Error(err.message, { cause: err }), { code: "overloaded" as const, workersUnavailable: true });
    return new Error(err.message, { cause: err });
  }
}

// ---------------------------------------------------------------- the process-wide pool

/** DETECT_URL/HUMANIZE_URL as one direct endpoint. URLs are read live from config (tests and the CLI change them). */
/**
 * DETECT_URL/HUMANIZE_URL as one endpoint. URLs and provider are read live from config (tests and the CLI change them):
 * "direct" normally; "vast-gateway" with GPU_PROVIDER=vast, capped at VAST_GATEWAY_MAX_INFLIGHT (default 4; match GATEWAY_MAX_INFLIGHT).
 */
export function legacyEndpoint(): EndpointConfig {
  const urls = {} as Record<WorkKind, string>;
  Object.defineProperty(urls, "humanize", { get: () => config.humanize.url, enumerable: true });
  Object.defineProperty(urls, "detect", { get: () => config.detect.url, enumerable: true });
  const ep = { name: "local", kinds: ["humanize", "detect"], urls, priority: 0 } as unknown as EndpointConfig;
  const vast = () => config.gpuProvider === "vast";
  Object.defineProperty(ep, "provider", { get: () => (vast() ? "vast-gateway" : "direct"), enumerable: true });
  Object.defineProperty(ep, "maxInFlight", { get: () => (vast() ? config.vastGatewayMaxInflight : Infinity), enumerable: true });
  return ep;
}

let current: WorkerPool | null = null;

export function workerPool(): WorkerPool {
  if (!current) {
    const configured = loadWorkerPool();
    current = configured ? new WorkerPool(configured) : new WorkerPool([legacyEndpoint()], { legacy: true });
  }
  return current;
}

/** Tests and config reloads. */
export function setWorkerPool(pool: WorkerPool | null) { current = pool; }
