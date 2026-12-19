/**
 * The web app free try (contract APP_TRIAL) and the follow-up email sequence (engine/src/lifecycle.ts), against the local
 * database. A fake Supabase Auth answers who a session token belongs to; live jobs are settled by hand (no models).
 * The planner and the email normalization are pure and always run; the rest skips itself when the database is down.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { APP_TRIAL, AppAccount, Job, countWords } from "contract";
import * as db from "../src/db.ts";
import { config } from "../src/config.ts";
import { createApi } from "../src/api/server.ts";
import { resetLimits } from "../src/api/limits.ts";
import { handleStripeEvent } from "../src/billing.ts";
import { emailHash, normalizeEmail } from "../src/trial.ts";
import { planNext, unsubscribeToken, verifyUnsubscribeToken, type LifeCtx } from "../src/lifecycle.ts";
import { deleteUser } from "./helpers.ts";

const SHORT = `Our support team now answers chats from 8 am to 6 pm Eastern, Monday to Friday. Customers on the west coast can reach a person after lunch, and the average wait in September was 4 minutes.`;
const SHORT_WORDS = countWords(SHORT);
const LONG = Array.from({ length: 31 }, (_, i) => `Line ${i} of a long draft has ten words in it today.`).join(" ");
const SECRET: string = randomUUID();

let up = false;
let api: Server, auth: Server, base = "";
const sessions = new Map<string, string>();
const users: string[] = [];

before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_unit";
  process.env.CRON_SECRET = SECRET;
  process.env.STRIPE_SECRET_KEY ??= "sk_test_unit";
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
  // Live jobs of this suite are settled by hand: never due, so another suite's runner can't claim one.
  await db.sql`create or replace function public.test_trial_suite_not_due() returns trigger language plpgsql as $$
    begin
      if exists (select 1 from public.workspaces w join auth.users u on u.id = w.owner_id where w.id = new.workspace_id and u.email like 'trialsuite%') then
        new.next_attempt_at := now() + interval '1 day';
      end if;
      return new;
    end $$`;
  await db.sql`drop trigger if exists test_trial_suite_not_due on public.jobs`;
  await db.sql`create trigger test_trial_suite_not_due before insert on public.jobs for each row when (new.env = 'live') execute function public.test_trial_suite_not_due()`;
});

after(async () => {
  if (!up) return;
  await db.sql`drop trigger if exists test_trial_suite_not_due on public.jobs`;
  await db.sql`drop function if exists public.test_trial_suite_not_due()`;
  api.close(); auth.close();
  for (const u of users) await deleteUser(u).catch(() => {});
  await db.sql.end({ timeout: 5 });
});

/** A user as Supabase Auth would create it: `providers` adds Google/Microsoft identities; the email is confirmed. */
async function user(email: string, providers: ("google" | "azure")[] = [], opts: { createdAgoHours?: number; name?: string } = {}) {
  const id = randomUUID();
  await db.sql`insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (${id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${email}, now(), '{}',
      ${db.sql.json(opts.name ? { full_name: opts.name } : {})}, now() - make_interval(hours => ${opts.createdAgoHours ?? 0}), now())`;
  for (const p of providers)
    await db.sql`insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
      values (${randomUUID()}, ${id}, ${db.sql.json({ sub: id, email, email_verified: true })}, ${p}, now(), now())`;
  users.push(id);
  const token = "session_" + randomUUID();
  sessions.set(token, id);
  return { id, token, ws: await db.ensureWorkspace(id) };
}
const mail = (tag: string) => `trialsuite-${tag}-${randomUUID().slice(0, 8)}@example.test`;

