/**
 * The web app's session routes (/app/v1) against the local database: auth, the web app allowance (separate from the
 * API's), plan gates, pay as you go, Unlimited fair use, retention and metadata-only activity. A fake Supabase Auth
 * answers who a session token belongs to. Live jobs are settled by hand (no models are loaded); test-mode jobs run
 * through the real runner with simulated scores. Skips itself when the database is not reachable.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { APP_FAIR_USE, AppAccount, AppActivity, AppUsage, Detection, Job, Rewrite, appFairUseOverdraft, countWords } from "contract";
import * as db from "../src/db.ts";
import { config } from "../src/config.ts";
import { createApi } from "../src/api/server.ts";
import { startRunner } from "../src/jobs/runner.ts";
import { resetLimits } from "../src/api/limits.ts";
import { deleteUser, giveAppPlan, givePlan, newUser, spendAppTo } from "./helpers.ts";

const SOURCE = `In today's fast-paced world, raised bed gardening has become a game-changer for home growers. I built three raised beds in April 2026, each measuring 4 by 8 feet. The total investment came to $412, with soil accounting for $230.

The drip line cost $35 and runs for 20 minutes every morning. Tomatoes produced 68 pounds across all three beds, while the peppers only gave 9 fruits. Notably, spacing proved crucial: I planted tomatoes 18 inches apart when they need 24 inches.`;
const WORDS = countWords(SOURCE);
const SAMPLE = Array.from({ length: 70 }, (_, i) => `I wrote note ${i} about the garden and the weather this week.`).join(" ");

let up = false;
let api: Server, auth: Server, base = "";
const sessions = new Map<string, string>();
const users: string[] = [];

before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_unit";
  auth = createServer((req, res) => {
    const token = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ""))?.[1];
    const id = token && sessions.get(token);
    if (req.url !== "/auth/v1/user" || !id) { res.writeHead(401).end("{}"); return; }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id, email: `${id}@example.test` }));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => auth.once("listening", r));
  config.supabase.url = `http://127.0.0.1:${(auth.address() as AddressInfo).port}`;
  api = createApi().listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  // Live jobs from this suite's workspaces are settled by hand: make them never due, so no runner (other suites run
  // theirs in parallel against the same database) claims one and tries to reach a model.
  await db.sql`create or replace function public.test_app_suite_not_due() returns trigger language plpgsql as $$
    begin
      if exists (select 1 from public.workspaces w join auth.users u on u.id = w.owner_id where w.id = new.workspace_id and u.email like 'app-%') then
        new.next_attempt_at := now() + interval '1 day';
      end if;
      return new;
    end $$`;
  await db.sql`drop trigger if exists test_app_suite_not_due on public.jobs`;
  await db.sql`create trigger test_app_suite_not_due before insert on public.jobs for each row when (new.env = 'live') execute function public.test_app_suite_not_due()`;
});

after(async () => {
  if (!up) return;
  await db.sql`drop trigger if exists test_app_suite_not_due on public.jobs`;
  await db.sql`drop function if exists public.test_app_suite_not_due()`;
  api.close(); auth.close();
  for (const u of users) await deleteUser(u);
  await db.sql.end({ timeout: 5 });
});

/** A signed-in user with a workspace; returns the session token and the workspace. */
async function signIn(prefix: string) {
  const uid = await newUser(prefix);
  users.push(uid);
  const token = "session_" + randomUUID();
  sessions.set(token, uid);
  return { token, ws: await db.ensureWorkspace(uid) };
}

const call = async (method: string, path: string, token: string | null, body?: unknown, headers: Record<string, string> = {}) => {
  resetLimits();
  const res = await fetch(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
};

/** Reads a job's SSE stream until the final `job` event, collecting stage names on the way. */
async function follow(path: string, token: string, env: "test" | "live" = "test") {
  const res = await fetch(base + path, { headers: { authorization: `Bearer ${token}`, "x-env": env } });
  assert.equal(res.status, 200);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  const stages: string[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error("stream ended without a job event");
    buf += value;
    let cut: number;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, cut); buf = buf.slice(cut + 2);
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      if (event === "job.stage" && data) stages.push(JSON.parse(data).stage);
      if (event === "job" && data) { await reader.cancel(); return { job: Job.parse(JSON.parse(data)), stages }; }
    }
  }
}

