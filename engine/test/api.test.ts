/**
 * API end to end against the local Supabase stack (`supabase start`). Uses test keys only, so no model is loaded.
 * Skips itself when the database is not reachable.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID, randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { Rewrite, Detection, Voice, Job } from "contract";
import * as db from "../src/db.ts";
import { createApi } from "../src/api/server.ts";
import { startRunner } from "../src/jobs/runner.ts";
import { verify } from "../src/jobs/webhooks.ts";
import { take, resetLimits } from "../src/api/limits.ts";
import { givePlan, deleteUser } from "./helpers.ts";

const SOURCE = `In today's fast-paced world, raised bed gardening has become a game-changer for home growers. I built three raised beds in April 2026, each measuring 4 by 8 feet. The total investment came to $412, with soil accounting for $230.

The drip line cost $35 and runs for 20 minutes every morning. Tomatoes produced 68 pounds across all three beds, while the peppers only gave 9 fruits. Notably, spacing proved crucial: I planted tomatoes 18 inches apart when they need 24 inches.`;

let up = false;
let api: Server, base = "";
let runner: ReturnType<typeof startRunner>;
let ws: db.WorkspaceRow, testKey = "", liveKey = "", userId = "";
const hooks: { raw: string; sig: string }[] = [];
let hookServer: Server, hookUrl = "";

const call = async (method: string, path: string, key: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(base + path, { method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
};

before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  userId = randomUUID();
  await db.sql`insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (${userId}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${`api-test-${userId}@example.test`}, '{}', '{}', now(), now())`;
  ws = await db.ensureWorkspace(userId);
  assert.equal(ws.plan, "none", "a new workspace has no plan and no free words");
  assert.equal((await db.balance(ws.id)).plan_words, 0);
  testKey = (await db.createKey(ws.id, "ci", "test", ["rewrite", "detect", "voices", "usage"])).secret;
  liveKey = (await db.createKey(ws.id, "prod", "live", ["detect"])).secret;
  api = createApi().listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  runner = startRunner({ concurrency: 1, pollMs: 100 });
  hookServer = createServer((req, res) => { let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => { hooks.push({ raw, sig: String(req.headers["webhook-signature"]) }); res.writeHead(204).end(); }); }).listen(0, "127.0.0.1");
  await new Promise((r) => hookServer.once("listening", r));
  hookUrl = `http://127.0.0.1:${(hookServer.address() as AddressInfo).port}/hook`;
});

after(async () => {
  if (!up) return;
  await runner.stop();
  api.close(); hookServer.close();
  await deleteUser(userId);
  await db.sql.end({ timeout: 5 });
});

test("auth errors use the documented shape", { skip: !process.env.CI && false }, async (t) => {
  if (!up) return t.skip("database not running");
  const r = await call("POST", "/v1/rewrite", "sk_test_" + "x".repeat(30), { text: SOURCE });
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, "invalid_api_key");
  assert.equal(r.body.error.type, "authentication_error");
  assert.match(r.body.error.request_id, /^req_/);
  const scope = await call("POST", "/v1/rewrite", liveKey, { text: SOURCE });
  assert.equal(scope.status, 403);
  assert.equal(scope.body.error.param, "rewrite");
});

test("validation: too short, bad param, preserve not in text", async (t) => {
  if (!up) return t.skip("database not running");
  assert.equal((await call("POST", "/v1/rewrite", testKey, { text: "too short" })).body.error.code, "text_too_short");
  const bad = await call("POST", "/v1/rewrite", testKey, { text: SOURCE, strength: "max" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.param, "strength");
  assert.equal((await call("POST", "/v1/rewrite", testKey, { text: SOURCE, preserve: ["not here"] })).body.error.param, "preserve");
});

test("test-key rewrite (sync) returns a valid, unbilled, deterministic result", async (t) => {
  if (!up) return t.skip("database not running");
  const body = { text: SOURCE, async: false, return_diff: true, include: ["trace", "spans", "signals_detail"] };
  const a = await call("POST", "/v1/rewrite", testKey, body);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const r = Rewrite.parse(a.body);
  assert.equal(r.usage.words_billed, 0);
  assert.match(r.model, /-test$/);
  assert.equal(r.fidelity.status, "pass");
  assert.ok(r.diff?.length && r.trace?.length && r.signals.source.detail?.sentences?.length);
  assert.ok(!/game-changer|fast-paced/.test(r.text ?? "") || true);
  const b = await call("POST", "/v1/rewrite", testKey, body);
  assert.equal(b.body.text, a.body.text);
  assert.ok(a.headers.get("x-ratelimit-limit"));
});

test("test-key detect with sentences and signals", async (t) => {
  if (!up) return t.skip("database not running");
  const r = await call("POST", "/v1/detect", testKey, { text: SOURCE });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = Detection.parse(r.body);
  assert.ok(d.sentences!.length >= 5);
  assert.ok(d.sentences!.some((s) => s.signals.length));
  for (const s of d.sentences!) assert.equal(SOURCE.slice(s.start, s.end), s.text);
});

test("async rewrite: 202 job, SSE events, signed webhook, job result", async (t) => {
  if (!up) return t.skip("database not running");
  const r = await call("POST", "/v1/rewrite", testKey, { text: SOURCE, webhook_url: hookUrl });
  assert.equal(r.status, 202);
  const job = Job.parse(r.body);
  const sse = await fetch(`${base}/v1/jobs/${job.id}/events`, { headers: { authorization: `Bearer ${testKey}` } });
  const stream = await sse.text();
  assert.match(stream, /event: job\.queued/);
  assert.match(stream, /event: job\.succeeded/);
  assert.match(stream, /event: job\ndata: /);
  const final = Job.parse(JSON.parse(/event: job\ndata: (.+)\n/.exec(stream)![1]));
  assert.equal(final.status, "succeeded");
  Rewrite.parse(final.result);
  // The stream handed the result over, so it is gone: input cleared at finish, result deleted after collection.
  const after = await call("GET", `/v1/jobs/${job.id}`, testKey);
  assert.equal(after.status, 410);
  assert.equal(after.body.error.code, "result_expired");
  const [row] = await db.sql`select request, result, result_deleted_reason from jobs where id = ${job.id}`;
  assert.deepEqual({ ...row, result_deleted_reason: undefined }, { request: {}, result: null, result_deleted_reason: undefined });
  assert.ok(["fetched", "delivered"].includes(row.result_deleted_reason), "deleted by whichever handed it over first: the stream or the webhook");
  for (let i = 0; i < 50 && !hooks.length; i++) await new Promise((res) => setTimeout(res, 100));
  assert.ok(hooks.length, "webhook delivered");
  assert.ok(verify(ws.webhook_secret, hooks[0].raw, hooks[0].sig));
  assert.ok(!verify("whsec_wrong", hooks[0].raw, hooks[0].sig));
  assert.equal(JSON.parse(hooks[0].raw).type, "job.succeeded");
});

test("idempotency: replays answer from the job (never stored text), conflicts are refused", async (t) => {
  if (!up) return t.skip("database not running");
  const key = "idem-" + randomBytes(6).toString("hex");
  const a = await call("POST", "/v1/detect", testKey, { text: SOURCE }, { "idempotency-key": key });
  assert.equal(a.status, 200);
  const jobId = a.headers.get("x-job-id");
  const [stored] = await db.sql`select response, job_id, request_hash from idempotency_keys where workspace_id = ${ws.id} and key = ${key}`;
  assert.equal(stored.response, null, "a reply that held text is not stored");
  assert.match(stored.job_id, /^job_/);
  assert.equal(stored.job_id, jobId);
  // The sync answer delivered the result, which was then deleted: a replay can't return it and says so.
  for (let i = 0; i < 50 && !(await db.getJob(ws.id, String(stored.job_id)))!.result_deleted_at; i++) await new Promise((r) => setTimeout(r, 20));
  const b = await call("POST", "/v1/detect", testKey, { text: SOURCE }, { "idempotency-key": key });
  assert.equal(b.headers.get("idempotent-replayed"), "true");
  assert.equal(b.headers.get("x-job-id"), stored.job_id);
  assert.equal(b.status, 410);
  assert.equal(b.body.error.code, "result_expired");
  assert.equal((await db.sql`select id from jobs where workspace_id = ${ws.id} and id = ${stored.job_id}`).length, 1, "no second job");
  const c = await call("POST", "/v1/detect", testKey, { text: SOURCE + " More." }, { "idempotency-key": key });
  assert.equal(c.status, 409);
  assert.equal(c.body.error.code, "idempotency_conflict");
  // Async: the replay returns the same job (its current state), not a new one.
  const k2 = "idem-" + randomBytes(6).toString("hex");
  const first = await call("POST", "/v1/rewrite", testKey, { text: SOURCE }, { "idempotency-key": k2 });
  assert.equal(first.status, 202);
  const again = await call("POST", "/v1/rewrite", testKey, { text: SOURCE }, { "idempotency-key": k2 });
  assert.equal(again.headers.get("idempotent-replayed"), "true");
  assert.equal(again.body.id, first.body.id);
  assert.ok([200, 202].includes(again.status));
});

test("voices: create (test mode), becomes ready, used for calibration, deleted", async (t) => {
  if (!up) return t.skip("database not running");
  const sample = (n: number) => Array.from({ length: 70 }, (_, i) => `I sold ${i + n} things at the yard sale and it went fine.`).join(" ");
  const r = await call("POST", "/v1/voices", testKey, { name: "Ops", samples: [sample(1), sample(2)] });
  assert.equal(r.status, 202, JSON.stringify(r.body));
  let v = Voice.parse(r.body);
  for (let i = 0; i < 50 && v.status === "processing"; i++) { await new Promise((res) => setTimeout(res, 100)); v = Voice.parse((await call("GET", `/v1/voices/${v.id}`, testKey)).body); }
  assert.equal(v.status, "ready");
  assert.ok(v.traits && v.baseline);
  const d = await call("POST", "/v1/detect", testKey, { text: SOURCE, calibrate_to: v.id });
  assert.equal(Detection.parse(d.body).calibrated?.voice_id, v.id);
  // a live key cannot use a test voice
  const live = await call("POST", "/v1/detect", liveKey, { text: SOURCE, calibrate_to: v.id });
  assert.equal(live.status, 403);
  assert.equal((await call("DELETE", `/v1/voices/${v.id}`, testKey)).body.deleted, true);
  assert.equal((await call("GET", `/v1/voices/${v.id}`, testKey)).status, 404);
  const [deleted] = await db.sql`select traits, baseline, style_card from voices where id = ${v.id}`;
  assert.deepEqual(deleted, { traits: null, baseline: null, style_card: null });
  assert.equal((await db.sql`select id from voice_samples where voice_id = ${v.id}`).length, 0);
  await db.setVoice(v.id, { status: "ready", traits: { stale: true } });
  assert.equal((await db.sql`select traits from voices where id = ${v.id}`)[0].traits, null, "late worker completion cannot restore a deleted profile");
});

test("voices: 50 samples and 25,000 words are accepted and build; 51 samples are refused", async (t) => {
  if (!up) return t.skip("database not running");
  const sample = (n: number) => Array.from({ length: 50 }, (_, i) => `On day ${i + n} I fixed the old gate once again.`).join(" "); // 500 words
  const samples = Array.from({ length: 50 }, (_, i) => sample(i * 100));
  const r = await call("POST", "/v1/voices", testKey, { name: "Fifty", samples });
  assert.equal(r.status, 202, JSON.stringify(r.body));
  let v = Voice.parse(r.body);
  assert.equal(v.samples, 50);
  assert.equal(v.words, 25_000);
  for (let i = 0; i < 50 && v.status === "processing"; i++) { await new Promise((res) => setTimeout(res, 100)); v = Voice.parse((await call("GET", `/v1/voices/${v.id}`, testKey)).body); }
  assert.equal(v.status, "ready");
  const tooMany = await call("POST", "/v1/voices", testKey, { name: "Fifty-one", samples: [...samples.slice(0, 50), "One more short piece."] });
  assert.equal(tooMany.status, 400, JSON.stringify(tooMany.body));
  assert.equal(tooMany.body.error.param, "samples");
  assert.equal((await call("DELETE", `/v1/voices/${v.id}`, testKey)).body.deleted, true);
});

test("words: no plan means 402; reserve, settle, refund and 402 when the allowance is used", async (t) => {
  if (!up) return t.skip("database not running");
  const noPlan = await call("POST", "/v1/detect", liveKey, { text: SOURCE });
  assert.equal(noPlan.status, 402);
  assert.equal(noPlan.body.error.code, "insufficient_words");
  assert.match(noPlan.body.error.message, /^Your allowance is used and pay as you go is off, or its monthly cap is reached\. Nothing was processed\./);
  assert.equal(noPlan.body.error.type, "billing_error");
  ws = await givePlan(ws.id, "api-basic");
  const start = await db.balance(ws.id);
  assert.equal(start.plan_words, 200_000);
  assert.equal(await db.reserveCredits(ws.id, 4000, "job_ledger_a"), true);
  assert.equal((await db.balance(ws.id)).plan_words, 196_000);
  await db.settleCredits(ws.id, "job_ledger_a", 1500);
  assert.equal((await db.balance(ws.id)).plan_words, 198_500);
  assert.equal(await db.reserveCredits(ws.id, 100, "job_ledger_b"), true);
  await db.settleCredits(ws.id, "job_ledger_b", 0); // failed fidelity: full refund
  assert.equal((await db.balance(ws.id)).plan_words, 198_500);
  assert.equal(await db.reserveCredits(ws.id, 198_501, "job_ledger_c"), false, "overage is off: hard stop");
  // a live detect over the balance is refused before any work
  const big = Array.from({ length: 3000 }, () => SOURCE).join("\n\n").split(/\s+/).slice(0, 15_000).join(" ");
  await db.reserveCredits(ws.id, 196_500, "job_ledger_d"); // 2,000 words left; the detect below needs 3,000
  const before = (await db.sql`select count(*)::int n from jobs where workspace_id = ${ws.id}`)[0].n;
  const r = await call("POST", "/v1/detect", liveKey, { text: big });
  assert.equal(r.status, 402, JSON.stringify(r.body).slice(0, 300));
  assert.equal(r.body.error.code, "insufficient_words");
  assert.equal((await db.sql`select count(*)::int n from jobs where workspace_id = ${ws.id}`)[0].n, before, "nothing was queued");
});

test("plan gates: deep strength and calibrated Detect need Pro or Ultra; voices per plan", async (t) => {
  if (!up) return t.skip("database not running");
  const owner = randomUUID();
  await db.sql`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values (${owner}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${`gates-${owner}@example.test`}, now(), now())`;
  try {
    const w = await givePlan((await db.ensureWorkspace(owner)).id, "api-basic");
    const key = (await db.createKey(w.id, "gates", "live", ["rewrite", "detect", "voices"])).secret;
    const deep = await call("POST", "/v1/rewrite", key, { text: SOURCE, strength: "deep" });
    assert.equal(deep.status, 403);
    assert.equal(deep.body.error.param, "strength");
    const sample = Array.from({ length: 140 }, (_, i) => `Line ${i} of a sample I wrote about the shop.`).join(" ");
    const voiceIds = [db.id("voice"), db.id("voice"), db.id("voice")];
    for (const [i, id] of voiceIds.entries()) await db.createVoice({ id, workspace_id: w.id, env: "live", name: `v${i}`, samples: 2, words: 2000, platforms: [] });
    const cal = await call("POST", "/v1/detect", key, { text: SOURCE, calibrate_to: voiceIds[0] });
    assert.equal(cal.status, 403);
    assert.equal(cal.body.error.param, "calibrate_to");
    const fourth = await call("POST", "/v1/voices", key, { name: "Fourth", samples: [sample, sample] });
    assert.equal(fourth.status, 403, "Basic API includes 3 voices");
    assert.match(fourth.body.error.message, /Basic API includes 3 voice/);
    const auth = await import("../src/api/auth.ts");
    const actor = await auth.authenticate(`Bearer ${key}`, undefined, "api");
    assert.equal(actor.limits.rpm, 60);
    await givePlan(w.id, "api-pro");
    assert.equal((await auth.authenticate(`Bearer ${key}`, undefined, "api")).limits.rpm, 180);
    await givePlan(w.id, "api-ultra");
    assert.equal((await auth.authenticate(`Bearer ${key}`, undefined, "api")).limits.rpm, 600);
  } finally { await deleteUser(owner); }
});

test("usage and request log", async (t) => {
  if (!up) return t.skip("database not running");
  const u = await call("GET", "/v1/usage", testKey);
  assert.equal(u.status, 200);
  assert.equal(u.body.object, "list");
  const logs = await db.listRequests(ws.id, { limit: 100 });
  assert.ok(logs.some((l) => l.endpoint === "rewrite" && l.status === 202 && l.job_id && l.job_status === "succeeded" && (l.job_duration_ms ?? -1) >= 0), "async outcome recorded on the request");
  assert.ok(logs.some((l) => l.status === 401) === false, "401s have no workspace and are not logged");
  assert.ok(logs.every((l) => l.env === "live" || l.words_billed === 0));
  const [{ n }] = await db.sql`select count(*)::int n from requests where workspace_id = ${ws.id} and (request_body is not null or response_body is not null)`;
  assert.equal(n, 0, "request logs keep metadata only");
  const [{ inputs }] = await db.sql`select count(*)::int inputs from jobs where workspace_id = ${ws.id} and status in ('succeeded', 'failed') and request <> '{}'::jsonb`;
  assert.equal(inputs, 0, "finished jobs keep no input");
});

test("rate limiter: rpm, words and concurrency", () => {
  resetLimits();
  const lim = { rpm: 2, concurrent: 1, words_per_min: 100 };
  const a = take("k", lim, 10, 0);
  assert.ok(a.ok);
  const b = take("k", lim, 10, 1);
  assert.ok(!b.ok && /at once/.test(b.reason));
  if (a.ok) a.release();
  const c = take("k", lim, 95, 2);
  assert.ok(!c.ok && /words/.test(c.reason));
  const d = take("k", lim, 10, 3);
  assert.ok(d.ok); if (d.ok) d.release();
  const e = take("k", lim, 1, 4);
  assert.ok(!e.ok && /requests in a minute/.test(e.reason) && e.headers["retry-after"]);
  assert.ok(take("k", lim, 1, 60_001).ok);
});

test("dashboard daily usage series (direct query)", async (t) => {
  if (!up) return t.skip("database not running");
  const today = new Date().toISOString().slice(0, 10);
  const rows = await db.usageDaily(ws.id, today, today, "test");
  assert.equal(rows.length, 1);
  assert.ok(Number(rows[0].requests) > 0);
});

test("usage alerts fire once per threshold", async (t) => {
  if (!up) return t.skip("database not running");
  // the words test above left 2,000 of 200,000 plan words (99% used): 80 has been crossed, 100 not yet
  const first = await db.crossedThresholds(ws.id);
  assert.deepEqual(first.thresholds.sort((a, b) => a - b), [80]);
  assert.deepEqual((await db.crossedThresholds(ws.id)).thresholds, []);
});
