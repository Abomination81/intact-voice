/**
 * vast-gateway: the private CPU-side Vast gateway (workers/vast/gateway.py, deploy/docker-compose.vast.yml,
 * deploy/VAST-SETUP.md). The gateway holds the Vast key and routes through the official vastai SDK (vastai==1.8.3) to the
 * Serverless workers; the engine only speaks plain HTTP to it on the private Docker network:
 *   POST {detect}/score, POST {humanize}/completion   one atomic call each (wrapped in durable() by the callers)
 *   POST {detect}/prepare                              explicit cold-start preparation (may recruit a worker), body {}
 *   GET  {detect}/health, {humanize}/health            passive: 200 = a READY worker exists, 503 = none (scaled to zero)
 * The gateway answers 400/413 for rejected input and 503 for anything else (worker busy, provider failure). It retries a
 * provider request up to 3 times itself, which can repeat inference; there is no provider job id to resume.
 */
import type { WorkKind } from "../../config.ts";
import { WorkerError, classifyStatus } from "../errors.ts";
import type { Adapter, Deps, EndpointState, Probe } from "../pool.ts";
import { directAdapter } from "./direct.ts";
import { join, requestJson } from "./http.ts";

/** The gateway bounds one provider request at 900 s; wait slightly longer so its own answer arrives. */
const GATEWAY_REQUEST_MS = 905_000;
/** Matches the gateway's preparation bound (deploy/VAST-SETUP.md): 16 minutes. */
export const PREPARE_TIMEOUT_MS = 16 * 60_000;

const urlFor = (ep: EndpointState, kind: WorkKind) => ep.cfg.urls?.[kind] ?? (ep.cfg.url ? join(ep.cfg.url, `/${kind}`) : undefined);

export const vastGatewayAdapter: Adapter = {
  call(ep, c) {
    // Same wire format as a direct worker (/completion, /score under each kind's URL), with the gateway's longer bound.
    const urls = { humanize: urlFor(ep, "humanize"), detect: urlFor(ep, "detect") };
    return directAdapter.call({ ...ep, cfg: { ...ep.cfg, urls, url: undefined, tokenEnv: undefined } }, { ...c, timeoutMs: Math.max(c.timeoutMs, GATEWAY_REQUEST_MS) });
  },

  async prepare(ep: EndpointState, deps: Deps, signal?: AbortSignal) {
    const url = urlFor(ep, "detect");
    if (!url) throw new WorkerError("misconfigured", `Vast gateway ${ep.cfg.name} has no detect URL.`);
    const until = deps.now() + PREPARE_TIMEOUT_MS;
    while (deps.now() < until) {
      const res = await requestJson(deps, `Vast gateway ${ep.cfg.name} prepare`, join(url, "/prepare"), { method: "POST", body: {}, timeoutMs: PREPARE_TIMEOUT_MS, signal });
      if (res.status === 202) {
        await deps.sleep(1500, signal);
        continue;
      }
      if (!res.ok) throw new WorkerError(classifyStatus(res.status) === "bad_request" ? "worker_failed" : classifyStatus(res.status), `Vast gateway ${ep.cfg.name}: GPU preparation failed (HTTP ${res.status}).`, { status: res.status });
      return;
    }
    throw new WorkerError("cold_timeout", `Vast gateway ${ep.cfg.name}: GPU preparation timed out.`);
  },

  /** Passive health (never wakes a GPU). 503 = no READY worker: scaled to zero is normal, so the state is "cold". */
  async probe(ep, deps): Promise<Probe> {
    const kinds: Partial<Record<WorkKind, boolean>> = {};
    const statuses: (number | null)[] = [];
    await Promise.all(ep.cfg.kinds.map(async (kind) => {
      const url = urlFor(ep, kind);
      let status: number | null = null;
      if (url) try {
        const res = await deps.fetch(join(url, "/health"), { signal: AbortSignal.timeout(2000) });
        await res.body?.cancel();
        status = res.status;
      } catch { status = null; }
      kinds[kind] = status === 200; // as before: true only when a ready worker exists
      statuses.push(status);
    }));
    if (statuses.every((s) => s === 200)) return { state: "ready", kinds };
    if (statuses.every((s) => s === 200 || s === 503)) return { state: "cold", kinds };
    return { state: "down", kinds, reason: "Vast gateway unreachable" };
  },
};
