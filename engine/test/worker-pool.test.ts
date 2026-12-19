/**
 * GPU worker pool, provider adapters and cold-start handling. Mocked fetch and a virtual clock only: no network, no
 * providers, no models, no database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { WorkerPool, WARMING_NOTE, type Deps, type StepCtx } from "../src/workers/pool.ts";
import { parseWorkerPool, validateWorkerPool, validateProductionEnv, type EndpointConfig } from "../src/config.ts";

const SECRET = "rp_secret_value_must_never_leak";

type Req = { method: string; url: URL; headers: Headers; body: Record<string, unknown> | null };
type Reply = { status?: number; json?: unknown } | Promise<{ status?: number; json?: unknown }>;

/** Routes "METHOD host+path" (regex) to handlers; records every request. */
function mock(routes: [RegExp, (r: Req) => Reply][]) {
  const calls: Req[] = [];
  let active = 0, maxActive = 0;
  const fetchFn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const req: Req = { method: init.method ?? "GET", url, headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : null };
    calls.push(req);
    const route = routes.find(([re]) => re.test(`${req.method} ${url.host}${url.pathname}`));
    if (!route) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    active++; maxActive = Math.max(maxActive, active);
    try {
      const signal = init.signal;
      const reply = await Promise.race([
        Promise.resolve(route[1](req)),
        new Promise<never>((_, reject) => {
          if (signal?.aborted) reject(signal.reason);
          signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
        }),
      ]);
      return new Response(reply.json === undefined ? null : JSON.stringify(reply.json), { status: reply.status ?? 200, headers: { "content-type": "application/json" } });
    } finally { active--; }
  }) as typeof fetch;
  return { fetch: fetchFn, calls, get maxActive() { return maxActive; }, count: (re: RegExp) => calls.filter((c) => re.test(`${c.method} ${c.url.host}${c.url.pathname}`)).length };
}

/** Virtual clock: sleep advances time instantly. */
function clock() {
  let t = 1_000_000;
  return { now: () => t, sleep: async (ms: number) => { t += ms; await new Promise((r) => setImmediate(r)); }, advance: (ms: number) => { t += ms; } };
}

function deps(f: ReturnType<typeof mock>, c = clock(), logs: Record<string, unknown>[] = []): Partial<Deps> {
  return { fetch: f.fetch, now: c.now, sleep: c.sleep, env: { RUNPOD_API_KEY: SECRET }, log: (l) => logs.push(l) };
}

function step(ref: unknown = null) {
  const saved: unknown[] = [];
  const ctx: StepCtx = { ref, saveRef: async (r) => { saved.push(r); } };
  return { ctx, saved };
}

const direct = (name: string, extra: Partial<EndpointConfig> = {}): EndpointConfig =>
  ({ name, provider: "direct", kinds: ["humanize", "detect"], url: `https://${name}.example.test`, maxInFlight: 4, priority: 0, ...extra });
const runpod = (name: string, extra: Partial<EndpointConfig> = {}): EndpointConfig =>
  ({ name, provider: "runpod", kinds: ["humanize", "detect"], endpointId: `ep-${name}`, tokenEnv: "RUNPOD_API_KEY", apiBase: "https://runpod.mock/v2", maxInFlight: 4, priority: 0, ...extra });

const completion = { content: " Rewritten text. ", stop_type: "eos" };
const humanizeBody = { prompt: "Rewrite...\n\nDraft\n\n### Rewritten:\n\n", n_predict: 150 };

function deferred<T>() { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }

// ---------------------------------------------------------------- routing

