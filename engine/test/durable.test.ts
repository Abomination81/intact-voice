/**
 * Durable jobs: saved steps, leases, fencing, recovery, bounds. Everything external is faked in-process: Luna
 * (api.openai.com) and the detect worker are answered by a stubbed global fetch, so no model runs and nothing leaves
 * the machine. Jobs are claimed by id with a future next_attempt_at, so other suites' runners never pick them up.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Configuration is read at import time: point the engine at fakes before loading it.
Object.assign(process.env, {
  ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0", DETECT_URL: "http://detect.fake.test", HUMANIZE_URL: "http://humanize.fake.test",
  OPENAI_API_KEY: "sk-fake-test-only", JOB_HEARTBEAT_SECONDS: "3600", JOB_LEASE_SECONDS: "60", JOB_MAX_ATTEMPTS: "8", JOB_DEADLINE_MINUTES: "120",
});
delete process.env.WORKER_POOL;
delete process.env.WORKER_ENDPOINTS_FILE;
const db = await import("../src/db.ts");
const { runJob, recoverJobs } = await import("../src/jobs/runner.ts");
const { durable, JobContext, withJobContext, JobAborted } = await import("../src/jobs/durable.ts");
const { lunaJson, newBudget } = await import("../src/luna.ts");
const { givePlan, deleteUser, newUser } = await import("./helpers.ts");
const { config } = await import("../src/config.ts");

// ---------------------------------------------------------------- fakes

const realFetch = globalThis.fetch;
type Body = { input: string; instructions: string; max_output_tokens: number; text: { format: { name: string } } };
const luna = { calls: [] as string[], hangAt: 0, release: null as null | (() => void), hung: null as null | Promise<void> };
let hungSignal: () => void = () => {};
const hangReached = () => new Promise<void>((r) => { hungSignal = r; });
let detectDown = false;

function lunaAnswer(body: Body): unknown {
  const name = body.text.format.name;
  const input = JSON.parse(body.input);
  if (name === "reshape") {
    const draft = input.draft as string;
    // First attempt drops a locked token (forces the second, corrected attempt); the correction keeps the draft.
    return { content: input.fix_these_token_problems ? draft : draft.replace(/\[\[V1\]\]/, "") };
  }
  if (name === "fact_review") return { issues: body.instructions.includes("intentionally removed announcements")
    ? [{ kind: "number", severity: "material", source_text: "4 by 8 feet", candidate_text: "4 by 8 feet", explanation: "flag to re-judge" }] : [] };
  if (name === "confirm_material") return { verdicts: input.flags.map((f: { id: string }) => ({ id: f.id, material: false, reason: "same fact" })) };
  if (name === "echo") return { echo: input.n };
  return { edits: [] };
}

async function fakeFetch(url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = String(url);
  if (u.startsWith("https://api.openai.com/")) {
    const body = JSON.parse(String(init!.body)) as Body;
    luna.calls.push(body.text.format.name);
    if (luna.hangAt && luna.calls.length === luna.hangAt) {
      // The process "dies" during this call: the request was sent (and would be paid) but the answer never arrives
      // until the test releases it, long after another process took the job over.
      hungSignal();
      await new Promise<void>((r) => { luna.release = r; });
    }
    const len = Buffer.byteLength(String(init!.body));
    return Response.json({ status: "completed", usage: { input_tokens: Math.ceil(len / 4), output_tokens: 50 + (len % 97), input_tokens_details: { cached_tokens: 0 } },
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(lunaAnswer(body)) }] }] });
  }
  if (u.startsWith("http://detect.fake.test")) {
    if (detectDown) return new Response(null, { status: 503 });
    if (u.endsWith("/health")) return Response.json({ ok: true });
    const { texts } = JSON.parse(String(init!.body)) as { texts: string[] };
    return Response.json({ results: texts.map((t) => ({ doc: { meld: { p_ai: (t.length % 50) / 100 }, vanguard: { p_ai: 0.2 }, desklib: { p_ai: 0.3 } }, sentences: null })) });
  }
  if (u === "http://humanize.fake.test/health") return detectDown ? new Response(null, { status: 503 }) : new Response('{"status":"ok"}');
  return realFetch(url, init);
}

// ---------------------------------------------------------------- fixtures

const SOURCE = `I built three raised beds in April 2026, each measuring 4 by 8 feet. The total investment came to $412, with soil accounting for $230.

The drip line cost $35 and runs for 20 minutes every morning. Tomatoes produced 68 pounds across all three beds, while the peppers only gave 9 fruits. I planted tomatoes 18 inches apart when they need 24 inches.`;

let up = false;
let owner = "", ws: Awaited<ReturnType<typeof givePlan>>;
before(async () => {
  try { await db.sql`select 1 from job_steps limit 1`; up = true; } catch { return; }
  globalThis.fetch = fakeFetch as typeof fetch;
  owner = await newUser("durable");
  ws = await givePlan((await db.ensureWorkspace(owner)).id, "api-basic");
});
after(async () => {
  globalThis.fetch = realFetch;
  if (up) await deleteUser(owner);
  await db.sql.end();
});

/** A queued job only this suite will claim (claimJob by id, ignoring its far-future attempt time). */
async function newJob(opts: { type?: "rewrite" | "detection"; request?: unknown; credits?: number; createdAgo?: string; webhook?: boolean } = {}) {
  const id = db.id("job");
  const credits = opts.credits ?? 0;
  if (credits) assert.equal(await db.reserveCredits(ws.id, credits, id), true);
  await db.sql`insert into jobs (id, workspace_id, env, type, status, request, credits_reserved, billing_kind, webhook_url, next_attempt_at, created_at)
    values (${id}, ${ws.id}, 'live', ${opts.type ?? "rewrite"}, 'queued', ${db.sql.json((opts.request ?? { text: SOURCE, strength: "light" }) as never)}, ${credits},
      ${opts.type === "detection" ? "detect" : "rewrite"}, ${opts.webhook === false ? null : "https://hooks.fake.test/intactvoice"}, now() + interval '1 day',
      now() - ${opts.createdAgo ?? "0 seconds"}::interval)`;
  return id;
}
const claim = async (id: string) => (await db.claimJob({ jobId: id, anyTime: true }))!;
const expireLease = (id: string) => db.sql`update jobs set lease_expires_at = now() - interval '1 second' where id = ${id} and status = 'running'`;
const count = async (q: Promise<{ n: number }[]>) => (await q)[0].n;
const ledger = (id: string, kind: string) => count(db.sql`select count(*)::int n from credit_ledger where job_id = ${id} and kind = ${kind}`);
const events = (id: string, type: string) => count(db.sql`select count(*)::int n from job_events where job_id = ${id} and type = ${type}`);
const deliveries = (id: string) => count(db.sql`select count(*)::int n from webhook_deliveries where job_id = ${id}`);
const steps = (id: string) => count(db.sql`select count(*)::int n from job_steps where job_id = ${id}`);
/** Results compared without the per-run id and timings (fresh ids on a retry are expected). */
const comparable = (r: Record<string, unknown>) => {
  const { id: _id, duration_ms: _ms, trace: _t, summary, ...rest } = r;
  const { duration_ms: _sms, ...s } = (summary ?? {}) as Record<string, unknown>;
  return { ...rest, summary: s };
};

