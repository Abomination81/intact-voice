/**
 * Data handling as promised in web/src/lib/policy.ts: request logs are metadata only, job inputs go when processing
 * ends, results go once delivered or fetched (60 minutes at most), webhook payload copies go after delivery or 60
 * minutes, idempotency keeps no text, raw voice samples are never stored, and cleanup runs at least every 10 minutes.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import * as db from "../src/db.ts";
import { createApi } from "../src/api/server.ts";
import { runJob, RETENTION_INTERVAL_MS } from "../src/jobs/runner.ts";
import { deliverDue, RETRY_SCHEDULE_S, PAYLOAD_TTL_S } from "../src/jobs/webhooks.ts";
import { newUser, deleteUser } from "./helpers.ts";

let owner = "", ws: db.WorkspaceRow, key = "", api: Server, base = "";
const TEXT = db.sql.json({ text: "Private fixture content" });
const RESULT = db.sql.json({ id: "rw_1", object: "rewrite", text: "Private rewritten content" });

before(async () => {
  owner = await newUser("retention");
  ws = await db.ensureWorkspace(owner);
  key = (await db.createKey(ws.id, "retention", "test", ["rewrite", "detect", "voices", "usage"])).secret;
  api = createApi().listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
after(async () => {
  api.close();
  await deleteUser(owner);
  await db.sql.end();
});

const get = async (path: string) => {
  const r = await fetch(base + path, { headers: { authorization: `Bearer ${key}` } });
  return { status: r.status, body: await r.json() };
};
/** A finished test-mode job, `minutes` after completion. Queued fixtures use a future attempt time so no runner claims them. */
async function finishedJob(minutes: number, status: "succeeded" | "failed" = "succeeded") {
  const id = db.id("job");
  const error = status === "failed" ? db.sql.json({ type: "fidelity_error", code: "fidelity_failed", message: "A protected fact changed.", request_id: id, changed_facts: [{ type: "number_unit", source: "14 days", output: "14 weeks" }] }) : null;
  await db.sql`insert into jobs (id, workspace_id, env, type, status, request, result, error, created_at, completed_at)
    values (${id}, ${ws.id}, 'test', 'rewrite', ${status}, '{}'::jsonb, ${status === "succeeded" ? RESULT : null}, ${error}, now() - make_interval(mins => ${minutes + 1}), now() - make_interval(mins => ${minutes}))`;
  return id;
}

/** The result is deleted right after the response has been written; the client can see the response a moment earlier. */
async function deletedSoon(id: string) {
  for (let i = 0; i < 50; i++) {
    const job = (await db.getJob(ws.id, id))!;
    if (job.result_deleted_at) return job;
    await new Promise((r) => setTimeout(r, 20));
  }
  return (await db.getJob(ws.id, id))!;
}

test("cleanup runs at least every 10 minutes (every minute in the engine)", () => {
  assert.ok(RETENTION_INTERVAL_MS <= 10 * 60_000);
  assert.equal(RETENTION_INTERVAL_MS, 60_000);
});

test("request logs: metadata only; the database refuses bodies; the log-body option is gone", async () => {
  await db.logRequest({ id: db.id("req"), workspace_id: ws.id, key_id: null, env: "test", method: "POST", path: "/v1/rewrite", endpoint: "rewrite", status: 200, words_billed: 0, duration_ms: 5, job_id: null, error_code: null });
  await assert.rejects(db.sql`insert into requests (id, workspace_id, method, path, endpoint, status, request_body) values (${db.id("req")}, ${ws.id}, 'POST', '/v1/rewrite', 'rewrite', 200, ${TEXT})`, /requests_metadata_only/);
  await assert.rejects(db.sql`update workspaces set retention_days = 30 where id = ${ws.id}`, /workspaces_no_log_bodies/);
  const [{ n }] = await db.sql`select count(*)::int n from requests where request_body is not null or response_body is not null`;
  assert.equal(n, 0);
});

test("job input is deleted when processing finishes, on success and on failure", async () => {
  for (const outcome of ["succeeded", "failed"] as const) {
    const id = db.id("job");
    await db.sql`insert into jobs (id, workspace_id, env, type, status, request, next_attempt_at) values (${id}, ${ws.id}, 'test', 'rewrite', 'running', ${TEXT}, now() + interval '1 day')`;
    await db.finishJob(id, outcome, outcome === "succeeded" ? { ok: true } : null, outcome === "failed" ? { code: "internal_error" } : null);
    assert.deepEqual((await db.getJob(ws.id, id))!.request, {}, `${outcome}: input gone`);
  }
  // Through the runner too: a test-mode detect job keeps no input once done.
  const id = db.id("job");
  const [job] = await db.sql<db.JobRow[]>`insert into jobs (id, workspace_id, env, type, status, request) values (${id}, ${ws.id}, 'test', 'detection', 'running',
    ${db.sql.json({ text: Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(" "), granularity: "document", explain: false })}) returning *`;
  await runJob(job);
  const done = (await db.getJob(ws.id, id))!;
  assert.equal(done.status, "succeeded");
  assert.deepEqual(done.request, {});
  // A queued (not yet processed) job keeps its input: it is needed to run.
  const queued = db.id("job");
  await db.sql`insert into jobs (id, workspace_id, env, type, status, request, next_attempt_at) values (${queued}, ${ws.id}, 'test', 'rewrite', 'queued', ${TEXT}, now() + interval '1 day')`;
  await db.enforceRetention();
  assert.deepEqual((await db.getJob(ws.id, queued))!.request, { text: "Private fixture content" });
  await db.sql`delete from jobs where id = ${queued}`;
});