test("routing: least in flight within a tier, capped per endpoint, waits for a free slot", async () => {
  const gates: { host: string; release: () => void }[] = [];
  const f = mock([[/POST (a|b)\.example\.test\/completion/, (r) => {
    const d = deferred<{ json: unknown }>();
    gates.push({ host: r.url.host, release: () => d.resolve({ json: completion }) });
    return d.promise;
  }]]);
  const pool = new WorkerPool([direct("a", { maxInFlight: 2 }), direct("b", { maxInFlight: 2 })], {}, deps(f));
  const calls = Array.from({ length: 5 }, () => pool.call("humanize", humanizeBody, step().ctx));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(gates.length, 4, "fifth call waits: both endpoints are at maxInFlight");
  assert.deepEqual(gates.map((g) => g.host).sort(), ["a.example.test", "a.example.test", "b.example.test", "b.example.test"]);
  gates[0].release();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(gates.length, 5, "a released slot admits the waiting call");
  assert.equal(gates[4].host, gates[0].host, "it goes to the endpoint that freed up");
  for (const g of gates.slice(1)) g.release();
  const out = await Promise.all(calls);
  assert.equal(out.length, 5);
});

test("routing: lower priority tier first, overflow to the next tier only when full", async () => {
  const gates: (() => void)[] = [];
  const hosts: string[] = [];
  const f = mock([[/POST .*\/completion/, (r) => { hosts.push(r.url.host); const d = deferred<{ json: unknown }>(); gates.push(() => d.resolve({ json: completion })); return d.promise; }]]);
  const pool = new WorkerPool([direct("backup", { priority: 1 }), direct("primary", { priority: 0, maxInFlight: 1 })], {}, deps(f));
  const one = pool.call("humanize", humanizeBody, step().ctx);
  const two = pool.call("humanize", humanizeBody, step().ctx);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(hosts, ["primary.example.test", "backup.example.test"]);
  gates.forEach((g) => g());
  await Promise.all([one, two]);
});

test("breaker: opens after consecutive failures, skips the endpoint, half-open probe closes it again", async () => {
  let aHealthy = false;
  const f = mock([
    [/POST a\.example\.test\/completion/, () => (aHealthy ? { json: completion } : { status: 503 })],
    [/POST b\.example\.test\/completion/, () => ({ json: completion })],
  ]);
  const c = clock();
  const logs: Record<string, unknown>[] = [];
  const pool = new WorkerPool([direct("a", { priority: 0 }), direct("b", { priority: 1 })], { breakerFailures: 2, breakerCooldownMs: 30_000 }, deps(f, c, logs));
  await pool.call("humanize", humanizeBody, step().ctx);
  await pool.call("humanize", humanizeBody, step().ctx);
  assert.equal(f.count(/a\.example/), 2);
  assert.equal(pool.endpoints[0].breaker.state, "open");
  assert.ok(logs.some((l) => l.event === "gpu.endpoint.breaker_open" && l.endpoint === "a"));
  await pool.call("humanize", humanizeBody, step().ctx);
  assert.equal(f.count(/a\.example/), 2, "open breaker: a is skipped");
  c.advance(30_000);
  await pool.call("humanize", humanizeBody, step().ctx); // half-open probe fails -> open with doubled cooldown
  assert.equal(f.count(/a\.example/), 3);
  assert.equal(pool.endpoints[0].breaker.state, "open");
  assert.equal(pool.endpoints[0].breaker.cooldownMs, 60_000);
  c.advance(60_000);
  aHealthy = true;
  await pool.call("humanize", humanizeBody, step().ctx);
  assert.equal(f.count(/a\.example/), 4);
  assert.equal(pool.endpoints[0].breaker.state, "closed");
  assert.equal(pool.endpoints[0].health, "ready");
});

test("failover: provider A (RunPod) 503 on submit moves the call to provider B, sequentially, once each", async () => {
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ status: 503 })],
    [/POST b\.example\.test\/completion/, () => ({ json: completion })],
  ]);
  const pool = new WorkerPool([runpod("rp", { priority: 0 }), direct("b", { priority: 1, tokenEnv: "RUNPOD_API_KEY" })], {}, deps(f));
  const out = await pool.call("humanize", humanizeBody, step().ctx);
  assert.deepEqual(out, completion);
  assert.deepEqual(f.calls.map((c) => c.url.host), ["runpod.mock", "b.example.test"]);
  assert.equal(f.maxActive, 1, "never two providers at once");
});