const call = async (method: string, path: string, token: string | null, body?: unknown, headers: Record<string, string> = {}) => {
  resetLimits();
  const res = await fetch(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
};
const internal = (path: string, body: unknown, secret = SECRET) => call("POST", `/internal/v1/lifecycle/${path}`, secret, body);

/** Ends a live job as the runner does (claim, then complete), without a model. failed = a strict fact-check failure. */
async function settleLive(jobId: string, billed: number, status: "succeeded" | "failed" = "succeeded") {
  // The HTTP response can arrive while its metadata logger briefly holds the job lock.
  let claimed = await db.claimJob({ jobId, anyTime: true });
  for (let n = 0; !claimed && n < 50; n++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    claimed = await db.claimJob({ jobId, anyTime: true });
  }
  assert.ok(claimed, "job claimed after request logging releases its lock");
  return db.completeJob(db.fenceOf(claimed), {
    status, result: status === "succeeded" ? { id: jobId, object: "rewrite" } : null, error: status === "failed" ? { code: "fidelity_failed", message: "x" } : null,
    billed: status === "succeeded" ? billed : 0, words: status === "succeeded" ? billed : 0,
  }, () => null);
}
const account = async (token: string) => AppAccount.parse((await call("GET", "/app/v1/account", token)).body);

// ---------------------------------------------------------------- pure parts

test("email normalization: one free try per mailbox (Gmail dots and +tags, googlemail)", () => {
  assert.equal(normalizeEmail(" Jane.Doe+news@GMAIL.com "), "janedoe@gmail.com");
  assert.equal(normalizeEmail("jane.doe@googlemail.com"), "janedoe@gmail.com");
  assert.equal(normalizeEmail("Jane.Doe+x@outlook.com"), "jane.doe@outlook.com", "dots kept outside Gmail");
  assert.equal(emailHash("JANEDOE@gmail.com"), emailHash("jane.doe+1@googlemail.com"));
  assert.match(emailHash("a@b.c"), /^[0-9a-f]{64}$/);
});

test("unsubscribe tokens: signed, no email inside, tamper-proof", () => {
  const id = randomUUID();
  const t = unsubscribeToken(id);
  assert.equal(verifyUnsubscribeToken(t), id);
  assert.ok(!t.includes("@"));
  assert.equal(verifyUnsubscribeToken(t.slice(0, -1) + (t.endsWith("A") ? "B" : "A")), null);
  assert.equal(verifyUnsubscribeToken(`${randomUUID()}.${t.split(".")[1]}`), null);
});

test("planner: welcome first, then the schedule; T2 only while the try is unused; T3 an hour after the try; gaps", () => {
  const H = 3_600_000, D = 24 * H, t0 = Date.parse("2026-10-10T12:00:00Z");
  const row = (o: Partial<{ step: string; sent: string[]; last: number | null; opt: boolean; unsub: boolean }>) => ({
    created_at: new Date(t0), step: o.step ?? "none", sent_steps: o.sent ?? [], last_sent_at: o.last ? new Date(o.last) : null, marketing_opt_in: o.opt ?? true, unsubscribed_at: o.unsub ? new Date() : null,
  });
  const fresh: LifeCtx = { hasPlan: false, trial: { status: "available", used_at: null } };
  const send = (n: ReturnType<typeof planNext>) => (n.kind === "send" ? `${n.step}@${(n.at.getTime() - t0) / H}h` : n.kind === "stop" ? `stop:${n.reason}` : "idle");

  assert.equal(send(planNext(row({}), fresh, t0)), "welcome@0h");
  assert.equal(send(planNext(row({ opt: false }), fresh, t0)), "welcome@0h", "the welcome is transactional");
  assert.equal(send(planNext(row({ sent: ["welcome"], step: "welcome", last: t0, opt: false }), fresh, t0)), "idle", "no consent: nothing after the welcome");
  assert.equal(send(planNext(row({ sent: ["welcome"], step: "welcome", last: t0 }), fresh, t0)), "nudge@24h");
  assert.equal(send(planNext(row({ sent: ["welcome"], step: "welcome", last: t0 }), { ...fresh, trial: { status: "needs_oauth", used_at: null } }, t0)), "voice@72h", "no usable try: no nudge");
  assert.equal(send(planNext(row({ sent: ["welcome", "nudge"], step: "nudge", last: t0 + D }), fresh, t0 + D)), "voice@72h");
  // Trial used 30 hours in: T3 an hour later, then the next scheduled step at least 48 hours after T3.
  const used: LifeCtx = { hasPlan: false, trial: { status: "used", used_at: (t0 + 30 * H) / 1000 } };
  assert.equal(send(planNext(row({ sent: ["welcome", "nudge"], step: "nudge", last: t0 + D }), used, t0 + 30 * H)), "trial_done@31h");
  assert.equal(send(planNext(row({ sent: ["welcome", "nudge", "trial_done"], step: "trial_done", last: t0 + 31 * H }), used, t0 + 31 * H)), "voice@79h", "T4 moves to 48 h after T3");
  // T3 waits 6 hours after another email.
  assert.equal(send(planNext(row({ sent: ["welcome", "nudge"], step: "nudge", last: t0 + 30 * H }), used, t0 + 30 * H)), "trial_done@36h");
  // After an outage, only the latest due step goes out (no burst), and the nudge is skipped once it is stale.
  assert.equal(send(planNext(row({ sent: ["welcome"], step: "welcome", last: t0 }), fresh, t0 + 7 * D)), `proof@${6 * 24}h`);
  assert.equal(send(planNext(row({ sent: ["welcome", "proof"], step: "proof", last: t0 + 7 * D }), fresh, t0 + 7 * D)), `last@${10 * 24}h`);
  assert.equal(send(planNext(row({ sent: ["welcome", "proof", "last"], step: "last", last: t0 + 10 * D }), used, t0 + 11 * D)), "stop:finished");
  assert.equal(send(planNext(row({ sent: ["welcome"] }), { ...fresh, hasPlan: true }, t0)), "stop:purchased");
  assert.equal(send(planNext(row({ unsub: true }), fresh, t0)), "stop:unsubscribed");
});

// ---------------------------------------------------------------- the free try

test("email-link accounts don't get the free try; they can still buy", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await user(mail("link"));
  const a = await account(token);
  assert.deepEqual(a.trial, { status: "needs_oauth", eligible: false, words: APP_TRIAL.words, words_left: 0, used_at: null });
  const r = await call("POST", "/app/v1/rewrite", token, { text: SHORT });
  assert.equal(r.status, 402);
  assert.match(r.body.error.message, /Free try needs Google or Microsoft sign-in/);
  assert.equal(r.body.error.trial, "needs_oauth");
  assert.equal((await db.getWorkspace(ws.id))!.trial_granted_at, null);
  assert.equal((await db.sql`select count(*)::int n from trial_grants where user_id = ${ws.owner_id}`)[0].n, 0, "the address isn't used up");
});

