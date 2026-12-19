/**
 * direct: plain HTTP to the workers, as before. Either the local/Tailscale pair (llama-server /completion on one URL,
 * detect /score on another: `urls`), or one gateway base (`url`, workers/pod-gateway/pod_gateway.py) on a rented Pod/instance
 * behind TLS with bearer auth (`tokenEnv`). No scaling: there is no cold start to wait for, only up or down.
 */
import type { WorkKind } from "../../config.ts";
import { classifyStatus, WorkerError } from "../errors.ts";
import type { Adapter, CallContext, Deps, EndpointState, Probe } from "../pool.ts";
import { bearer, join, requestJson } from "./http.ts";

export const ROUTES: Record<WorkKind, string> = { humanize: "/completion", detect: "/score" };

function baseFor(ep: EndpointState, kind: WorkKind): string | undefined {
  return ep.cfg.urls?.[kind] ?? ep.cfg.url;
}

function token(ep: EndpointState, deps: Deps): string | undefined {
  if (!ep.cfg.tokenEnv) return undefined;
  const t = deps.env[ep.cfg.tokenEnv]?.trim();
  if (!t) throw new WorkerError("misconfigured", `Worker endpoint ${ep.cfg.name}: ${ep.cfg.tokenEnv} is not set.`);
  return t;
}

export const directAdapter: Adapter = {
  async call(ep: EndpointState, c: CallContext) {
    const base = baseFor(ep, c.kind);
    if (!base) throw new WorkerError("misconfigured", `Worker endpoint ${ep.cfg.name} has no URL for ${c.kind}.`);
    const what = `${c.kind} worker ${ep.cfg.name}`;
    const res = await requestJson(c.deps, what, join(base, ROUTES[c.kind]), { method: "POST", headers: bearer(token(ep, c.deps)), body: c.body, timeoutMs: c.timeoutMs, signal: c.signal });
    if (!res.ok) {
      const kind = classifyStatus(res.status);
      const detail = kind === "bad_request" && res.json && typeof (res.json as { error?: unknown }).error === "string" ? `: ${String((res.json as { error: string }).error).slice(0, 200)}` : "";
      throw new WorkerError(kind, `${what} HTTP ${res.status}${detail}`, { status: res.status });
    }
    return res.json;
  },

  async probe(ep: EndpointState, deps: Deps): Promise<Probe> {
    let headers: Record<string, string>;
    try { headers = bearer(token(ep, deps)); } catch (e) { return { state: "misconfigured", reason: (e as Error).message }; }
    const bases = [...new Set(ep.cfg.kinds.map((k) => baseFor(ep, k)).filter(Boolean) as string[])];
    const results = new Map<string, number | null>();
    await Promise.all(bases.map(async (base) => {
      try {
        const res = await deps.fetch(join(base, "/health"), { headers, signal: AbortSignal.timeout(2000) });
        await res.body?.cancel();
        results.set(base, res.status);
      } catch { results.set(base, null); }
    }));
    const kinds = Object.fromEntries(ep.cfg.kinds.map((k) => [k, results.get(baseFor(ep, k)!) === 200])) as Partial<Record<WorkKind, boolean>>;
    if ([...results.values()].some((s) => s === 401 || s === 403)) return { state: "misconfigured", reason: "health check rejected the bearer token", kinds };
    return { state: Object.values(kinds).every(Boolean) ? "ready" : "down", kinds };
  },
};