test("no double dispatch: a FAILED RunPod request fails over only after it is terminal; nothing runs twice in parallel", async () => {
  let polls = 0;
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ json: { id: "job-1", status: "IN_QUEUE" } })],
    [/GET runpod\.mock\/v2\/ep-rp\/status\/job-1/, () => ({ json: { id: "job-1", status: ++polls < 3 ? "IN_PROGRESS" : "FAILED", error: "CUDA OOM " + SECRET } })],
    [/POST b\.example\.test\/completion/, () => ({ json: completion })],
  ]);
  const pool = new WorkerPool([runpod("rp", { priority: 0 }), direct("b", { priority: 1 })], {}, deps(f));
  const out = await pool.call("humanize", humanizeBody, step().ctx);
  assert.deepEqual(out, completion);
  assert.equal(f.count(/\/run$/), 1);
  assert.equal(f.count(/b\.example/), 1);
  const lastRunpod = f.calls.map((c) => c.url.host).lastIndexOf("runpod.mock");
  const firstB = f.calls.map((c) => c.url.host).indexOf("b.example.test");
  assert.ok(lastRunpod < firstB, "B is only called after A reported FAILED");
  assert.equal(f.maxActive, 1);
});

test("all endpoints failing: retryable overloaded error (job defers), no terminal failure", async () => {
  const f = mock([[/POST .*\/completion/, () => ({ status: 503 })]]);
  const pool = new WorkerPool([direct("a"), direct("b")], {}, deps(f));
  await assert.rejects(pool.call("humanize", humanizeBody, step().ctx), (e: Error & { code?: string; workersUnavailable?: boolean }) => e.code === "overloaded" && e.workersUnavailable === true);
  assert.equal(f.calls.length, 2, "each endpoint tried once per call");
});

test("worker input errors are terminal and do not trip the breaker", async () => {
  const f = mock([[/POST a\.example\.test\/score/, () => ({ status: 400, json: { error: "texts must be a non-empty list of non-empty strings" } })]]);
  const pool = new WorkerPool([direct("a")], {}, deps(f));
  await assert.rejects(pool.call("detect", { texts: [] }, step().ctx), (e: Error & { code?: string }) => e.code === undefined && /non-empty/.test(e.message));
  assert.equal(pool.endpoints[0].breaker.failures, 0);
});

// ---------------------------------------------------------------- RunPod adapter

test("runpod: submit saves the request id, then polls to COMPLETED", async () => {
  const states = ["IN_QUEUE", "IN_PROGRESS", "COMPLETED"];
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ json: { id: "req-42", status: "IN_QUEUE" } })],
    [/GET runpod\.mock\/v2\/ep-rp\/status\/req-42/, () => { const s = states.shift()!; return { json: { id: "req-42", status: s, ...(s === "COMPLETED" ? { output: { ok: true, body: completion } } : {}) } }; }],
  ]);
  const pool = new WorkerPool([runpod("rp")], {}, deps(f));
  const s = step();
  const out = await pool.call("humanize", humanizeBody, s.ctx, { timeoutMs: 600_000 });
  assert.deepEqual(out, completion);
  assert.equal(s.saved.length, 1);
  assert.deepEqual({ ...(s.saved[0] as object), submittedAt: 0 }, { provider: "runpod", endpoint: "rp", endpointId: "ep-rp", requestId: "req-42", submittedAt: 0 });
  const run = f.calls[0];
  assert.equal(run.headers.get("authorization"), `Bearer ${SECRET}`);
  assert.equal(run.url.search, "", "no credentials in the URL");
  assert.deepEqual(run.body!.input, { kind: "humanize", body: humanizeBody });
  assert.equal((run.body!.policy as { executionTimeout: number }).executionTimeout, 600_000);
  assert.ok((run.body!.policy as { ttl: number }).ttl >= 600_000);
});

test("runpod: resume with a saved ref polls the existing request and never resubmits", async () => {
  const f = mock([
    [/POST .*\/run/, () => { throw new Error("must not resubmit"); }],
    [/GET runpod\.mock\/v2\/ep-rp\/status\/req-7/, () => ({ json: { id: "req-7", status: "COMPLETED", output: { ok: true, body: { results: [1] } } } })],
  ]);
  const pool = new WorkerPool([runpod("rp")], {}, deps(f));
  const s = step({ provider: "runpod", endpoint: "rp", endpointId: "ep-rp", requestId: "req-7", submittedAt: 1 });
  assert.deepEqual(await pool.call("detect", { texts: ["x"] }, s.ctx), { results: [1] });
  assert.equal(f.count(/\/run$/), 0);
  assert.equal(s.saved.length, 0);
});

