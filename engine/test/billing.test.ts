import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import type { AddressInfo } from "node:net";
import { PLANS } from "contract";
import * as db from "../src/db.ts";
import { formEncode, stripe, verifyStripeSignature, handleStripeEvent, checkoutForPlan, billClosedOverage, planForPrice, plansAvailable, priceEnvName } from "../src/billing.ts";
import { createApi } from "../src/api/server.ts";
import { givePlan, newUser, spendTo, deleteUser } from "./helpers.ts";

let up = false;
const users: string[] = [];
const PRICES: Record<string, string> = {};
before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  process.env.STRIPE_SECRET_KEY = "sk_test_unit"; process.env.STRIPE_WEBHOOK_SECRET = "whsec_unit";
  for (const plan of ["api-basic", "api-pro", "api-ultra"] as const) for (const billing of ["monthly", "annual"] as const) {
    PRICES[`${plan}:${billing}`] = `price_${plan}_${billing}`;
    process.env[priceEnvName(plan, billing)] = PRICES[`${plan}:${billing}`];
  }
});
after(async () => { if (up) { for (const u of users) await deleteUser(u); await db.sql.end({ timeout: 5 }); } });

async function workspace(prefix: string) {
  const uid = await newUser(prefix);
  users.push(uid);
  return db.ensureWorkspace(uid);
}
const evt = (type: string, object: Record<string, unknown>) => ({ id: "evt_" + randomUUID(), type, data: { object } });
/** A fake Stripe that records every call. */
function fakeStripe() {
  const calls: { url: string; method: string; body: string; idem: string | null }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url, method: String(init.method), body: decodeURIComponent(String(init.body ?? "")), idem: headers["idempotency-key"] ?? null });
    const path = url.replace("https://api.stripe.com/v1", "");
    const id = path.startsWith("/customers") ? "cus_unit" : path.startsWith("/subscriptions") ? "sub_unit" : path.startsWith("/invoiceitems") ? "ii_unit" : path.startsWith("/invoices") ? "in_unit" : "cs_unit";
    return new Response(JSON.stringify({ id, url: "https://checkout.stripe.test/" + id, default_payment_method: path.startsWith("/subscriptions") ? "pm_unit" : undefined }), { status: 200 });
  }) as typeof fetch;
  return { calls, fetchFn };
}

test("form encoding matches Stripe's nested format", () => {
  const s = formEncode({ mode: "subscription", line_items: [{ quantity: 1, price: "price_x" }], metadata: { kind: "plan" } });
  assert.equal(decodeURIComponent(s), "mode=subscription&line_items[0][quantity]=1&line_items[0][price]=price_x&metadata[kind]=plan");
});

test("Stripe signatures: valid, tampered, stale, rotated", () => {
  const raw = '{"id":"evt_1"}', t = 1_800_000_000;
  const v1 = createHmac("sha256", "whsec_a").update(`${t}.${raw}`).digest("hex");
  assert.ok(verifyStripeSignature(raw, `t=${t},v1=${v1}`, "whsec_a", 300, t));
  assert.ok(!verifyStripeSignature(raw + " ", `t=${t},v1=${v1}`, "whsec_a", 300, t));
  assert.ok(!verifyStripeSignature(raw, `t=${t},v1=${v1}`, "whsec_a", 300, t + 400));
  assert.ok(verifyStripeSignature(raw, `t=${t},v1=deadbeef,v1=${v1}`, "whsec_a", 300, t));
  assert.ok(!verifyStripeSignature(raw, "", "whsec_a"));
});

test("Stripe errors omit provider secrets and network exceptions; redirects are refused", async () => {
  const payload = "PRIVATE_PROVIDER_FIELD";
  await assert.rejects(stripe("/customers", undefined, (async (_url, opts) => {
    assert.equal(opts?.redirect, "error");
    return Response.json({ error: { message: payload } }, { status: 403 });
  }) as typeof fetch), error => error instanceof Error && /HTTP 403/.test(error.message) && !error.message.includes(payload));
  await assert.rejects(stripe("/customers", undefined, (async () => { throw new Error(payload); }) as typeof fetch), error => error instanceof Error && /timed out/.test(error.message) && !error.message.includes(payload));
});

test("six prices: 3 API plans × monthly/annual, mapped both ways", (t) => {
  if (!up) return t.skip("database not running");
  assert.deepEqual(planForPrice("price_api-pro_annual"), { plan: "api-pro", billing: "annual" });
  assert.equal(planForPrice("price_unknown"), null);
  const offers = plansAvailable();
  assert.equal(offers.length, 6);
  assert.deepEqual(offers.find((o) => o.plan === "api-basic" && o.billing === "annual"), { plan: "api-basic", billing: "annual", name: "Basic API", words: 200_000, usd: 890, usd_per_month: 74.17 });
  assert.equal(offers.find((o) => o.plan === "api-ultra" && o.billing === "monthly")!.usd, 389);
});