test("Google sign-in: 300 free words for one rewrite, standard features, a failed fact check costs nothing, then it's used", async (t) => {
  if (!up) return t.skip("database not running");
  const { token, ws } = await user(mail("google"), ["google"]);
  let a = await account(token);
  assert.deepEqual(a.trial, { status: "available", eligible: true, words: 300, words_left: 300, used_at: null });
  assert.equal(a.plan, "none");
  assert.deepEqual(a.allowance, { total: 0, used: 0, left: 0, unlimited: false }, "free-try words are not a plan allowance");
  assert.equal((await call("GET", "/dashboard/v1/workspace", token)).body.trial.status, "available", "the sign-in landing sees it too");

  const long = await call("POST", "/app/v1/rewrite", token, { text: LONG });
  assert.equal(long.status, 402);
  assert.equal(long.body.error.message, "Your free try covers up to 300 words. Choose a plan to rewrite longer drafts.");
  assert.equal((await call("POST", "/app/v1/rewrite", token, { text: SHORT, strength: "deep" })).status, 403, "no Deep, like Basic");
  assert.equal((await call("POST", "/app/v1/detect", token, { text: LONG })).status, 402, "no Detect-only checks");
  assert.equal((await call("POST", "/app/v1/voices", token, { name: "Me", samples: [LONG, LONG, LONG, LONG] })).status, 403, "no voice profiles");

  const first = await call("POST", "/app/v1/rewrite", token, { text: SHORT, platform: "linkedin" });
  assert.equal(first.status, 202, JSON.stringify(first.body));
  const job = (await db.getJob(ws.id, Job.parse(first.body).id))!;
  assert.deepEqual([job.trial, job.product, Number(job.credits_reserved), job.priority], [true, "app", SHORT_WORDS, 2]);
  assert.equal((await account(token)).trial!.words_left, 300 - SHORT_WORDS, "held while it runs");
  const twice = await call("POST", "/app/v1/rewrite", token, { text: SHORT });
  assert.equal(twice.status, 429, "one free rewrite at a time");

  await settleLive(job.id, 0, "failed");
  a = await account(token);
  assert.deepEqual([a.trial!.status, a.trial!.words_left], ["available", 300], "a strict fact-check failure is not charged");

  const second = await call("POST", "/app/v1/rewrite", token, { text: SHORT });
  assert.equal(second.status, 202);
  await settleLive(Job.parse(second.body).id, SHORT_WORDS);
  a = await account(token);
  assert.equal(a.trial!.status, "used");
  assert.equal(a.trial!.words_left, 0);
  assert.ok(a.trial!.used_at);
  assert.equal((await db.appAllowance(ws.id)).left, 0, "the rest of the try expired");
  const after = await call("POST", "/app/v1/rewrite", token, { text: SHORT });
  assert.equal(after.status, 402);
  assert.match(after.body.error.message, /web app plan/);
  // Test-mode (sandbox) runs never touch the try.
  assert.equal((await call("POST", "/app/v1/rewrite", token, { text: SHORT }, { "x-env": "test" })).status, 202);
});