test("runpod: a saved ref that expired (404) is submitted afresh exactly once", async () => {
  const f = mock([
    [/GET runpod\.mock\/v2\/ep-rp\/status\/old/, () => ({ status: 404 })],
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ json: { id: "new", status: "IN_QUEUE" } })],
    [/GET runpod\.mock\/v2\/ep-rp\/status\/new/, () => ({ json: { id: "new", status: "COMPLETED", output: { ok: true, body: completion } } })],
  ]);
  const pool = new WorkerPool([runpod("rp")], {}, deps(f));
  const s = step({ provider: "runpod", endpoint: "rp", endpointId: "ep-rp", requestId: "old", submittedAt: 1 });
  assert.deepEqual(await pool.call("humanize", humanizeBody, s.ctx), completion);
  assert.equal(f.count(/\/run$/), 1);
  assert.equal((s.saved[0] as { requestId: string }).requestId, "new");
});

test("runpod: FAILED is retryable (defer); handler 4xx output is terminal; nothing leaks the API key", async () => {
  const failed = mock([
    [/POST .*\/run/, () => ({ json: { id: "f1" } })],
    [/GET .*\/status\/f1/, () => ({ json: { id: "f1", status: "FAILED", error: "Traceback ... " + SECRET } })],
  ]);
  const p1 = new WorkerPool([runpod("rp")], {}, deps(failed));
  await assert.rejects(p1.call("humanize", humanizeBody, step().ctx), (e: Error & { code?: string }) => e.code === "overloaded" && !e.message.includes(SECRET));
  assert.equal(p1.endpoints[0].breaker.failures, 1);

  const rejected = mock([
    [/POST .*\/run/, () => ({ json: { id: "f2" } })],
    [/GET .*\/status\/f2/, () => ({ json: { id: "f2", status: "COMPLETED", output: { ok: false, status: 400, error: "texts must be a non-empty list" } } })],
  ]);
  const p2 = new WorkerPool([runpod("rp")], {}, deps(rejected));
  await assert.rejects(p2.call("detect", { texts: [""] }, step().ctx), (e: Error & { code?: string }) => e.code === undefined && /non-empty/.test(e.message));

  const timedOut = mock([[/POST .*\/run/, () => ({ json: { id: "t1" } })], [/GET .*\/status\/t1/, () => ({ json: { status: "TIMED_OUT" } })]]);
  await assert.rejects(new WorkerPool([runpod("rp")], {}, deps(timedOut)).call("humanize", humanizeBody, step().ctx), { code: "overloaded" });
});

test("runpod: 401 marks the endpoint misconfigured (alert, excluded) and fails over; status shows no secrets", async () => {
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ status: 401, json: { error: "bad key " + SECRET } })],
    [/GET runpod\.mock\/v2\/ep-rp\/health/, () => ({ status: 401 })],
    [/POST b\.example\.test\/score/, () => ({ json: { results: [] } })],
    [/GET b\.example\.test\/health/, () => ({ json: { ok: true } })],
  ]);
  const errors: string[] = [];
  const orig = console.error;
  console.error = (line: string) => { errors.push(String(line)); };
  try {
    const pool = new WorkerPool([runpod("rp", { priority: 0 }), direct("b", { priority: 1 })], {}, deps(f));
    await pool.call("detect", { texts: ["x"] }, step().ctx);
    assert.equal(pool.endpoints[0].health, "misconfigured");
    assert.ok(errors.some((l) => l.includes("gpu.endpoint.misconfigured") && l.includes("\"alert\":true")));
    await pool.call("detect", { texts: ["x"] }, step().ctx);
    assert.equal(f.count(/\/run$/), 1, "misconfigured endpoint is not dispatched to again");
    const status = await pool.status();
    assert.equal(status[0].state, "misconfigured");
    assert.equal(status[1].state, "ready");
    const text = JSON.stringify(status) + errors.join("\n");
    assert.ok(!text.includes(SECRET) && !text.includes("RUNPOD_API_KEY="), "no credential values in status or alerts");
  } finally { console.error = orig; }
});