test("results: returned once by GET /v1/jobs/{id}, then deleted; a second GET answers 410 result_expired", async () => {
  const id = await finishedJob(1);
  const first = await get(`/v1/jobs/${id}`);
  assert.equal(first.status, 200);
  assert.equal(first.body.result.text, "Private rewritten content");
  const row = await deletedSoon(id);
  assert.equal(row.result, null);
  assert.equal(row.result_deleted_reason, "fetched");
  const second = await get(`/v1/jobs/${id}`);
  assert.equal(second.status, 410);
  assert.equal(second.body.error.code, "result_expired");
  assert.equal(second.body.error.type, "invalid_request_error");
});

test("results: a failed job's detail (quoted facts) is deleted too; its text-free error stays readable", async () => {
  const id = await finishedJob(1, "failed");
  const first = await get(`/v1/jobs/${id}`);
  assert.equal(first.body.error.changed_facts[0].source, "14 days");
  await deletedSoon(id);
  const second = await get(`/v1/jobs/${id}`);
  assert.equal(second.status, 200);
  assert.equal(second.body.status, "failed");
  assert.equal(second.body.error.code, "fidelity_failed");
  assert.equal(second.body.error.changed_facts, undefined);
  assert.equal((await db.getJob(ws.id, id))!.error!.changed_facts, undefined);
});

test("results: never collected -> deleted 60 minutes after the job finished (sweep and at read time)", async () => {
  const fresh = await finishedJob(59);
  const stale = await finishedJob(61);
  const unswept = await finishedJob(61);
  // At read time, even before any sweep: older than 60 minutes is gone.
  const r = await get(`/v1/jobs/${unswept}`);
  assert.equal(r.status, 410);
  await db.enforceRetention();
  assert.deepEqual((await db.getJob(ws.id, fresh))!.result, { id: "rw_1", object: "rewrite", text: "Private rewritten content" });
  const s = (await db.getJob(ws.id, stale))!;
  assert.equal(s.result, null);
  assert.equal(s.result_deleted_reason, "expired");
  assert.equal(db.RESULT_TTL_MINUTES, 60);
});

test("webhooks: a 2xx deletes the payload copy and the job's result; retries all fit in 60 minutes", async () => {
  const total = RETRY_SCHEDULE_S.reduce((a, b) => a + b, 0);
  assert.ok(total + 60 * RETRY_SCHEDULE_S.length < PAYLOAD_TTL_S, `last retry at ${total}s plus claim leases stays under 60 minutes`);
  const received: string[] = [];
  const hook = createServer((req, res) => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => { received.push(raw); res.writeHead(req.url === "/fail" ? 500 : 204).end(); }); }).listen(0, "127.0.0.1");
  await new Promise((r) => hook.once("listening", r));
  const url = `http://127.0.0.1:${(hook.address() as AddressInfo).port}`;
  try {
    const jobId = await finishedJob(1);
    const job = (await db.getJob(ws.id, jobId))!;
    await db.enqueueDeliveries(ws.id, "job.succeeded", { id: db.id("evt"), type: "job.succeeded", data: { id: jobId, result: job.result } }, url + "/ok", jobId);
    await db.enqueueDeliveries(ws.id, "job.succeeded", { id: db.id("evt"), type: "job.succeeded", data: { secret: "Private payload" } }, url + "/fail");
    // Other suites' runners deliver too; whichever delivers, the outcome below must hold.
    for (let i = 0; i < 20; i++) {
      await deliverDue(fetch, true);
      const pending = await db.sql`select id from webhook_deliveries where workspace_id = ${ws.id} and status = 'pending' and attempts = 0`;
      if (!pending.length) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(received.some((r) => r.includes("Private rewritten content")), "the customer received the result");
    const ok = (await db.sql`select status, payload from webhook_deliveries where workspace_id = ${ws.id} and url = ${url + "/ok"}`)[0];
    assert.equal(ok.status, "delivered");
    assert.deepEqual(ok.payload, {}, "payload copy deleted on delivery");
    const j = (await db.getJob(ws.id, jobId))!;
    assert.equal(j.result, null);
    assert.equal(j.result_deleted_reason, "delivered");
    const failing = (await db.sql`select status, payload from webhook_deliveries where workspace_id = ${ws.id} and url = ${url + "/fail"}`)[0];
    assert.equal(failing.status, "pending", "a failed attempt keeps the copy for its retries");
    assert.deepEqual(failing.payload, { id: failing.payload.id, type: "job.succeeded", data: { secret: "Private payload" } });
    // Past 60 minutes the copy is deleted and the delivery stops.
    await db.sql`update webhook_deliveries set created_at = now() - interval '61 minutes' where workspace_id = ${ws.id} and url = ${url + "/fail"}`;
    await db.enforceRetention();
    const expired = (await db.sql`select status, payload, last_error from webhook_deliveries where workspace_id = ${ws.id} and url = ${url + "/fail"}`)[0];
    assert.deepEqual(expired.payload, {});
    assert.equal(expired.status, "failed");
    assert.match(expired.last_error, /60 minutes/);
    // The final failed attempt deletes the copy at once.
    const last = db.id("whd");
    await db.sql`insert into webhook_deliveries (id, workspace_id, url, event_type, payload, attempts, next_attempt_at) values (${last}, ${ws.id}, ${url + "/fail"}, 'job.succeeded', ${TEXT}, ${RETRY_SCHEDULE_S.length}, now() + interval '1 day')`;
    await db.markDelivery(last, false, 500, "HTTP 500", null);
    assert.deepEqual((await db.sql`select payload from webhook_deliveries where id = ${last}`)[0].payload, {});
  } finally { hook.close(); }
});

