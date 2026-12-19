/**
 * runpod: RunPod Serverless queue-based endpoint. Flow per atomic call (docs checked 2026-10-05, pages "Last modified
 * July 20, 2026"):
 *   POST https://api.runpod.ai/v2/{endpoint_id}/run      {"input": {...}, "policy": {"executionTimeout": ms, "ttl": ms}}
 *        -> {"id", "status": "IN_QUEUE"}                    https://docs.runpod.io/serverless/endpoints/operation-reference
 *   ctx.saveRef({provider, endpoint, endpointId, requestId}) immediately, so a retry polls instead of resubmitting
 *   GET  /v2/{endpoint_id}/status/{id}  -> IN_QUEUE | IN_PROGRESS | COMPLETED (+output) | FAILED | CANCELLED | TIMED_OUT
 *        https://docs.runpod.io/serverless/endpoints/job-states
 *   POST /v2/{endpoint_id}/cancel/{id}  on execution deadline, abandon, or a cold start past the budget
 *   GET  /v2/{endpoint_id}/health       readiness only: {"jobs": {...}, "workers": {"idle", "running", ...}}
 * Auth: "Authorization: Bearer <RunPod API key>" (https://docs.runpod.io/serverless/endpoints/send-requests).
 * Async results are kept 30 minutes after completion; after that (or after the job TTL) /status returns 404 and the
 * call must be submitted again. /run with no idle worker queues the job and scales workers up (flex workers start from
 * zero; "Initializing" is not billed, see https://docs.runpod.io/serverless/workers/overview).
 * Input/output contract with workers/serverless/runpod_handler.py:
 *   input  {"kind": "humanize" | "detect", "body": <llama-server /completion or detect /score JSON>}
 *   output {"ok": true, "body": <worker JSON>} | {"ok": false, "status": <http status>, "error": "<message>"}
 */
import { WorkerError, classifyStatus } from "../errors.ts";
import type { Adapter, CallContext, Deps, EndpointState, Probe, ProviderRef } from "../pool.ts";
import { bearer, requestJson } from "./http.ts";

const DEFAULT_BASE = "https://api.runpod.ai/v2";
/** Consecutive /status transport errors tolerated before handing back (the ref stays saved for the next attempt). */
const MAX_POLL_ERRORS = 8;

type Status = { id?: string; status?: string; output?: unknown; error?: unknown };

function setup(ep: EndpointState, c: { deps: Deps }) {
  const token = ep.cfg.tokenEnv ? c.deps.env[ep.cfg.tokenEnv]?.trim() : undefined;
  if (!token) throw new WorkerError("misconfigured", `RunPod endpoint ${ep.cfg.name}: ${ep.cfg.tokenEnv ?? "tokenEnv"} is not set.`);
  const base = `${(ep.cfg.apiBase ?? DEFAULT_BASE).replace(/\/+$/, "")}/${encodeURIComponent(ep.cfg.endpointId ?? "")}`;
  return { base, headers: bearer(token) };
}

function httpFailure(ep: EndpointState, what: string, status: number): WorkerError {
  const kind = classifyStatus(status);
  if (kind === "misconfigured") return new WorkerError(kind, `RunPod endpoint ${ep.cfg.name}: ${status === 404 ? "endpoint not found" : "API key rejected"} (${what} HTTP ${status}).`, { status });
  if (kind === "bad_request") return new WorkerError(kind, `RunPod endpoint ${ep.cfg.name}: ${what} rejected (HTTP ${status}).`, { status });
  return new WorkerError(kind, `RunPod endpoint ${ep.cfg.name}: ${what} HTTP ${status}.`, { status });
}

async function cancel(ep: EndpointState, c: CallContext, id: string): Promise<boolean> {
  try {
    const { base, headers } = setup(ep, c);
    const res = await requestJson(c.deps, "RunPod cancel", `${base}/cancel/${encodeURIComponent(id)}`, { method: "POST", headers, timeoutMs: 5000 });
    return res.ok;
  } catch { return false; }
}