test("runpod: abandoning the call cancels the provider request", async () => {
  const ac = new AbortController();
  const f = mock([
    [/POST .*\/run/, () => ({ json: { id: "c1" } })],
    [/GET .*\/status\/c1/, () => { ac.abort(new Error("lease lost")); return { json: { status: "IN_PROGRESS" } }; }],
    [/POST runpod\.mock\/v2\/ep-rp\/cancel\/c1/, () => ({ json: { id: "c1", status: "CANCELLED" } })],
  ]);
  const pool = new WorkerPool([runpod("rp")], {}, deps(f));
  await assert.rejects(pool.call("humanize", humanizeBody, step().ctx, { signal: ac.signal }), /lease lost/);
  assert.equal(f.count(/\/cancel\/c1/), 1);
});

test("runpod: health probe distinguishes scaled-to-zero (cold) from ready", async () => {
  let workers = { idle: 0, running: 0 };
  const f = mock([[/GET .*\/health/, () => ({ json: { jobs: { inQueue: 0 }, workers } })]]);
  const pool = new WorkerPool([runpod("rp")], { probeCacheMs: 0 }, deps(f));
  assert.equal((await pool.status())[0].state, "cold");
  const health = await pool.kindHealth();
  assert.equal(health.humanize, true, "cold is not an outage");
  workers = { idle: 1, running: 0 };
  assert.equal((await pool.status())[0].state, "ready");
});

// ---------------------------------------------------------------- cold start

test("cold start: IN_QUEUE for a while then COMPLETED within the budget succeeds and emits a warming note", async () => {
  let polls = 0;
  const f = mock([
    [/POST .*\/run/, () => ({ json: { id: "w1", status: "IN_QUEUE" } })],
    [/GET .*\/status\/w1/, () => ({ json: polls++ < 8 ? { status: "IN_QUEUE" } : { status: "COMPLETED", output: { ok: true, body: completion } } })],
  ]);
  const notes: string[] = [];
  const pool = new WorkerPool([runpod("rp")], { coldStartMs: 600_000 }, deps(f));
  assert.deepEqual(await pool.call("humanize", humanizeBody, step().ctx, { onNote: (n) => notes.push(n) }), completion);
  assert.equal(notes[0], WARMING_NOTE);
  assert.equal(f.count(/\/cancel/), 0);
});

test("cold start: past the budget the request is cancelled and the job defers (overloaded), with no failover", async () => {
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ json: { id: "w2", status: "IN_QUEUE" } })],
    [/GET .*\/status\/w2/, () => ({ json: { status: "IN_QUEUE" } })],
    [/POST .*\/cancel\/w2/, () => ({ json: { status: "CANCELLED" } })],
    [/POST b\.example\.test\/completion/, () => ({ json: completion })],
  ]);
  const notes: string[] = [];
  const pool = new WorkerPool([runpod("rp", { priority: 0 }), direct("b", { priority: 1 })], { coldStartMs: 60_000 }, deps(f));
  await assert.rejects(pool.call("humanize", humanizeBody, step().ctx, { onNote: (n) => notes.push(n) }),
    (e: Error & { code?: string; workersUnavailable?: boolean }) => e.code === "overloaded" && e.workersUnavailable === true && /cold start/.test(e.message));
  assert.ok(notes.includes(WARMING_NOTE));
  assert.equal(f.count(/\/cancel\/w2/), 1);
  assert.equal(f.count(/b\.example/), 0, "a cold timeout defers; it does not start a second paid call elsewhere");
  assert.equal(pool.endpoints[0].breaker.failures, 0, "cold is not a fault");
});

// ---------------------------------------------------------------- Vast gateway (workers/vast/gateway.py)