/** Ends a live web app job the way the runner does (claim, then complete), without loading a model. */
async function settleLive(jobId: string, billed: number, status: "succeeded" | "failed" = "succeeded") {
  // The HTTP response can arrive while its metadata logger briefly holds the job lock.
  let claimed = await db.claimJob({ jobId, anyTime: true });
  for (let n = 0; !claimed && n < 50; n++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    claimed = await db.claimJob({ jobId, anyTime: true });
  }
  assert.ok(claimed, "job claimed after request logging releases its lock");
  const result = status === "succeeded" ? { id: jobId, object: "detection", words: billed } : null;
  const final = await db.completeJob(db.fenceOf(claimed), { status, result, error: status === "failed" ? { code: "fidelity_failed", message: "x" } : null, billed: status === "succeeded" ? billed : 0, words: status === "succeeded" ? billed : 0 },
    () => ({ type: status === "succeeded" ? "job.succeeded" : "job.failed", payload: { test: true } }));
  assert.ok(final, "job completed");
  return final!;
}

test("web app routes need a signed-in session (no API key, no anonymous access)", async (t) => {
  if (!up) return t.skip("database not running");
  for (const [method, path] of [["GET", "/app/v1/account"], ["POST", "/app/v1/rewrite"], ["GET", "/app/v1/usage"], ["GET", "/app/v1/activity"], ["GET", "/app/v1/voices"]] as const) {
    const anon = await call(method, path, null, method === "POST" ? { text: SOURCE } : undefined);
    assert.equal(anon.status, 401, `${method} ${path} without a session`);
    assert.equal(anon.body.error.code, "invalid_api_key");
    assert.equal((await call(method, path, "session_unknown", method === "POST" ? { text: SOURCE } : undefined)).status, 401, "expired or unknown session");
  }
  const key = await call("GET", "/app/v1/account", "sk_test_" + "x".repeat(30));
  assert.equal(key.status, 401, "an API key is not a session");
  assert.equal((await call("GET", "/app/v1/keys", (await signIn("app-auth")).token)).status, 404, "dashboard-only routes are not mounted on /app/v1");
});

test("no web app plan: the account says so and live runs answer 402 without touching the API allowance", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-none");
  await givePlan(ws.id, "api-basic");
  const acct = AppAccount.parse((await call("GET", "/app/v1/account", token)).body);
  assert.equal(acct.plan, "none");
  assert.deepEqual(acct.allowance, { total: 0, used: 0, left: 0, unlimited: false });
  assert.equal(acct.api_plan, "api-basic");
  const r = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
  assert.equal(r.status, 402);
  assert.equal(r.body.error.code, "insufficient_words");
  assert.equal(r.body.error.product, "app");
  assert.match(r.body.error.message, /web app plan/);
  assert.equal((await db.balance(ws.id)).plan_words, 200_000, "the API allowance is never used by the web app");
});

test("a rewrite charges the web app allowance (not the API's), follows the same job, and sends no webhooks", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-charge");
  await givePlan(ws.id, "api-basic");
  await giveAppPlan(ws.id, "app-pro", "annual", { subscription: "sub_app_" + randomUUID() });
  await db.createEndpoint(ws.id, "https://example.test/hook", ["job.succeeded", "job.failed"]);
  const r = await call("POST", "/app/v1/rewrite", token, { text: SOURCE, platform: "linkedin", strength: "deep", async: false });
  assert.equal(r.status, 202, JSON.stringify(r.body));
  const job = Job.parse(r.body);
  assert.equal(job.status, "queued", "always an async job, even when async:false is sent");
  const row = (await db.getJob(ws.id, job.id))!;
  assert.equal(row.product, "app");
  assert.equal(row.key_id, null);
  assert.equal(Number(row.credits_reserved), WORDS);
  assert.equal(row.priority, 2, "Pro's queue priority");
  assert.equal((await db.appAllowance(ws.id)).used, WORDS, "reserved from the web app allowance");
  assert.equal((await db.balance(ws.id)).plan_words, 200_000, "API allowance untouched");

  await settleLive(job.id, WORDS);
  const acct = AppAccount.parse((await call("GET", "/app/v1/account", token)).body);
  assert.deepEqual(acct.allowance, { total: 15_000, used: WORDS, left: 15_000 - WORDS, unlimited: false });
  assert.equal(acct.limits.voices, 3, "the higher of Basic API (3) and Pro (3)");
  assert.equal((await db.sql`select count(*)::int n from webhook_deliveries where workspace_id = ${ws.id}`)[0].n, 0, "web app jobs never go to API webhooks");

  // Metadata-only usage and activity; the API's own usage and logs don't count web app runs.
  const usage = AppUsage.parse((await call("GET", "/app/v1/usage", token)).body);
  assert.equal(usage.totals.rewrite_words, WORDS);
  assert.equal(usage.totals.runs, 1);
  const activity = (await call("GET", "/app/v1/activity", token)).body;
  const [run] = activity.data.map((a: unknown) => AppActivity.parse(a));
  assert.deepEqual({ kind: run.kind, platform: run.platform, words_used: run.words_used, status: run.status }, { kind: "rewrite", platform: "linkedin", words_used: WORDS, status: "succeeded" });
  assert.ok(!JSON.stringify(activity).includes("raised bed"), "activity holds no text");
  const today = new Date().toISOString().slice(0, 10);
  assert.deepEqual(await db.usage(ws.id, today, today, "day"), [], "API usage excludes web app runs");
  assert.equal((await db.listRequests(ws.id)).length, 0, "API request logs exclude web app runs");
  assert.equal((await db.listJobs(ws.id)).length, 0, "the API console's job list excludes web app jobs");
});