/** The handler's output envelope → worker JSON, or a classified failure. */
function unwrap(ep: EndpointState, output: unknown): unknown {
  const o = output as { ok?: unknown; body?: unknown; status?: unknown; error?: unknown } | null;
  if (o && o.ok === true && "body" in o) return o.body;
  if (o && o.ok === false) {
    const status = typeof o.status === "number" ? o.status : 500;
    const kind = classifyStatus(status);
    const detail = kind === "bad_request" && typeof o.error === "string" ? `: ${o.error.slice(0, 200)}` : "";
    // A 401/404 from the in-container backend is a broken image, not bad credentials: still stop using the endpoint.
    throw new WorkerError(kind, `RunPod endpoint ${ep.cfg.name}: worker HTTP ${status}${detail}`, { status });
  }
  throw new WorkerError("worker_failed", `RunPod endpoint ${ep.cfg.name}: unexpected handler output.`);
}

/**
 * Status checks failing after submission: the request may still run (and bill). Failing over would pay twice, so unless
 * a cancel is confirmed the call is "in doubt": the job defers and the next attempt resumes polling the saved ref.
 */
async function lostContact(ep: EndpointState, c: CallContext, id: string, e: unknown): Promise<unknown> {
  if (!(e instanceof WorkerError) || !["unreachable", "overloaded", "misconfigured"].includes(e.kind)) return e;
  if (e.kind !== "misconfigured" && await cancel(ep, c, id)) return new WorkerError("worker_failed", `${e.message} Request cancelled.`, { cause: e });
  return new WorkerError("in_doubt", `RunPod endpoint ${ep.cfg.name}: lost contact with a submitted request; it will be resumed.`, { cause: e, status: e.status });
}

async function poll(ep: EndpointState, c: CallContext, id: string): Promise<unknown> {
  const { base, headers } = setup(ep, c);
  let errors = 0;
  let runningSince: number | null = null;
  let delay = 250;
  for (;;) {
    if (c.signal?.aborted) {
      await cancel(ep, c, id);
      throw new WorkerError("aborted", "RunPod call abandoned; request cancelled.");
    }
    let res;
    try {
      res = await requestJson(c.deps, "RunPod status", `${base}/status/${encodeURIComponent(id)}`, { method: "GET", headers, timeoutMs: 15_000, signal: c.signal });
    } catch (e) {
      const err = e as WorkerError;
      if (err.kind === "aborted") continue; // loop top cancels
      if (++errors > MAX_POLL_ERRORS) throw new WorkerError("unreachable", `RunPod endpoint ${ep.cfg.name}: status checks failing.`, { cause: e });
      await c.deps.sleep(Math.min(5000, 500 * errors), c.signal);
      continue;
    }
    if (res.status === 404) throw new WorkerError("gone", `RunPod request expired or unknown on ${ep.cfg.name}.`, { status: 404 });
    if (!res.ok) {
      const err = httpFailure(ep, "status", res.status);
      if (err.kind === "misconfigured" || err.kind === "bad_request") throw err;
      if (++errors > MAX_POLL_ERRORS) throw err;
      await c.deps.sleep(Math.min(5000, 500 * errors), c.signal);
      continue;
    }
    errors = 0;
    const s = (res.json ?? {}) as Status;
    switch (s.status) {
      case "COMPLETED":
        c.cold.warm();
        return unwrap(ep, s.output);
      case "FAILED":
        throw new WorkerError("worker_failed", `RunPod endpoint ${ep.cfg.name}: request failed on the worker.`);
      case "TIMED_OUT":
        throw new WorkerError("timeout", `RunPod endpoint ${ep.cfg.name}: request timed out.`);
      case "CANCELLED":
        throw new WorkerError("gone", `RunPod request was cancelled on ${ep.cfg.name}.`);
      case "IN_PROGRESS":
        c.cold.warm();
        runningSince ??= c.deps.now();
        if (c.deps.now() - runningSince > c.timeoutMs + 30_000) {
          if (!await cancel(ep, c, id)) throw new WorkerError("in_doubt", `RunPod endpoint ${ep.cfg.name}: execution deadline passed and the cancel was not confirmed.`);
          throw new WorkerError("timeout", `RunPod endpoint ${ep.cfg.name}: execution deadline passed; request cancelled.`);
        }
        delay = Math.min(Math.max(delay, 500), 2000);
        break;
      default: // IN_QUEUE (or an unknown transitional state): no worker has picked it up yet: a cold start or a full endpoint.
        if (!c.cold.waiting("RunPod")) {
          const cancelled = await cancel(ep, c, id);
          // If the cancel did not go through, the saved ref lets the next attempt pick the request up instead of paying twice.
          throw new WorkerError("cold_timeout", `RunPod endpoint ${ep.cfg.name}: no worker started within the cold-start budget${cancelled ? "; request cancelled" : ""}.`);
        }
        delay = Math.min(delay * 2, 5000);
    }
    await c.deps.sleep(delay, c.signal);
  }
}