const gateway = (name: string, extra: Partial<EndpointConfig> = {}): EndpointConfig =>
  ({ name, provider: "vast-gateway", kinds: ["humanize", "detect"], urls: { detect: "http://vast-gateway:8712/detect", humanize: "http://vast-gateway:8712/humanize" }, maxInFlight: 4, priority: 0, ...extra });

test("vast-gateway: calls go to {detect}/score and {humanize}/completion with no credentials; 503 defers, 400 is terminal", async () => {
  let busy = false;
  const f = mock([
    [/POST vast-gateway:8712\/detect\/score/, () => (busy ? { status: 503, json: { error: "worker_busy" } } : { json: { results: [{ doc: {} }] } })],
    [/POST vast-gateway:8712\/humanize\/completion/, () => ({ status: 400, json: { error: "invalid_request" } })],
  ]);
  const pool = new WorkerPool([gateway("vast")], {}, deps(f));
  assert.deepEqual(await pool.call("detect", { texts: ["x"] }, step().ctx), { results: [{ doc: {} }] });
  assert.equal(f.calls[0].headers.get("authorization"), null, "the gateway holds the Vast key; the engine sends none");
  await assert.rejects(pool.call("humanize", humanizeBody, step().ctx), (e: Error & { code?: string }) => e.code === undefined && /invalid_request/.test(e.message));
  busy = true;
  await assert.rejects(pool.call("detect", { texts: ["x"] }, step().ctx), { code: "overloaded" });
});

test("vast-gateway: concurrent jobs share one POST /prepare; each waiter gets the warming note and can abandon its wait", async () => {
  const gate = deferred<{ json: unknown }>();
  const f = mock([[/POST vast-gateway:8712\/detect\/prepare/, (r) => { assert.deepEqual(r.body, {}); return gate.promise; }]]);
  const pool = new WorkerPool([gateway("vast")], {}, deps(f));
  const notes: string[] = [];
  const quitter = new AbortController();
  const a = pool.prepareGateways({ onNote: (n) => notes.push(n) });
  const b = pool.prepareGateways({ onNote: (n) => notes.push(n), kinds: ["detect"] });
  const c = pool.prepareGateways({ signal: quitter.signal });
  quitter.abort(new Error("lease lost"));
  await assert.rejects(c, /lease lost/);
  await new Promise((r) => setTimeout(r, 3100));
  assert.deepEqual(notes, [WARMING_NOTE, WARMING_NOTE]);
  gate.resolve({ json: { ok: true } });
  assert.deepEqual(await Promise.all([a, b]), [true, true]);
  assert.equal(f.count(/\/prepare$/), 1, "one shared preparation, not one per job");
  assert.equal(pool.endpoints[0].health, "ready");
  await pool.prepareGateways();
  assert.equal(f.count(/\/prepare$/), 2, "a later job prepares again");
});

test("vast-gateway: pending preparation stays cold until the gateway finishes, with a bounded wait", async () => {
  let requests = 0;
  const f = mock([[/POST vast-gateway:8712\/detect\/prepare/, () => (++requests < 3 ? { status: 202, json: { status: "warming" } } : { json: { ok: true } })]]);
  const pool = new WorkerPool([gateway("vast")], {}, deps(f));
  assert.equal(await pool.prepareGateways(), true);
  assert.equal(requests, 3);
  assert.equal(pool.endpoints[0].health, "ready");
  const pending = mock([[/POST vast-gateway:8712\/detect\/prepare/, () => ({ status: 202, json: { status: "warming" } })]]);
  await assert.rejects(new WorkerPool([gateway("vast")], {}, deps(pending)).prepareGateways(), { code: "overloaded" });
});

test("vast-gateway: failed preparation defers the job unless another provider can take the work", async () => {
  const f = mock([[/POST vast-gateway:8712\/detect\/prepare/, () => ({ status: 503, json: { error: "worker_unavailable" } })]]);
  const only = new WorkerPool([gateway("vast")], {}, deps(f));
  await assert.rejects(only.prepareGateways(), (e: Error & { code?: string; workersUnavailable?: boolean }) => e.code === "overloaded" && e.workersUnavailable === true && /preparation failed/.test(e.message));
  assert.equal(await new WorkerPool([runpod("rp")], {}, deps(f)).prepareGateways(), false, "no gateway: nothing to prepare");
});