test("checkout: subscription for the chosen plan and billing period (mocked Stripe)", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("billing-checkout");
  const { calls, fetchFn } = fakeStripe();
  const s = await checkoutForPlan(ws, "a@example.test", "api-pro", "annual", fetchFn);
  assert.equal(s.url, "https://checkout.stripe.test/cs_unit");
  const body = calls.at(-1)!.body;
  assert.match(body, /mode=subscription/);
  assert.match(body, /payment_method_types\[0\]=card/, "instant card payments match the webhook events we handle");
  assert.match(body, /line_items\[0\]\[price\]=price_api-pro_annual/);
  assert.match(body, /metadata\[plan\]=api-pro/);
  assert.match(body, /metadata\[billing\]=annual/);
  await checkoutForPlan((await db.getWorkspace(ws.id))!, null, "api-basic", "monthly", fetchFn);
  assert.match(calls.at(-1)!.body, /line_items\[0\]\[price\]=price_api-basic_monthly/);
  assert.equal(calls.filter((c) => c.url.endsWith("/customers")).length, 1, "customer created once and reused");
  assert.equal(calls.find(c => c.url.endsWith("/customers"))!.idem, `intactvoice:customer:${ws.id}`, "concurrent first checkouts share the provider customer idempotency key");
  const saved = process.env.STRIPE_PRICE_API_ULTRA_MONTHLY;
  delete process.env.STRIPE_PRICE_API_ULTRA_MONTHLY;
  try { await assert.rejects(checkoutForPlan(ws, null, "api-ultra", "monthly", fetchFn), /STRIPE_PRICE_API_ULTRA_MONTHLY/); }
  finally { process.env.STRIPE_PRICE_API_ULTRA_MONTHLY = saved; }
});

test("webhooks: purchase, duplicate, monthly renewal, upgrade, cancel", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("billing-hooks");
  await db.sql`update workspaces set stripe_customer_id = ${"cus_" + ws.id} where id = ${ws.id}`;
  const buy = evt("checkout.session.completed", { id: "cs_1", payment_status: "paid", subscription: "sub_hooks", metadata: { workspace_id: ws.id, kind: "plan", plan: "api-basic", billing: "monthly" } });
  assert.equal(await handleStripeEvent(buy), "plan api-basic monthly");
  assert.equal(await handleStripeEvent(buy), "duplicate");
  let w = (await db.getWorkspace(ws.id))!;
  assert.equal(w.plan, "api-basic");
  assert.equal(w.billing_interval, "monthly");
  assert.equal(w.subscription_status, "active");
  assert.equal((await db.balance(ws.id)).plan_words, 200_000);
  assert.equal(await handleStripeEvent(evt("checkout.session.completed", { id: "cs_2", payment_status: "unpaid", metadata: { workspace_id: ws.id, kind: "plan", plan: "api-pro" } })), "unpaid");
  assert.equal(await handleStripeEvent(evt("checkout.session.completed", { id: "cs_3", payment_status: "paid", metadata: { workspace_id: ws.id, kind: "topup", credits: "100000" } })), "ignored", "top-ups no longer exist");

  await spendTo(ws.id, 50_000);
  const periodBefore = w.period_started_at;
  assert.equal(await handleStripeEvent(evt("invoice.paid", { customer: "cus_" + ws.id, billing_reason: "subscription_cycle", lines: { data: [{ period: { end: 1_900_000_000 } }] } })), "refill api-basic");
  w = (await db.getWorkspace(ws.id))!;
  assert.equal((await db.balance(ws.id)).plan_words, 200_000, "leftover expired, allowance granted again");
  assert.ok(w.period_started_at.getTime() > periodBefore.getTime(), "a new allowance (and overage) period started");
  assert.equal(await handleStripeEvent(evt("invoice.paid", { customer: "cus_" + ws.id, billing_reason: "subscription_create" })), "ignored");

  // Upgrade in the portal: the plan changes and the difference in words is added for the rest of the period.
  await spendTo(ws.id, 150_000);
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: "sub_hooks", customer: "cus_" + ws.id, status: "active", items: { data: [{ price: { id: "price_api-pro_monthly" } }] } })), "plan api-pro monthly");
  assert.equal((await db.balance(ws.id)).plan_words, 150_000 + 400_000);
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: "sub_hooks", customer: "cus_" + ws.id, status: "active", items: { data: [{ price: { id: "price_api-pro_monthly" } }] } })), "unchanged");
  // Downgrade: plan changes now, no words removed until the next reset.
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: "sub_hooks", customer: "cus_" + ws.id, status: "active", items: { data: [{ price: { id: "price_api-basic_annual" } }] } })), "plan api-basic annual");
  assert.equal((await db.balance(ws.id)).plan_words, 550_000);
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: "sub_hooks", customer: "cus_" + ws.id, status: "past_due", items: { data: [{ price: { id: "price_api-basic_annual" } }] } })), "status past_due");
  assert.equal((await db.getWorkspace(ws.id))!.subscription_status, "past_due");
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: "sub_other", customer: "cus_" + ws.id, status: "active", items: { data: [{ price: { id: "price_api-ultra_annual" } }] } })), "ignored", "another subscription can't change this workspace");

  await db.sql`update workspaces set overage_enabled = true where id = ${ws.id}`;
  assert.equal(await handleStripeEvent(evt("customer.subscription.deleted", { id: "sub_hooks", customer: "cus_" + ws.id, metadata: { workspace_id: ws.id } })), "plan none");
  w = (await db.getWorkspace(ws.id))!;
  assert.equal(w.plan, "none");
  assert.equal(w.billing_interval, null);
  assert.equal(w.overage_enabled, false, "pay as you go switches off with the plan");
  assert.equal((await db.balance(ws.id)).plan_words, 0, "no plan, no words");
});