// ---------------------------------------------------------------- tests

test("crash mid-pipeline: the retry replays saved Luna calls, the zombie is fenced out, one settlement/event/webhook", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  // Reference: the same job uninterrupted.
  luna.calls = []; luna.hangAt = 0;
  const ref = await newJob({ credits: 500 });
  await runJob(await claim(ref));
  const refJob = (await db.getJob(ws.id, ref))!;
  assert.equal(refJob.status, "succeeded", JSON.stringify(refJob.error));
  const total = luna.calls.length;
  const order = [...luna.calls];
  assert.deepEqual(order, ["reshape", "reshape", "fact_review", "confirm_material", "fact_review"]);

  // Process A: dies while its 4th paid call is in flight.
  luna.calls = []; luna.hangAt = 4;
  const id = await newJob({ credits: 500 });
  const a = await claim(id);
  const reached = hangReached();
  const runA = runJob(a);
  await reached;
  assert.equal(await steps(id), 4, "three saved outputs and one started step");

  // Its lease expires; recovery re-queues it (one more attempt) and process B claims it with a new token.
  await expireLease(id);
  await recoverJobs();
  const requeued = (await db.getJob(ws.id, id))!;
  assert.equal(requeued.status, "queued");
  assert.equal(requeued.retry_count, 1);
  const b = await claim(id);
  assert.equal(BigInt(b.lease_token), BigInt(a.lease_token) + 1n);
  luna.hangAt = 0;
  await runJob(b);
  const done = (await db.getJob(ws.id, id))!;
  assert.equal(done.status, "succeeded", JSON.stringify(done.error));
  // B paid only for the call that was in flight when A died and the one after it.
  assert.deepEqual(luna.calls, [...order.slice(0, 4), ...order.slice(3)]);
  assert.equal(luna.calls.length, total + 1, "only the lost in-flight call is paid twice");
  assert.deepEqual(comparable(done.result!), comparable(refJob.result!), "same output as the uninterrupted run");

  // A's call finally returns. Everything it tries to write is fenced; it pays for nothing more and delivers nothing.
  luna.release!();
  await runA;
  assert.equal(luna.calls.length, total + 1);
  assert.equal(await db.completeJob(db.fenceOf(a), { status: "succeeded", result: { late: true }, error: null, billed: 500, words: 0 }, () => null), null);
  const final = (await db.getJob(ws.id, id))!;
  assert.deepEqual(comparable(final.result!), comparable(refJob.result!));
  assert.equal(await ledger(id, "settle"), 1);
  assert.equal(await ledger(id, "release"), 1);
  assert.equal(await events(id, "job.succeeded"), 1);
  assert.equal(await events(id, "job.failed"), 0);
  assert.equal(await deliveries(id), 1);
  assert.equal(await steps(id), 0, "saved steps go with the input");
  assert.deepEqual(final.request, {});
  assert.ok(final.settled_at);
});

