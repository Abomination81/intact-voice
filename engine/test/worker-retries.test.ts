import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import * as db from "../src/db.ts";
import { config } from "../src/config.ts";
import { runJob } from "../src/jobs/runner.ts";
import { fetchWorker } from "../src/workers/availability.ts";
import { givePlan, deleteUser } from "./helpers.ts";

let up = false;
let owner = "", ws: db.WorkspaceRow;
const original = { mode: config.mode, detect: { ...config.detect } };
before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  owner = randomUUID();
  await db.sql`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (${owner}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${`retry-${owner}@example.test`}, now(), now())`;
  ws = await givePlan((await db.ensureWorkspace(owner)).id, "api-basic");
  config.mode = "gpu";
  config.detect.spawn = false;
});
after(async () => {
  config.mode = original.mode;
  Object.assign(config.detect, original.detect);
  if (up) await deleteUser(owner);
  await db.sql.end();
});

test("an offline worker defers a live job, holds credits, then settles once on recovery", async (t) => {
  if (!up) return t.skip("local Supabase unavailable");
  const jobId = db.id("job");
  const text = Array.from({ length: 50 }, (_, i) => `word${i}`).join(" ");
  const beforeBalance = await db.balance(ws.id);
  assert.equal(await db.reserveCredits(ws.id, 10, jobId), true);
  // Insert already running so another suite's queue runner cannot claim this fixture.
  const [job] = await db.sql<db.JobRow[]>`insert into jobs (id, workspace_id, env, type, status, request, credits_reserved, billing_kind)
    values (${jobId}, ${ws.id}, 'live', 'detection', 'running', ${db.sql.json({ text, granularity: "document", explain: false })}, 10, 'detect') returning *`;
  config.detect.url = "http://127.0.0.1:1";
  await runJob(job);
  const queued = (await db.getJob(ws.id, jobId))!;
  assert.equal(queued.status, "queued");
  assert.equal(queued.defer_count, 1, "a capacity wait is counted as a deferral");
  assert.equal(queued.retry_count, 0, "not as a failed attempt");
  assert.ok(queued.next_attempt_at.getTime() > Date.now());
  assert.equal(queued.completed_at, null);
  assert.equal(queued.error, null);
  assert.equal((await db.balance(ws.id)).plan_words, beforeBalance.plan_words - 10);
  const events = await db.eventsAfter(jobId);
  assert.equal(events.at(-1)?.type, "job.queued");
  assert.equal(events.at(-1)?.data?.reason, "workers_unreachable");
  assert.equal(events.some((e) => e.type === "job.failed"), false);

  // The database claim query must respect the persisted delay.
  const [due] = await db.sql<{ due: boolean }[]>`select next_attempt_at <= now() as due from jobs where id = ${jobId}`;
  assert.equal(due.due, false);
  const worker = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(req.url === "/health" ? { ok: true } : { results: [{ doc: { meld: { p_ai: 0.1 }, vanguard: { p_ai: 0.2 }, desklib: { p_ai: 0.3 } }, sentences: null }] }));
  }).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => worker.once("listening", resolve));
  config.detect.url = `http://127.0.0.1:${(worker.address() as AddressInfo).port}`;
  try {
    const [resumed] = await db.sql<db.JobRow[]>`update jobs set status = 'running', next_attempt_at = now() where id = ${jobId} returning *`;
    await runJob(resumed);
    const finished = (await db.getJob(ws.id, jobId))!;
    assert.equal(finished.status, "succeeded");
    assert.equal((await db.balance(ws.id)).plan_words, beforeBalance.plan_words - 10);
    const [{ n }] = await db.sql<{ n: number }[]>`select count(*)::int n from credit_ledger where job_id = ${jobId} and kind = 'settle'`;
    assert.equal(n, 1);
  } finally { await new Promise<void>((resolve, reject) => worker.close((err) => err ? reject(err) : resolve())); }
});

test("temporary worker HTTP failures are retryable; application errors remain terminal", async () => {
  const worker = createServer((req, res) => res.writeHead(req.url === "/bad" ? 400 : 503).end()).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => worker.once("listening", resolve));
  const url = `http://127.0.0.1:${(worker.address() as AddressInfo).port}`;
  try {
    await assert.rejects(fetchWorker(url, { signal: AbortSignal.timeout(1000) }), { code: "overloaded" });
    assert.equal((await fetchWorker(url + "/bad", { signal: AbortSignal.timeout(1000) })).status, 400);
  }
  finally { await new Promise<void>((resolve) => worker.close(() => resolve())); }
});