test("one free try per email address, ever: a deleted and recreated account doesn't get another", async (t) => {
  if (!up) return t.skip("database not running");
  const tag = randomUUID().slice(0, 8);
  const first = await user(`trialsuite.${tag}+a@gmail.com`, ["azure"]);
  assert.equal((await account(first.token)).trial!.status, "available");
  await deleteUser(first.id);
  const [kept] = await db.sql<{ user_id: string | null }[]>`select user_id from trial_grants where email_hash = ${emailHash(`trialsuite${tag}@gmail.com`)}`;
  assert.ok(kept, "the hashed address outlives the account");
  assert.equal(kept.user_id, null, "and no longer points at anyone");
  const again = await user(`trialsuite${tag}@googlemail.com`, ["google"]);
  assert.equal((await account(again.token)).trial!.status, "email_used");
  assert.equal((await call("POST", "/app/v1/rewrite", again.token, { text: SHORT })).status, 402);
});

test("buying any plan ends the try (its words expire) and stops the follow-up emails", async (t) => {
  if (!up) return t.skip("database not running");
  const app = await user(mail("buyapp"), ["google"]);
  assert.equal((await account(app.token)).trial!.status, "available");
  await db.sql`insert into email_lifecycle (user_id, workspace_id, marketing_opt_in, next_send_at) values (${app.id}, ${app.ws.id}, true, now() + interval '1 day')`;
  assert.equal(await handleStripeEvent({ id: "evt_" + randomUUID(), type: "checkout.session.completed", data: { object: { payment_status: "paid", subscription: "sub_t_" + randomUUID(), metadata: { workspace_id: app.ws.id, kind: "plan", plan: "app-basic", billing: "monthly", product: "app" } } } }), "app plan app-basic monthly");
  const a = await account(app.token);
  assert.equal(a.trial!.status, "ended");
  assert.deepEqual(a.allowance, { total: 5_000, used: 0, left: 5_000, unlimited: false }, "exactly the plan's words, no free-try words on top");
  const [life] = await db.sql<{ stop_reason: string; next_send_at: Date | null }[]>`select stop_reason, next_send_at from email_lifecycle where user_id = ${app.id}`;
  assert.deepEqual([life.stop_reason, life.next_send_at], ["purchased", null]);

  const apiBuyer = await user(mail("buyapi"), ["google"]);
  assert.equal((await account(apiBuyer.token)).trial!.status, "available");
  await handleStripeEvent({ id: "evt_" + randomUUID(), type: "checkout.session.completed", data: { object: { payment_status: "paid", subscription: "sub_t_" + randomUUID(), metadata: { workspace_id: apiBuyer.ws.id, kind: "plan", plan: "api-basic", billing: "monthly" } } } });
  assert.equal((await account(apiBuyer.token)).trial!.status, "ended", "an API plan ends it too");
  assert.equal((await db.appAllowance(apiBuyer.ws.id)).left, 0);
});