test("a step that saved a provider ref resumes with it instead of submitting again", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const id = await newJob({ webhook: false });
  const a = await claim(id);
  let submits = 0, polls = 0;
  const seen: unknown[] = [];
  const gpu = (ctxA: InstanceType<typeof JobContext>, crash: boolean) => withJobContext(ctxA, () => durable("gpu.fake", { draft: "x", n: 1 }, async (s) => {
    seen.push(s.ref);
    if (!s.ref) { submits++; await s.saveRef({ request_id: "req_123" }); }
    if (crash) throw new Error("worker lost");
    polls++;
    return { text: "done:" + (s.ref as { request_id?: string } | null)?.request_id };
  }));
  const ctxA = new JobContext(db.fenceOf(a));
  await assert.rejects(gpu(ctxA, true), /worker lost/);
  await expireLease(id);
  await recoverJobs();
  const b = await claim(id);
  const out = await gpu(new JobContext(db.fenceOf(b)), false);
  assert.deepEqual(out, { text: "done:req_123" });
  assert.equal(submits, 1);
  assert.deepEqual(seen, [null, { request_id: "req_123" }]);
  assert.equal(polls, 1);
  // The old claim can no longer start or save anything.
  await assert.rejects(withJobContext(ctxA, () => durable("gpu.fake", { draft: "y" }, async () => 1)), (e: unknown) => e instanceof JobAborted && e.reason === "lease_lost");
  assert.equal(ctxA.reason, "lease_lost");
  // A replay in a third attempt returns the saved output without calling fn.
  const ctxC = new JobContext(db.fenceOf(b));
  assert.deepEqual(await withJobContext(ctxC, () => durable("gpu.fake", { n: 1, draft: "x" }, async () => { throw new Error("must not run"); })), { text: "done:req_123" });
  assert.equal(ctxC.stats.replayed, 1);
  await db.finishJob(id, "failed", null, { code: "internal_error" });
  assert.equal(await steps(id), 0);
});