test("idempotency: only key, request hash, status and job id are kept (24 hours); never text", async () => {
  const k = "retention-" + db.id("k");
  const r = await fetch(base + "/v1/detect", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": k },
    body: JSON.stringify({ text: Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is mine.`).join(" "), async: true }) });
  assert.equal(r.status, 202);
  const [row] = await db.sql`select request_hash, status, response, job_id from idempotency_keys where workspace_id = ${ws.id} and key = ${k}`;
  assert.equal(row.response, null);
  assert.equal(row.status, 202);
  assert.match(row.job_id, /^job_/);
  assert.match(row.request_hash, /^[0-9a-f]{64}$/);
  await db.sql`update idempotency_keys set created_at = now() - interval '25 hours' where workspace_id = ${ws.id} and key = ${k}`;
  await db.enforceRetention();
  assert.equal((await db.sql`select 1 from idempotency_keys where workspace_id = ${ws.id} and key = ${k}`).length, 0);
});

test("voice samples: never stored; the profile job's input is deleted once the profile is built; deleting cancels a queued build", async () => {
  const samples = [1, 2].map((n) => Array.from({ length: 70 }, (_, i) => `I sold ${i + n} things at the yard sale and it went fine.`).join(" "));
  const voiceId = db.id("voice");
  await db.createVoice({ id: voiceId, workspace_id: ws.id, env: "test", name: "Retention voice", samples: 2, words: 1400, platforms: [] });
  assert.equal((await db.sql`select count(*)::int n from voice_samples where voice_id = ${voiceId}`)[0].n, 0);
  const jobId = db.id("job");
  const [job] = await db.sql<db.JobRow[]>`insert into jobs (id, workspace_id, env, type, status, request) values (${jobId}, ${ws.id}, 'test', 'voice', 'running', ${db.sql.json({ voice_id: voiceId, samples })}) returning *`;
  await runJob(job);
  assert.equal((await db.getVoice(ws.id, voiceId))!.status, "ready");
  assert.deepEqual((await db.getJob(ws.id, jobId))!.request, {}, "samples gone with the job input");
  // A build that has not started yet: deleting the voice drops the samples at once.
  const v2 = db.id("voice"), j2 = db.id("job");
  await db.createVoice({ id: v2, workspace_id: ws.id, env: "test", name: "Deleted early", samples: 2, words: 1400, platforms: [] });
  await db.sql`insert into jobs (id, workspace_id, env, type, status, request, next_attempt_at) values (${j2}, ${ws.id}, 'test', 'voice', 'queued', ${db.sql.json({ voice_id: v2, samples })}, now() + interval '1 day')`;
  assert.equal(await db.deleteVoice(ws.id, v2), true);
  const cancelled = (await db.getJob(ws.id, j2))!;
  assert.equal(cancelled.status, "failed");
  assert.deepEqual(cancelled.request, {});
  // Legacy rows (from before this policy) are removed by the sweep.
  await db.sql`insert into voice_samples (voice_id, idx, body, words) values (${voiceId}, 0, 'legacy sample', 2)`;
  await db.enforceRetention();
  assert.equal((await db.sql`select count(*)::int n from voice_samples`)[0].n, 0);
});