// ---------------------------------------------------------------- follow-up emails

test("internal routes need the shared secret", async (t) => {
  if (!up) return t.skip("database not running");
  assert.equal((await internal("claim", {}, "wrong_secret_wrong_secret_wrong_secret_00")).status, 401);
  assert.equal((await call("POST", "/internal/v1/lifecycle/claim", null, {})).status, 401);
  const saved = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "";
  try { assert.equal((await internal("claim", {})).status, 503, "off until CRON_SECRET is set"); } finally { process.env.CRON_SECRET = saved; }
});

test("first sign-in: consent recorded, welcome claimed once, then scheduled; ack is claim-bound", async (t) => {
  if (!up) return t.skip("database not running");
  const u = await user(mail("start"), ["google"], { name: "Ada Lovelace" });
  const s = await internal("start", { access_token: u.token, country: "US", consent_required: false, marketing: null, source: null });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.started, true);
  assert.equal(s.body.trial.status, "available");
  const e = s.body.email;
  assert.deepEqual([e.step, e.first_name, e.trial.words_left, e.idempotency_key], ["welcome", "Ada", 300, `lifecycle-${u.id}-welcome`]);
  assert.equal(verifyUnsubscribeToken(e.unsubscribe_token), u.id);
  let [row] = await db.sql`select * from email_lifecycle where user_id = ${u.id}`;
  assert.deepEqual([row.marketing_opt_in, row.consent_source, row.consent_required, row.signup_country], [true, "default_notice", false, "US"]);

  // A second sign-in (or a racing cron run) can't claim the same welcome.
  const again = await internal("start", { access_token: u.token, country: "US", consent_required: false, marketing: null, source: null });
  assert.deepEqual([again.body.started, again.body.email], [false, null]);
  assert.deepEqual((await internal("claim", { limit: 100 })).body.data.filter((x: { user_id: string }) => x.user_id === u.id), []);

  assert.equal((await internal("ack", { results: [{ user_id: u.id, claim_token: randomUUID(), step: "welcome", ok: true }] })).body.recorded, 0, "a stale claim records nothing");
  assert.equal((await internal("ack", { results: [{ user_id: u.id, claim_token: e.claim_token, step: "welcome", ok: true }] })).body.recorded, 1);
  [row] = await db.sql`select * from email_lifecycle where user_id = ${u.id}`;
  assert.deepEqual([row.step, row.sent_steps, row.claim_token], ["welcome", ["welcome"], null]);
  const due = new Date(row.next_send_at).getTime() - new Date(row.created_at).getTime();
  assert.ok(Math.abs(due - 24 * 3_600_000) < 60_000, "the nudge is scheduled a day after sign-up");
});

test("EU sign-up without the tick: welcome only; with the tick: opted in; unsubscribe stops everything", async (t) => {
  if (!up) return t.skip("database not running");
  const eu = await user(mail("eu"), ["google"]);
  const s = await internal("start", { access_token: eu.token, country: "DE", consent_required: true, marketing: null, source: null });
  assert.equal(s.body.email.step, "welcome");
  await internal("ack", { results: [{ user_id: eu.id, claim_token: s.body.email.claim_token, step: "welcome", ok: true }] });
  let [row] = await db.sql`select * from email_lifecycle where user_id = ${eu.id}`;
  assert.deepEqual([row.marketing_opt_in, row.consent_source, row.next_send_at], [false, null, null], "nothing after the welcome without consent");

  const ticked = await user(mail("eutick"), ["azure"]);
  await internal("start", { access_token: ticked.token, country: "FR", consent_required: true, marketing: true, source: "signup_checkbox" });
  [row] = await db.sql`select * from email_lifecycle where user_id = ${ticked.id}`;
  assert.deepEqual([row.marketing_opt_in, row.consent_source], [true, "signup_checkbox"]);
  assert.ok(row.consent_at);

  const off = await internal("unsubscribe", { token: unsubscribeToken(ticked.id) });
  assert.equal(off.body.ok, true);
  [row] = await db.sql`select * from email_lifecycle where user_id = ${ticked.id}`;
  assert.deepEqual([row.marketing_opt_in, row.stop_reason, row.next_send_at], [false, "unsubscribed", null]);
  assert.ok(row.unsubscribed_at);
  assert.equal((await internal("unsubscribe", { token: "nope" })).body.ok, false);
  // Opting in again after unsubscribing needs more than a sign-in with the box ticked: nothing restarts.
  await internal("start", { access_token: ticked.token, country: "FR", consent_required: true, marketing: true, source: "signup_checkbox" });
  [row] = await db.sql`select marketing_opt_in from email_lifecycle where user_id = ${ticked.id}`;
  assert.equal(row.marketing_opt_in, false);
});