test("parallel identical calls get their own saved outputs, replayed in call order", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const id = await newJob({ webhook: false });
  const fence = db.fenceOf(await claim(id));
  let k = 0;
  const batch = (ctx: InstanceType<typeof JobContext>, fn: () => Promise<number>) =>
    withJobContext(ctx, () => Promise.all([0, 1, 2].map(() => durable("humanize.fake", { draft: "same" }, fn))));
  // Each call returns something different and they finish out of order.
  const first = await batch(new JobContext(fence), async () => { const n = k++; await new Promise((r) => setTimeout(r, 30 - n * 10)); return n; });
  assert.deepEqual([...first].sort(), [0, 1, 2]);
  assert.equal(await steps(id), 3);
  const replay = new JobContext(fence);
  assert.deepEqual(await batch(replay, async () => { throw new Error("must not run"); }), first);
  assert.equal(replay.stats.replayed, 3);
  // A fourth identical call in the replay is new work.
  assert.equal(await withJobContext(replay, () => durable("humanize.fake", { draft: "same" }, async () => 99)), 99);
  await db.finishJob(id, "failed", null, null);
});

test("budget replay: Luna totals and call records are identical when every call is replayed", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const id = await newJob({ webhook: false });
  const fence = db.fenceOf(await claim(id));
  const schema = { type: "object", additionalProperties: false, required: ["echo"], properties: { echo: { type: "integer" } } };
  const run = async () => {
    const budget = newBudget(0.25);
    const out = await withJobContext(new JobContext(fence), async () => {
      const first = await lunaJson<{ echo: number }>(budget, "Echo n.", { n: 1 }, schema, "echo", 1000);
      const twins = await Promise.all([2, 2, 3].map((n) => lunaJson<{ echo: number }>(budget, "Echo n.", { n }, schema, "echo", 1000)));
      return [first, ...twins];
    });
    return { out, usd: budget.accountedUsd, calls: budget.calls.map((c: Record<string, unknown>) => ({ ...c })) };
  };
  luna.calls = []; luna.hangAt = 0;
  const original = await run();
  assert.equal(luna.calls.length, 4);
  const replayed = await run();
  assert.equal(luna.calls.length, 4, "no paid call on replay");
  assert.deepEqual(replayed.out, original.out);
  assert.equal(replayed.usd, original.usd);
  assert.ok(original.usd > 0);
  assert.deepEqual(replayed.calls, original.calls);
  const [{ usage }] = await db.sql<{ usage: { input_tokens: number } }[]>`select usage from job_steps where job_id = ${id} limit 1`;
  assert.ok(usage.input_tokens > 0, "usage is stored beside the output");
  await db.finishJob(id, "failed", null, null);
});

test("claims: a job cannot be claimed twice; a stale claim's heartbeat, progress and events are refused", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const id = await newJob({ webhook: false });
  const claims = await Promise.all(Array.from({ length: 6 }, () => db.claimJob({ jobId: id, anyTime: true })));
  const won = claims.filter(Boolean);
  assert.equal(won.length, 1);
  const a = won[0]!;
  assert.equal(a.status, "running");
  assert.ok(a.lease_expires_at && a.lease_owner);
  assert.equal(await db.claimJob({ jobId: id, anyTime: true }), null, "running jobs are not claimable");
  assert.deepEqual(await db.renewLease(db.fenceOf(a)), { held: true, overdue: false });
  await expireLease(id);
  await recoverJobs();
  const b = await claim(id);
  assert.deepEqual(await db.renewLease(db.fenceOf(a)), { held: false, overdue: false });
  assert.equal(await db.setProgress(id, { stage: "post", done: 0, total: 0 }, db.fenceOf(a)), false);
  assert.equal(await db.addEvent(id, "job.stage", "post", {}, db.fenceOf(a)), null);
  assert.equal(await db.deferJob(id, 30, db.fenceOf(a)), false);
  assert.equal((await db.getJob(ws.id, id))!.status, "running");
  assert.ok(await db.addEvent(id, "job.stage", "post", {}, db.fenceOf(b)));
  await db.finishJob(id, "failed", null, null);
});

