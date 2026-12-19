/**
 * Classified GPU worker failures. Messages are composed here and in the adapters only: they never include tokens,
 * request headers, provider response bodies or URLs with query strings.
 *
 *   unreachable    network failure before a response (retryable; fail over)
 *   overloaded     429 / 5xx gateway or "backend not ready" (retryable; fail over)
 *   timeout        the call ran past its execution deadline (retryable; fail over)
 *   worker_failed  the provider ran the call and it crashed/failed (retryable, bounded by the breaker)
 *   misconfigured  auth 401/403, unknown endpoint 404, untrusted TLS, missing token (stop using this endpoint; fail over)
 *   cold_timeout   a scaled-to-zero provider did not start a worker within WORKER_COLD_START_SECONDS (defer the job)
 *   gone           a saved provider request no longer exists (expired, cancelled): submit afresh
 *   in_doubt       a submitted request may still be running but we lost contact: defer the job (no failover, which
 *                  could pay twice); the saved ref lets the next attempt resume polling it
 *   bad_request    the worker rejected the input (terminal; not an endpoint fault)
 *   aborted        the caller abandoned the call
 */
export type FailureKind = "unreachable" | "overloaded" | "timeout" | "worker_failed" | "misconfigured" | "cold_timeout" | "gone" | "in_doubt" | "bad_request" | "aborted";

export class WorkerError extends Error {
  kind: FailureKind;
  status?: number;
  constructor(kind: FailureKind, message: string, opts: { status?: number; cause?: unknown } = {}) {
    super(message, { cause: opts.cause });
    this.name = "WorkerError";
    this.kind = kind;
    this.status = opts.status;
  }
  /** Worth trying the same work on another endpoint (and counts against this endpoint's breaker). */
  get retryable() { return this.kind === "unreachable" || this.kind === "overloaded" || this.kind === "timeout" || this.kind === "worker_failed"; }
}

/** HTTP status → failure kind for provider/worker responses that are not successful. */
export function classifyStatus(status: number): FailureKind {
  if (status === 401 || status === 403) return "misconfigured";
  if (status === 404) return "misconfigured";
  if (status === 408 || status === 429 || status === 502 || status === 503 || status === 504) return "overloaded";
  if (status >= 500) return "worker_failed";
  return "bad_request";
}

const TLS_CODES = /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER|HOSTNAME|ALTNAME/;

/** Classify a thrown fetch error. `external` is the caller's abort signal (distinguishes abandon from timeout). */
export function classifyFetchError(e: unknown, what: string, external?: AbortSignal): WorkerError {
  if (e instanceof WorkerError) return e;
  if (external?.aborted) return new WorkerError("aborted", `${what}: call abandoned.`, { cause: e });
  const err = e as { name?: string; cause?: { code?: string; name?: string } };
  if (err?.name === "TimeoutError" || err?.cause?.name === "TimeoutError") return new WorkerError("timeout", `${what}: timed out.`, { cause: e });
  const code = String(err?.cause?.code ?? "");
  if (TLS_CODES.test(code)) return new WorkerError("misconfigured", `${what}: TLS certificate not trusted (${code}).`, { cause: e });
  return new WorkerError("unreachable", `${what}: unreachable${code ? ` (${code})` : ""}.`, { cause: e });
}