test("older accounts signing in again get no sequence", async (t) => {
  if (!up) return t.skip("database not running");
  const old = await user(mail("old"), ["google"], { createdAgoHours: 72 });
  const s = await internal("start", { access_token: old.token, country: "US", consent_required: false, marketing: null, source: null });
  assert.deepEqual([s.body.started, s.body.email], [false, null]);
  assert.equal((await db.sql`select count(*)::int n from email_lifecycle where user_id = ${old.id}`)[0].n, 0);
});

test("the cron claim: due rows once each (SKIP LOCKED), re-checked; trial done an hour after the free rewrite; failures back off", async (t) => {
  if (!up) return t.skip("database not running");
  const u = await user(mail("cron"), ["google"]);
  const s = await internal("start", { access_token: u.token, country: "US", consent_required: false, marketing: null, source: null });
  await internal("ack", { results: [{ user_id: u.id, claim_token: s.body.email.claim_token, step: "welcome", ok: true }] });
  // Free rewrite charged two hours ago; the welcome went out seven hours ago (T3 waits 6 hours after another email).
  await db.sql`update workspaces set trial_used_at = now() - interval '2 hours', trial_ended_at = now() - interval '2 hours' where id = ${u.ws.id}`;
  await db.sql`update email_lifecycle set created_at = now() - interval '8 hours', last_sent_at = now() - interval '7 hours', next_send_at = now() - interval '1 minute' where user_id = ${u.id}`;

  const [a, b] = await Promise.all([internal("claim", { limit: 100 }), internal("claim", { limit: 100 })]);
  const mine = [...a.body.data, ...b.body.data].filter((x: { user_id: string }) => x.user_id === u.id);
  assert.equal(mine.length, 1, "two concurrent cron runs never take the same row");
  assert.equal(mine[0].step, "trial_done");
  assert.equal(mine[0].trial.status, "used");
  assert.ok(!JSON.stringify(mine[0]).includes("support team"), "no customer text in a payload");

  await internal("ack", { results: [{ user_id: u.id, claim_token: mine[0].claim_token, step: "trial_done", ok: false, error: "Resend 500" }] });
  let [row] = await db.sql`select * from email_lifecycle where user_id = ${u.id}`;
  assert.deepEqual([row.attempts, row.last_error, row.claim_token], [1, "Resend 500", null]);
  assert.ok(new Date(row.next_send_at).getTime() > Date.now() + 25 * 60_000, "retried after a back-off");

  await db.sql`update email_lifecycle set next_send_at = now() - interval '1 minute' where user_id = ${u.id}`;
  const retry = (await internal("claim", { limit: 100 })).body.data.find((x: { user_id: string }) => x.user_id === u.id);
  assert.equal(retry.step, "trial_done");
  await internal("ack", { results: [{ user_id: u.id, claim_token: retry.claim_token, step: "trial_done", ok: true }] });
  [row] = await db.sql`select * from email_lifecycle where user_id = ${u.id}`;
  assert.deepEqual(row.sent_steps, ["welcome", "trial_done"]);
  assert.ok(new Date(row.next_send_at).getTime() >= Date.now() + 47 * 3_600_000, "the next email waits two days after T3");
});