test("plan gates: deep strength needs Pro or above; voices follow the higher plan; calibration and webhooks are API-only", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-gates");
  await giveAppPlan(ws.id, "app-basic");
  const deep = await call("POST", "/app/v1/rewrite", token, { text: SOURCE, strength: "deep" });
  assert.equal(deep.status, 403);
  assert.equal(deep.body.error.param, "strength");
  assert.equal((await call("POST", "/app/v1/rewrite", token, { text: SOURCE, webhook_url: "https://example.test/h" })).body.error.param, "webhook_url");
  assert.equal((await call("POST", "/app/v1/detect", token, { text: SOURCE, calibrate_to: "voice_x" })).body.error.param, "calibrate_to");
  assert.equal((await db.appAllowance(ws.id)).used, 0, "refused requests hold nothing");

  const one = await call("POST", "/app/v1/voices", token, { name: "Me", samples: [SAMPLE, SAMPLE] });
  assert.equal(one.status, 202, JSON.stringify(one.body));
  const two = await call("POST", "/app/v1/voices", token, { name: "Me again", samples: [SAMPLE, SAMPLE] });
  assert.equal(two.status, 403, "Basic includes 1 voice");
  assert.match(two.body.error.message, /Basic \(web app\) includes 1 voice/);
  await givePlan(ws.id, "api-basic");
  assert.equal((await call("POST", "/app/v1/voices", token, { name: "Me again", samples: [SAMPLE, SAMPLE] })).status, 202, "with Basic API too, the limit is 3");
  const list = (await call("GET", "/app/v1/voices", token)).body;
  assert.equal(list.data.length, 2);
  assert.equal((await call("DELETE", `/app/v1/voices/${list.data[0].id}`, token)).body.deleted, true);
  await db.sql`delete from jobs where workspace_id = ${ws.id} and type = 'voice'`;
});

test("pay as you go for the web app: off = 402; on = $1.50 per started 1,000 words within its own cap; never on Unlimited", async (t) => {
  if (!up) return t.skip("database not running");
  process.env.STRIPE_SECRET_KEY = "sk_test_unit";
  try {
    const { token, ws } = await signIn("app-overage");
    await giveAppPlan(ws.id, "app-basic", "monthly", { subscription: "sub_app_ov_" + randomUUID() });
    await spendAppTo(ws.id, 10);
    const off = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
    assert.equal(off.status, 402);
    assert.match(off.body.error.message, /10 are left/);

    const bad = await call("PATCH", "/app/v1/account", token, { overage: { enabled: true, cap_usd: 75 } });
    assert.equal(bad.status, 400, "caps come from the offered list ($10, $20, $50, $100)");
    const on = AppAccount.parse((await call("PATCH", "/app/v1/account", token, { overage: { enabled: true, cap_usd: 10 } })).body);
    assert.equal(on.overage.enabled, true);
    assert.equal(on.overage.cap_usd, 10);
    assert.equal((await db.getWorkspace(ws.id))!.overage_enabled, false, "the API's pay as you go is a separate setting");

    const r = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
    assert.equal(r.status, 202);
    const [c] = await db.sql`select words, amount_cents, product, state from overage_charges where job_id = ${r.body.id}`;
    assert.deepEqual({ ...c, words: Number(c.words) }, { words: WORDS - 10, amount_cents: 150, product: "app", state: "reserved" });
    await settleLive(r.body.id, WORDS);
    const acct = AppAccount.parse((await call("GET", "/app/v1/account", token)).body);
    assert.equal(acct.overage.accrued_usd, 1.5);
    assert.equal(acct.overage.words_over, WORDS - 10);
    // $10 cap: $1.50 used, 5 more started thousands make $9.00; a 6th would pass the cap.
    assert.equal(await db.reserveAppCredits(ws.id, 5_000, "job_app_cap_a"), true);
    assert.equal(await db.reserveAppCredits(ws.id, 1, "job_app_cap_b"), false, "the cap would be passed: hard stop");
    assert.deepEqual(await db.overageThisPeriod(ws.id), { words: 0, cents: 0 }, "API overage untouched");

    const { token: t2, ws: w2 } = await signIn("app-unlimited-overage");
    await giveAppPlan(w2.id, "app-unlimited", "monthly", { subscription: "sub_app_unl_" + randomUUID() });
    assert.equal((await call("PATCH", "/app/v1/account", t2, { overage: { enabled: true } })).status, 403, "Unlimited has no pay as you go");
    await assert.rejects(db.updateWorkspace(w2.id, { app_overage_enabled: true }), /workspaces_app_overage_needs_plan/);
  } finally { delete process.env.STRIPE_SECRET_KEY; }
});