test("lease expiry re-queues with retry_count + 1; attempts and deadline are bounded with nothing billed", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const before = (await db.balance(ws.id)).plan_words;
  // Lease expired, attempts left: back to the queue, one more attempt counted, steps kept for the resume.
  const r = await newJob({ credits: 100 });
  const ra = await claim(r);
  await withJobContext(new JobContext(db.fenceOf(ra)), () => durable("gpu.fake", { n: 1 }, async () => "saved"));
  await expireLease(r);
  await recoverJobs();
  let row = (await db.getJob(ws.id, r))!;
  assert.equal(row.status, "queued");
  assert.equal(row.retry_count, 1);
  assert.equal(await steps(r), 1);
  assert.deepEqual(row.request, { text: SOURCE, strength: "light" });

  // Attempts used up (8th attempt's lease expired): terminal, released, input and steps gone, one job.failed.
  await db.sql`update jobs set retry_count = 7 where id = ${r}`;
  await claim(r);
  await expireLease(r);
  await recoverJobs();
  row = (await db.getJob(ws.id, r))!;
  assert.equal(row.status, "failed");
  assert.equal((row.error as { code: string }).code, "internal_error");

  // Deadline: a queued job that never ran, and a running one whose lease expired, both past 120 minutes.
  const q = await newJob({ credits: 100, createdAgo: "121 minutes" });
  await db.sql`insert into job_steps (job_id, step_key, kind, status, output) values (${q}, 'luna.json:x:0', 'luna.json', 'done', '"customer text"')`;
  const run = await newJob({ credits: 100 });
  await claim(run);
  await db.sql`update jobs set created_at = now() - interval '3 hours' where id = ${run}`;
  await expireLease(run);
  assert.equal(await db.claimJob({ jobId: q, anyTime: true }), null, "overdue jobs are never claimed");
  await recoverJobs();
  for (const id of [q, run]) {
    const j = (await db.getJob(ws.id, id))!;
    assert.equal(j.status, "failed");
    assert.equal((j.error as { code: string }).code, "capacity_unavailable");
    assert.equal(j.error && (j.error as { type: string }).type, "api_error");
    assert.deepEqual(j.request, {});
    assert.ok(j.settled_at && j.completed_at);
    assert.equal(await steps(id), 0);
    assert.equal(await ledger(id, "release"), 1);
    assert.equal(await ledger(id, "settle"), 0, "nothing billed");
    assert.equal(await events(id, "job.failed"), 1);
    assert.equal(await deliveries(id), 1);
    const [{ payload }] = await db.sql<{ payload: { type: string; data: { error: { code: string } } } }[]>`select payload from webhook_deliveries where job_id = ${id}`;
    assert.equal(payload.type, "job.failed");
    assert.equal(payload.data.error.code, "capacity_unavailable");
  }
  assert.equal(await ledger(r, "settle"), 0);
  assert.equal((await db.balance(ws.id)).plan_words, before, "every reservation released");
  // Recovery again (any process, any time) changes nothing.
  await recoverJobs();
  for (const id of [q, run, r]) { assert.equal(await events(id, "job.failed"), 1); assert.equal(await deliveries(id), 1); }
});

const detectText = Array.from({ length: 50 }, (_, i) => `word${i}`).join(" ");
const detectRequest = { text: detectText, granularity: "document", explain: false };

test("capacity waits never use up attempts: past 8 deferrals the job still succeeds when capacity returns", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const before = (await db.balance(ws.id)).plan_words;
  const id = await newJob({ type: "detection", request: detectRequest, credits: 10 });
  detectDown = true;
  try {
    for (let k = 1; k <= 10; k++) {
      await runJob(await claim(id));
      const row = (await db.getJob(ws.id, id))!;
      assert.equal(row.status, "queued", `wait ${k} defers`);
      assert.equal(row.defer_count, k);
      assert.equal(row.retry_count, 0);
      assert.ok(new Date(row.next_attempt_at).getTime() > Date.now());
    }
  } finally { detectDown = false; }
  assert.equal(await events(id, "job.queued"), 10, "one queued event per wait");
  await runJob(await claim(id));
  const done = (await db.getJob(ws.id, id))!;
  assert.equal(done.status, "succeeded", JSON.stringify(done.error));
  assert.equal(await ledger(id, "settle"), 1);
  assert.equal(await events(id, "job.succeeded"), 1);
  assert.equal(await deliveries(id), 1);
  assert.equal((await db.balance(ws.id)).plan_words, before - 10);
});

