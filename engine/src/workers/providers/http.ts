/** Small fetch helpers shared by the provider adapters. */
import { classifyFetchError, WorkerError } from "../errors.ts";
import type { Deps } from "../pool.ts";

export type JsonResult = { status: number; ok: boolean; json: unknown };

/** One HTTP request with a timeout, combined with the caller's abort signal. Throws classified WorkerErrors on failure. */
export async function requestJson(deps: Deps, what: string, url: string, init: { method: string; headers?: Record<string, string>; body?: unknown; timeoutMs: number; signal?: AbortSignal }): Promise<JsonResult> {
  const signals = [AbortSignal.timeout(init.timeoutMs), ...(init.signal ? [init.signal] : [])];
  let res: Response;
  try {
    res = await deps.fetch(url, {
      method: init.method,
      headers: { ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.any(signals),
    });
  } catch (e) { throw classifyFetchError(e, what, init.signal); }
  let json: unknown = null;
  try {
    const text = await res.text();
    json = text ? JSON.parse(text) : null;
  } catch (e) {
    if (init.signal?.aborted) throw classifyFetchError(e, what, init.signal);
    if (res.ok) throw new WorkerError("worker_failed", `${what}: invalid JSON response.`, { status: res.status });
  }
  return { status: res.status, ok: res.ok, json };
}

export const bearer = (token: string | undefined): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

/** Join a base URL and a path without doubling slashes. */
export const join = (base: string, path: string) => base.replace(/\/+$/, "") + path;