test("Unlimited fair use: past the ceiling runs keep going at the lowest priority, at the pause point they stop", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-fair-use");
  await giveAppPlan(ws.id, "app-unlimited");
  let acct = AppAccount.parse((await call("GET", "/app/v1/account", token)).body);
  assert.equal(acct.allowance.unlimited, true);
  assert.deepEqual(acct.fair_use, { words: APP_FAIR_USE.words, pause_at: APP_FAIR_USE.words * APP_FAIR_USE.pause_multiple, over: false, paused: false });
  const fast = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
  assert.equal((await db.getJob(ws.id, fast.body.id))!.priority, 0, "fastest queue");
  await settleLive(fast.body.id, WORDS);

  await spendAppTo(ws.id, -1_000, appFairUseOverdraft());
  acct = AppAccount.parse((await call("GET", "/app/v1/account", token)).body);
  assert.equal(acct.fair_use!.over, true);
  assert.equal(acct.limits.queue_priority, 3);
  const slow = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
  assert.equal(slow.status, 202, "nothing charged past the ceiling; the run still goes");
  assert.equal((await db.getJob(ws.id, slow.body.id))!.priority, 3, "lowest queue priority");
  assert.equal((await db.sql`select count(*)::int n from overage_charges where workspace_id = ${ws.id}`)[0].n, 0);
  await settleLive(slow.body.id, WORDS);

  await spendAppTo(ws.id, -appFairUseOverdraft() + 5, appFairUseOverdraft());
  const paused = await call("POST", "/app/v1/rewrite", token, { text: SOURCE });
  assert.equal(paused.status, 402);
  assert.match(paused.body.error.message, /fair-use pause/);
  // The monthly reset clears the overdraft.
  await db.sql`update workspaces set app_plan_renews_at = now() - interval '1 day' where id = ${ws.id}`;
  await db.refillDueAppPlans();
  assert.deepEqual(await db.appAllowance(ws.id), { total: APP_FAIR_USE.words, left: APP_FAIR_USE.words, used: 0 });
});

test("a failed run (fact changed) is not charged; the reservation comes back", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-failed");
  await giveAppPlan(ws.id, "app-basic");
  const r = await call("POST", "/app/v1/detect", token, { text: SOURCE });
  assert.equal(r.status, 202);
  assert.equal((await db.appAllowance(ws.id)).used, Math.ceil(WORDS * 0.2), "Detect reserves 1 word per 5");
  await settleLive(r.body.id, 0, "failed");
  assert.equal((await db.appAllowance(ws.id)).used, 0);
  const [run] = (await call("GET", "/app/v1/activity", token)).body.data;
  assert.equal(run.kind, "detect");
  assert.equal(run.status, "failed");
  assert.equal(run.words_used, 0);
});

test("retention: the page collects a result once (stream), then it is gone (410); test mode is never billed", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await signIn("app-retention");
  await giveAppPlan(ws.id, "app-pro");
  const runner = startRunner({ concurrency: 1, pollMs: 50 });
  try {
    const r = await call("POST", "/app/v1/rewrite", token, { text: SOURCE, platform: "blog", return_diff: true, include: ["trace", "spans", "signals_detail"] }, { "x-env": "test" });
    assert.equal(r.status, 202, JSON.stringify(r.body));
    const { job, stages } = await follow(`/app/v1/jobs/${r.body.id}/events`, token);
    assert.equal(job.status, "succeeded");
    const rw = Rewrite.parse(job.result);
    assert.ok(rw.text && rw.diff && rw.trace, "the same result object /v1 returns, with the graphics hooks asked for");
    assert.ok(stages.includes("verify"), "progress through the real stage names");
    const again = await call("GET", `/app/v1/jobs/${r.body.id}`, token, undefined, { "x-env": "test" });
    assert.equal(again.status, 410);
    assert.equal(again.body.error.code, "result_expired");
    assert.equal((await db.getJob(ws.id, r.body.id))!.result, null, "deleted once delivered");

    const d = await call("POST", "/app/v1/detect", token, { text: SOURCE }, { "x-env": "test" });
    const det = await follow(`/app/v1/jobs/${d.body.id}/events`, token);
    Detection.parse(det.job.result);
    assert.equal((await db.appAllowance(ws.id)).used, 0, "test mode never draws on the allowance");
  } finally { await runner.stop(); }
});