test("vast-gateway: passive health reports cold (503, scaled to zero) separately from down; ready booleans stay strict", async () => {
  let status = 503;
  const f = mock([[/GET vast-gateway:8712\/(detect|humanize)\/health/, () => ({ status, json: { ok: status === 200 } })]]);
  const pool = new WorkerPool([gateway("vast")], { probeCacheMs: 0 }, deps(f));
  let h = await pool.kindHealth();
  assert.deepEqual([h.detect, h.humanize, h.pool[0].state], [false, false, "cold"]);
  assert.equal(f.count(/POST/), 0, "health never prepares or dispatches");
  status = 200;
  h = await pool.kindHealth();
  assert.deepEqual([h.detect, h.humanize, h.pool[0].state], [true, true, "ready"]);
});

// ---------------------------------------------------------------- configuration

test("config: WORKER_POOL parsing names fields, rejects inline credentials, validates token variables by name", () => {
  const pool = parseWorkerPool([{ name: "rp-us", provider: "runpod", endpointId: "abc123", tokenEnv: "RUNPOD_API_KEY", maxInFlight: 2, priority: 1, region: "US" }, { name: "pod", provider: "direct", url: "https://gpu.example.test", tokenEnv: "GPU_GATEWAY_TOKEN" }]);
  assert.deepEqual(pool[0].kinds, ["humanize", "detect"], "colocated by default");
  assert.equal(pool[1].maxInFlight, 4);
  assert.throws(() => parseWorkerPool([{ name: "x", provider: "runpod", endpointId: "a", apiKey: "rp_123" }]), (e: Error) => /unknown field/.test(e.message) && !e.message.includes("rp_123"));
  assert.throws(() => parseWorkerPool([{ name: "x", provider: "runpod", endpointId: "a", tokenEnv: "rpa_LIVE-secret" }]), /NAME/);
  assert.throws(() => parseWorkerPool([{ name: "x", provider: "direct", url: "https://user:pw@gpu.example.test" }]), /credentials/);
  assert.throws(() => parseWorkerPool([{ name: "x", provider: "vast", endpoint: "iv" }]), /vast-gateway/);
  assert.deepEqual(parseWorkerPool([{ name: "g", provider: "vast-gateway", url: "http://vast-gateway:8712" }])[0].urls, { humanize: "http://vast-gateway:8712/humanize", detect: "http://vast-gateway:8712/detect" });
  assert.throws(() => parseWorkerPool([{ name: "g", provider: "vast-gateway", url: "http://vast-gateway:8712", tokenEnv: "VAST_API_KEY" }]), /holds the Vast key/);
  assert.throws(() => validateWorkerPool(parseWorkerPool([{ name: "g", provider: "vast-gateway", url: "https://gateway.example.com" }]), {}), /private Docker network/);
  assert.throws(() => validateWorkerPool(pool, { GPU_GATEWAY_TOKEN: "t" }), /RUNPOD_API_KEY is not set/);
  assert.throws(() => validateWorkerPool(parseWorkerPool([{ name: "p", provider: "direct", url: "http://gpu.example.test" }]), {}), /HTTPS/);
  assert.doesNotThrow(() => validateWorkerPool(parseWorkerPool([{ name: "ts", provider: "direct", url: "http://100.64.0.2:18000" }]), {}));
});

