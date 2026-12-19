import { config } from "../config.ts";
import { workerPool, type WorkKind } from "./pool.ts";
import { currentJob } from "../jobs/durable.ts";
import { unavailable } from "./unavailable.ts";

export { unavailable };
export { withWorkerNotes } from "./pool.ts";

/** Health for /ready: never starts or loads a model, never triggers provider scale-up. Pool details carry no secrets. */
export async function workerHealth() {
  return workerPool().kindHealth();
}

/** Network failures and temporary worker HTTP failures can be retried by the durable queue. */
export async function fetchWorker(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try { response = await fetch(url, init); }
  catch (cause) { throw unavailable("Workers unreachable. Your job will wait for capacity.", cause); }
  if ([429, 502, 503, 504].includes(response.status)) {
    await response.body?.cancel();
    throw unavailable("Workers temporarily unavailable. Your job will wait for capacity.");
  }
  return response;
}

/**
 * Before spending on Luna, make sure the job's GPU work has somewhere to go.
 *   - Vast (GPU_PROVIDER=vast, or vast-gateway endpoints in the pool): explicit preparation through the private gateway,
 *     POST {DETECT_URL}/prepare, which may recruit a cold worker. Concurrent jobs share one preparation (16-minute
 *     bound); each job gets the "warming GPU workers" note and stops waiting if its attempt is aborted. Passive /health
 *     is never used as a gate here, so monitors cannot wake a GPU and a scaled-to-zero endpoint is not an outage.
 *   - RunPod endpoints are NOT health-checked: the first dispatch starts a worker (cold-start waiting happens in the call).
 *   - Direct endpoints (a fixed host) keep the quick /health check; local spawn mode starts workers on demand instead.
 *   - Endpoints marked misconfigured are skipped; if nothing usable is left the job is deferred.
 */
export async function assertWorkersAvailable(type: "rewrite" | "detection" | "voice") {
  const pool = workerPool();
  const kinds: WorkKind[] = type === "rewrite" ? ["detect", "humanize"] : ["detect"];
  const usableElsewhere = () => kinds.every((k) => pool.endpointsFor(k).some((ep) => ep.cfg.provider !== "vast-gateway" && ep.health !== "misconfigured"));
  try {
    if (await pool.prepareGateways({ signal: currentJob()?.signal, kinds })) return;
  } catch (e) {
    // Another provider in the pool (e.g. RunPod) can still take the work: dispatch will fail over to it.
    if (!usableElsewhere()) throw e;
    return;
  }
  await Promise.all(kinds.map(async (kind) => {
    if (pool.legacy) {
      const worker = kind === "detect" ? config.detect : config.humanize;
      if (worker.spawn) return;
      const response = await fetchWorker(worker.url + "/health", { signal: AbortSignal.timeout(2000) });
      const ok = response.ok;
      await response.body?.cancel();
      if (!ok) throw unavailable("Workers unreachable. Your job will wait for capacity.");
      return;
    }
    const endpoints = pool.endpointsFor(kind).filter((ep) => ep.health !== "misconfigured");
    if (!endpoints.length) throw unavailable(`No usable GPU endpoint for ${kind} (all misconfigured). Your job will wait for capacity.`);
    if (endpoints.some((ep) => ep.cfg.provider !== "direct")) return;
    if (!(await pool.kindHealth())[kind]) throw unavailable("Workers unreachable. Your job will wait for capacity.");
  }));
}