test("capacity waits end at the deadline with capacity_unavailable and nothing billed", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  detectDown = true;
  try {
    const id = await newJob({ type: "detection", request: detectRequest, credits: 10 });
    await db.sql`update jobs set defer_count = 30 where id = ${id}`;
    const job = await claim(id);
    await db.sql`update jobs set created_at = now() - interval '121 minutes' where id = ${id}`;
    await runJob({ ...job, created_at: new Date(Date.now() - 121 * 60_000) });
    const row = (await db.getJob(ws.id, id))!;
    assert.equal(row.status, "failed");
    assert.equal((row.error as { code: string }).code, "capacity_unavailable");
    assert.equal(row.retry_count, 0);
    assert.equal(await ledger(id, "release"), 1);
    assert.equal(await ledger(id, "settle"), 0);
    assert.equal(await events(id, "job.failed"), 1);
    assert.equal(await deliveries(id), 1);
    assert.deepEqual(row.request, {});
    assert.equal(await steps(id), 0);
  } finally { detectDown = false; }
});

test("deferral backoff is jittered from the wait count and capped by the time left before the deadline", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  detectDown = true;
  try {
    const id = await newJob({ type: "detection", request: detectRequest, createdAgo: "119 minutes 50 seconds", webhook: false });
    await db.sql`update jobs set defer_count = 4 where id = ${id}`; // normal backoff would be 4-5 minutes
    await runJob(await claim(id));
    const row = (await db.getJob(ws.id, id))!;
    assert.equal(row.status, "queued");
    const wait = (new Date(row.next_attempt_at).getTime() - Date.now()) / 1000;
    assert.ok(wait <= 11, `deferred ${wait}s`);
    await db.finishJob(id, "failed", null, null);
    // Far from the deadline the wait count drives the jittered backoff (30s * 2^n, at most 5 minutes, -20% jitter).
    const far = await newJob({ type: "detection", request: detectRequest, webhook: false });
    await db.sql`update jobs set defer_count = 2 where id = ${far}`;
    await runJob(await claim(far));
    const w2 = (new Date((await db.getJob(ws.id, far))!.next_attempt_at).getTime() - Date.now()) / 1000;
    assert.ok(w2 > 90 && w2 <= 121, `deferred ${w2}s`);
    await db.finishJob(far, "failed", null, null);
  } finally { detectDown = false; }
});

test("a running job that passes its deadline stops paying and fails with capacity_unavailable", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const beat = config.jobs.heartbeatSeconds;
  config.jobs.heartbeatSeconds = 0.05;
  luna.calls = []; luna.hangAt = 1;
  try {
    const id = await newJob({ credits: 100 });
    const reached = hangReached();
    const run = runJob(await claim(id));
    await reached;
    await db.sql`update jobs set created_at = now() - interval '3 hours' where id = ${id}`;
    await new Promise((r) => setTimeout(r, 200)); // a few heartbeats see the deadline
    luna.release!();
    await run;
    const row = (await db.getJob(ws.id, id))!;
    assert.equal(row.status, "failed");
    assert.equal((row.error as { code: string }).code, "capacity_unavailable");
    assert.equal(luna.calls.length, 1, "no paid call after the deadline");
    assert.equal(await ledger(id, "settle"), 0);
    assert.equal(await ledger(id, "release"), 1);
    assert.equal(await steps(id), 0);
    assert.equal(await events(id, "job.failed"), 1);
    assert.equal(await deliveries(id), 1);
  } finally { config.jobs.heartbeatSeconds = beat; luna.hangAt = 0; }
});

test("retention sweeps saved steps of finished jobs", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const id = await newJob({ webhook: false });
  await db.sql`insert into job_steps (job_id, step_key, kind, status, output) values (${id}, 'k:0', 'luna.json', 'done', '"customer text"')`;
  await db.sql`update jobs set status = 'failed', completed_at = now() where id = ${id}`;
  const counts = await db.enforceRetention();
  assert.ok(counts.steps >= 1);
  assert.equal(await steps(id), 0);
  void randomUUID;
});