export const runpodAdapter: Adapter = {
  async call(ep, c) {
    const { base, headers } = setup(ep, c);
    const ttl = Math.min(7 * 86_400_000, Math.max(10_000, c.coldStartMs + c.timeoutMs + 300_000));
    const res = await requestJson(c.deps, "RunPod run", `${base}/run`, {
      method: "POST", headers, timeoutMs: 30_000, signal: c.signal,
      // executionTimeout bounds billed run time per request; ttl bounds queue + run so an abandoned request cannot run hours later.
      body: { input: { kind: c.kind, body: c.body }, policy: { executionTimeout: Math.max(5000, c.timeoutMs), ttl } },
    });
    if (!res.ok) throw httpFailure(ep, "run", res.status);
    const id = (res.json as Status | null)?.id;
    if (typeof id !== "string" || !id) throw new WorkerError("worker_failed", `RunPod endpoint ${ep.cfg.name}: /run returned no request id.`);
    const ref: ProviderRef = { provider: "runpod", endpoint: ep.cfg.name, endpointId: ep.cfg.endpointId!, requestId: id, submittedAt: c.deps.now() };
    await c.step.saveRef(ref);
    try { return await poll(ep, c, id); }
    catch (e) {
      // A fresh submission that vanished is a provider fault here, not "resubmit": let the pool fail over.
      if (e instanceof WorkerError && e.kind === "gone") throw new WorkerError("worker_failed", e.message, { cause: e });
      throw await lostContact(ep, c, id, e);
    }
  },

  async resume(ep, ref, c) {
    try { return await poll(ep, c, ref.requestId); }
    catch (e) { throw await lostContact(ep, c, ref.requestId, e); }
  },

  async probe(ep, deps): Promise<Probe> {
    let s;
    try { s = setup(ep, { deps }); } catch (e) { return { state: "misconfigured", reason: (e as Error).message }; }
    let res;
    try { res = await requestJson(deps, "RunPod health", `${s.base}/health`, { method: "GET", headers: s.headers, timeoutMs: 5000 }); }
    catch { return { state: "down", reason: "RunPod API unreachable" }; }
    if (!res.ok) {
      const err = httpFailure(ep, "health", res.status);
      return { state: err.kind === "misconfigured" ? "misconfigured" : "down", reason: err.message };
    }
    const w = ((res.json as { workers?: Record<string, number> } | null)?.workers ?? {});
    const live = (w.idle ?? 0) + (w.running ?? 0) + (w.ready ?? 0);
    // Scaled to zero is normal: the first dispatch starts a worker.
    return { state: live > 0 ? "ready" : "cold" };
  },
};