test("annual plans reset the allowance monthly from the engine's timer, only while active", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await givePlan((await workspace("billing-annual")).id, "api-ultra", "annual", { subscription: "sub_annual_" + randomUUID() });
  assert.equal(await handleStripeEvent(evt("invoice.paid", { customer: null, billing_reason: "subscription_cycle", metadata: { workspace_id: ws.id } })), "ignored", "yearly invoice doesn't reset words");
  await spendTo(ws.id, 10_000);
  await db.sql`update workspaces set plan_renews_at = now() - interval '1 day' where id = ${ws.id}`;
  await db.refillDuePlans();
  assert.equal((await db.balance(ws.id)).plan_words, 1_000_000);
  const renews = (await db.getWorkspace(ws.id))!.plan_renews_at.getTime();
  assert.ok(renews > Date.now() + 25 * 86_400_000, "next reset a month later");
  // past_due: no reset until Stripe says the subscription is active again
  await spendTo(ws.id, 10_000);
  await db.sql`update workspaces set plan_renews_at = now() - interval '1 day', subscription_status = 'past_due' where id = ${ws.id}`;
  await db.refillDuePlans();
  assert.equal((await db.balance(ws.id)).plan_words, 10_000);
});

test("pay as you go: off = hard stop; on = per started 1,000 words, within the monthly cap", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await givePlan((await workspace("billing-overage")).id, "api-basic", "monthly", { subscription: "sub_ov_" + randomUUID() });
  await spendTo(ws.id, 1_000);
  assert.equal(await db.reserveCredits(ws.id, 1_500, "job_ov_off"), false, "overage off: refused, nothing held");
  assert.equal((await db.balance(ws.id)).plan_words, 1_000);
  await db.updateWorkspace(ws.id, { overage_enabled: true, overage_cap_usd: 50 });
  // 1,000 plan words + 500 over -> one started 1,000 = $0.55
  assert.equal(await db.reserveCredits(ws.id, 1_500, "job_ov_a"), true);
  assert.equal((await db.balance(ws.id)).plan_words, 0);
  let [c] = await db.sql`select words, amount_cents, state from overage_charges where job_id = 'job_ov_a'`;
  assert.deepEqual({ ...c, words: Number(c.words) }, { words: 500, amount_cents: 55, state: "reserved" });
  await db.settleCredits(ws.id, "job_ov_a", 1_500);
  [c] = await db.sql`select words, amount_cents, state from overage_charges where job_id = 'job_ov_a'`;
  assert.equal(c.state, "charged");
  // 2,001 words over -> 3 started thousands = $1.65; a failed job releases its overage
  assert.equal(await db.reserveCredits(ws.id, 2_001, "job_ov_b"), true);
  assert.equal((await db.sql`select amount_cents from overage_charges where job_id = 'job_ov_b'`)[0].amount_cents, 165);
  await db.settleCredits(ws.id, "job_ov_b", 0);
  assert.equal((await db.sql`select state from overage_charges where job_id = 'job_ov_b'`)[0].state, "released");
  await db.settleCredits(ws.id, "job_ov_b", 0); // settling twice changes nothing
  assert.deepEqual(await db.overageThisPeriod(ws.id), { words: 500, cents: 55 });
  // cap: $50 = 5,000 cents. $0.55 is used; 89 more started thousands ($48.95) make $49.50; one more would be $50.05.
  assert.equal(await db.reserveCredits(ws.id, 89_000, "job_ov_c"), true);
  assert.deepEqual(await db.overageThisPeriod(ws.id), { words: 89_500, cents: 4_950 }, "running jobs count against the cap");
  assert.equal(await db.reserveCredits(ws.id, 1, "job_ov_d"), false, "the cap would be passed: hard stop");
  assert.equal((await db.sql`select count(*)::int n from overage_charges where job_id = 'job_ov_d'`)[0].n, 0, "nothing held");
  // A higher cap lets it through; turning overage off stops the next request at once.
  await db.updateWorkspace(ws.id, { overage_cap_usd: 100 });
  assert.equal(await db.reserveCredits(ws.id, 1, "job_ov_e"), true);
  await db.updateWorkspace(ws.id, { overage_enabled: false });
  assert.equal(await db.reserveCredits(ws.id, 1, "job_ov_f"), false);
  // A plan is required for pay as you go (database constraint).
  const none = await workspace("billing-overage-none");
  await assert.rejects(db.updateWorkspace(none.id, { overage_enabled: true }), /workspaces_overage_needs_plan/);
});