test("config: production accepts WORKER_POOL instead of DETECT_URL/HUMANIZE_URL and checks its tokens", () => {
  const base = {
    NODE_ENV: "production", ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0", DATABASE_URL: "postgresql://unit:unit@db.invalid:5432/postgres",
    SUPABASE_URL: "https://unit.supabase.co", SUPABASE_PUBLISHABLE_KEY: "unit", OPENAI_API_KEY: "unit", WEBHOOK_SECRET_SALT: "x".repeat(32),
    APP_URL: "https://example.com", WEB_ORIGINS: "https://example.com",
    WORKER_POOL: JSON.stringify([{ name: "vast", provider: "vast-gateway", url: "http://vast-gateway:8712" }, { name: "rp", provider: "runpod", endpointId: "abc", tokenEnv: "RUNPOD_API_KEY", priority: 1 }]),
  };
  assert.throws(() => validateProductionEnv(base), /RUNPOD_API_KEY is not set/);
  assert.doesNotThrow(() => validateProductionEnv({ ...base, RUNPOD_API_KEY: "k", GPU_PROVIDER: "vast" }));
  assert.throws(() => validateProductionEnv({ ...base, RUNPOD_API_KEY: "k", GPU_PROVIDER: "vast", WORKER_POOL: JSON.stringify([{ name: "rp", provider: "runpod", endpointId: "abc", tokenEnv: "RUNPOD_API_KEY" }]) }), /vast-gateway/);
  assert.throws(() => validateProductionEnv({ ...base, WORKER_POOL: "" }), /DETECT_URL/);
});

test("legacy: without WORKER_POOL the pool is one direct endpoint that follows DETECT_URL/HUMANIZE_URL live", async () => {
  const { config } = await import("../src/config.ts");
  const { legacyEndpoint, workerPool, setWorkerPool } = await import("../src/workers/pool.ts");
  const saved = { poolJson: config.workers.poolJson, poolFile: config.workers.poolFile, detect: config.detect.url, humanize: config.humanize.url };
  try {
    config.workers.poolJson = undefined; config.workers.poolFile = undefined;
    setWorkerPool(null);
    assert.equal(workerPool().legacy, true);
    assert.equal(workerPool().endpoints.length, 1);
    const ep = legacyEndpoint();
    config.detect.url = "http://detect.local.test:8711";
    config.humanize.url = "http://humanize.local.test:8080";
    assert.equal(ep.urls!.detect, "http://detect.local.test:8711");
    const f = mock([[/POST detect\.local\.test:8711\/score/, () => ({ json: { results: [] } })], [/POST humanize\.local\.test:8080\/completion/, () => ({ json: completion })]]);
    const pool = new WorkerPool([ep], { legacy: true }, deps(f));
    await pool.call("detect", { texts: ["x"] }, step().ctx);
    await pool.call("humanize", humanizeBody, step().ctx);
    assert.deepEqual(f.calls.map((c) => c.url.href), ["http://detect.local.test:8711/score", "http://humanize.local.test:8080/completion"]);
    assert.equal(f.calls[0].headers.get("authorization"), null);
  } finally {
    Object.assign(config.workers, { poolJson: saved.poolJson, poolFile: saved.poolFile });
    config.detect.url = saved.detect; config.humanize.url = saved.humanize;
    setWorkerPool(null);
  }
});

test("runpod: losing contact after submission defers (in doubt) instead of failing over, then resumes the same request", async () => {
  let statusUp = false;
  const f = mock([
    [/POST runpod\.mock\/v2\/ep-rp\/run/, () => ({ json: { id: "d1", status: "IN_QUEUE" } })],
    [/GET runpod\.mock\/v2\/ep-rp\/status\/d1/, () => (statusUp ? { json: { status: "COMPLETED", output: { ok: true, body: completion } } } : { status: 502 })],
    [/POST runpod\.mock\/v2\/ep-rp\/cancel\/d1/, () => ({ status: 502 })],
    [/POST b\.example\.test\/completion/, () => ({ json: completion })],
  ]);
  const logs: Record<string, unknown>[] = [];
  const pool = new WorkerPool([runpod("rp", { priority: 0 }), direct("b", { priority: 1 })], {}, deps(f, clock(), logs));
  const s = step();
  await assert.rejects(pool.call("humanize", humanizeBody, s.ctx), (e: Error & { code?: string }) => e.code === "overloaded" && /Lost contact/.test(e.message));
  assert.equal(f.count(/b\.example/), 0, "no second paid call while the first may still run");
  assert.ok(logs.some((l) => l.event === "gpu.request_in_doubt"));
  statusUp = true;
  assert.deepEqual(await pool.call("humanize", humanizeBody, step(s.saved[0]).ctx), completion);
  assert.equal(f.count(/\/run$/), 1, "resumed, not resubmitted");
});
