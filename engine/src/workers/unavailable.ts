/** The retryable "no GPU capacity right now" error: the runner defers the job with backoff and charges nothing. */
export function unavailable(message: string, cause?: unknown) {
  return Object.assign(new Error(message, { cause }), { code: "overloaded" as const, workersUnavailable: true });
}