test("overage is billed in arrears once the period closes: one invoice, idempotent (mocked Stripe)", async (t) => {
  if (!up) return t.skip("database not running");
  const sub = "sub_bill_" + randomUUID();
  const ws = await givePlan((await workspace("billing-arrears")).id, "api-pro", "monthly", { subscription: sub, overage: true, capUsd: 250 });
  await db.sql`update workspaces set stripe_customer_id = ${"cus_" + ws.id} where id = ${ws.id}`;
  await spendTo(ws.id, 0);
  for (const [job, words] of [["job_arr_1", 1_200], ["job_arr_2", 300]] as const) { assert.equal(await db.reserveCredits(ws.id, words, job), true); await db.settleCredits(ws.id, job, words); }
  const { calls, fetchFn } = fakeStripe();
  assert.equal(await billClosedOverage(fetchFn), 0, "the period is still open: nothing billed yet");
  assert.equal(calls.length, 0);
  // Monthly reset closes the period (invoice.paid for monthly plans; the timer for annual ones).
  await db.sql`select public.refill_plan(${ws.id}::uuid, ${PLANS["api-pro"].words}::bigint)`;
  assert.deepEqual(await db.overageThisPeriod(ws.id), { words: 0, cents: 0 }, "a new period starts at zero");
  assert.equal(await billClosedOverage(fetchFn), 1);
  const paths = calls.map((c) => `${c.method} ${c.url.replace("https://api.stripe.com/v1", "")}`);
  assert.deepEqual(paths, [`GET /subscriptions/${sub}`, "POST /invoices", "POST /invoiceitems", "POST /invoices/in_unit/finalize"]);
  assert.match(calls[1].body, /pending_invoice_items_behavior=exclude/);
  assert.match(calls[1].body, /default_payment_method=pm_unit/);
  assert.match(calls[2].body, /invoice=in_unit/);
  assert.match(calls[2].body, /amount=165/, "2 started thousands + 1 = 3 × $0.55");
  assert.match(calls[2].body, /currency=usd/);
  assert.match(calls[2].body, /1,500 words/);
  assert.match(calls[3].body, /auto_advance=true/);
  assert.ok(calls.slice(1).every((c) => c.idem && /^overage-/.test(c.idem)), "every write carries an idempotency key");
  const rows = await db.sql`select invoiced_at, stripe_invoice_id from overage_charges where job_id in ('job_arr_1', 'job_arr_2')`;
  assert.ok(rows.every((r) => r.invoiced_at && r.stripe_invoice_id === "in_unit"));
  assert.equal(await billClosedOverage(fetchFn), 0, "billed once");
  assert.equal(calls.length, 4);
});

test("webhook endpoint rejects unsigned calls and applies signed ones", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("billing-endpoint");
  const api = createApi().listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const raw = JSON.stringify({ id: "evt_" + randomUUID(), type: "checkout.session.completed", data: { object: { id: "cs_9", payment_status: "paid", subscription: "sub_ep", metadata: { workspace_id: ws.id, kind: "plan", plan: "api-ultra", billing: "annual" } } } });
  const bad = await fetch(base + "/webhooks/stripe", { method: "POST", body: raw, headers: { "stripe-signature": "t=1,v1=00" } });
  assert.equal(bad.status, 400);
  const t0 = Math.floor(Date.now() / 1000);
  const sig = `t=${t0},v1=${createHmac("sha256", "whsec_unit").update(`${t0}.${raw}`).digest("hex")}`;
  const ok = await fetch(base + "/webhooks/stripe", { method: "POST", body: raw, headers: { "stripe-signature": sig } });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).result, "plan api-ultra annual");
  assert.equal((await db.balance(ws.id)).plan_words, 1_000_000);
  api.close();
});

test("concurrent payment deliveries apply once", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("billing-concurrent");
  const e = evt("checkout.session.completed", { id: "cs_" + randomUUID(), payment_status: "paid", subscription: "sub_c", metadata: { workspace_id: ws.id, kind: "plan", plan: "api-basic", billing: "monthly" } });
  const results = await Promise.all([handleStripeEvent(e), handleStripeEvent(e)]);
  assert.deepEqual(results.sort(), ["duplicate", "plan api-basic monthly"]);
  assert.equal((await db.balance(ws.id)).plan_words, 200_000);
  assert.equal((await db.sql`select count(*)::int n from credit_ledger where workspace_id = ${ws.id} and kind = 'grant'`)[0].n, 1);
});

test("a failed payment update rolls back its receipt and plan change", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("billing-rollback");
  const before = await db.balance(ws.id);
  const e = evt("checkout.session.completed", { id: "cs_" + randomUUID(), payment_status: "paid", subscription: "sub_rollback", metadata: { workspace_id: ws.id, kind: "plan", plan: "api-pro", billing: "annual" } });
  const tx = await db.sql.reserve();
  try {
    await tx`create function public.test_reject_refill() returns trigger language plpgsql as $$ begin raise exception 'test refill failure'; end $$`;
    await tx`create trigger test_reject_refill before insert on public.credit_ledger for each row when (new.workspace_id = ${tx.unsafe("'" + ws.id + "'")}::uuid and new.kind = 'grant') execute function public.test_reject_refill()`;
    await assert.rejects(handleStripeEvent(e), /test refill failure/);
    assert.equal((await db.getWorkspace(ws.id))!.plan, "none");
    assert.deepEqual(await db.balance(ws.id), before);
    assert.equal((await db.sql`select id from stripe_events where id = ${e.id}`).length, 0);
  } finally {
    await tx`drop trigger if exists test_reject_refill on public.credit_ledger`;
    await tx`drop function if exists public.test_reject_refill()`;
    tx.release();
  }
  assert.equal(await handleStripeEvent(e), "plan api-pro annual", "Stripe retry applies after recovery");
});

test("limits cannot be bypassed: hard limit fixed on, settlement retries do not mint words, no prepaid", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await givePlan((await workspace("billing-limits")).id, "api-basic");
  await assert.rejects(db.updateWorkspace(ws.id, { hard_limit: false }), /workspaces_prepaid_only/);
  const before = await db.balance(ws.id);
  assert.equal(await db.reserveCredits(ws.id, before.plan_words + 1, "job_exhausted"), false);
  const job = "job_" + randomUUID();
  assert.equal(await db.reserveCredits(ws.id, 100, job), true);
  assert.equal(await db.reserveCredits(ws.id, 100, job), true);
  await Promise.all([db.settleCredits(ws.id, job, 80), db.settleCredits(ws.id, job, 80)]);
  assert.equal((await db.balance(ws.id)).plan_words, before.plan_words - 80);
  assert.equal((await db.sql`select id from credit_ledger where workspace_id = ${ws.id} and job_id = ${job} and kind = 'release'`).length, 1);
  await assert.rejects(db.sql`insert into credit_ledger (workspace_id, bucket, kind, credits) values (${ws.id}, 'prepaid', 'topup', 100000)`, /credit_ledger_plan_only/);
  await assert.rejects(db.sql`select public.topup_credits(${ws.id}::uuid, 100000::bigint, 'x')`, /does not exist/);
});

test("overage settings: a plan is required and caps come from the offered list", async (t) => {
  if (!up) return t.skip("database not running");
  // The HTTP dashboard routes need a Supabase session; the rules they rely on hold at the data layer too:
  // overage on a workspace without a plan, or with a cap outside the offered options, is refused by the database.
  const ws = await workspace("billing-dash");
  await assert.rejects(db.updateWorkspace(ws.id, { overage_enabled: true }), /workspaces_overage_needs_plan/);
  await assert.rejects(db.updateWorkspace(ws.id, { overage_cap_usd: 75 }), /overage_cap_usd/);
});
