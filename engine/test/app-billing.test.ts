/**
 * Billing for web app plans, next to API plans on the same workspace (mocked Stripe, signed-event handler called
 * directly). Skips itself when the database is not reachable.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { APP_PLANS } from "contract";
import * as db from "../src/db.ts";
import { STRIPE_APP_PRICE_VARS, validateProductionEnv } from "../src/config.ts";
import { billClosedOverage, checkoutForPlan, eventProduct, handleStripeEvent, planForPrice, plansAvailable, portal, priceEnvName } from "../src/billing.ts";
import { deleteUser, giveAppPlan, givePlan, newUser, spendAppTo } from "./helpers.ts";

let up = false;
const users: string[] = [];
before(async () => {
  try { await db.sql`select 1`; up = true; } catch { return; }
  process.env.STRIPE_SECRET_KEY = "sk_test_unit"; process.env.STRIPE_WEBHOOK_SECRET = "whsec_unit";
  for (const plan of ["api-basic", "api-pro", "api-ultra", "app-basic", "app-pro", "app-ultra", "app-unlimited"] as const)
    for (const billing of ["monthly", "annual"] as const) process.env[priceEnvName(plan, billing)] = `price_${plan}_${billing}`;
});
after(async () => { if (up) { for (const u of users) await deleteUser(u); await db.sql.end({ timeout: 5 }); } });

async function workspace(prefix: string) {
  const uid = await newUser(prefix);
  users.push(uid);
  return db.ensureWorkspace(uid);
}
const evt = (type: string, object: Record<string, unknown>) => ({ id: "evt_" + randomUUID(), type, data: { object } });
function fakeStripe() {
  const calls: { url: string; method: string; body: string; idem: string | null }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url, method: String(init.method), body: decodeURIComponent(String(init.body ?? "")), idem: headers["idempotency-key"] ?? null });
    const path = url.replace("https://api.stripe.com/v1", "");
    const id = path.startsWith("/customers") ? `cus_appunit_${randomUUID()}` : path.startsWith("/subscriptions") ? "sub_unit" : path.startsWith("/invoiceitems") ? "ii_unit" : path.startsWith("/invoices") ? `in_${calls.length}` : "cs_unit";
    return new Response(JSON.stringify({ id, url: "https://checkout.stripe.test/" + id, default_payment_method: path.startsWith("/subscriptions") ? "pm_unit" : undefined }), { status: 200 });
  }) as typeof fetch;
  return { calls, fetchFn };
}

test("fourteen prices: 3 API + 4 web app plans × monthly/annual; STRIPE_PRICE_APP_* env names", (t) => {
  if (!up) return t.skip("database not running");
  assert.equal(priceEnvName("app-unlimited", "annual"), "STRIPE_PRICE_APP_UNLIMITED_ANNUAL");
  assert.deepEqual(planForPrice("price_app-pro_annual"), { plan: "app-pro", billing: "annual" });
  assert.equal(plansAvailable().length, 14);
  assert.equal(plansAvailable("api").length, 6);
  assert.deepEqual(plansAvailable("app").find((o) => o.plan === "app-pro" && o.billing === "annual"),
    { plan: "app-pro", billing: "annual", name: "Pro", words: 15_000, usd: 189.9, usd_per_month: 15.83, product: "app" });
  assert.equal(plansAvailable("app").find((o) => o.plan === "app-unlimited" && o.billing === "monthly")!.usd, 78.99);
  assert.equal(plansAvailable("app").find((o) => o.plan === "app-basic" && o.billing === "annual")!.usd, 89.9, "annual = 10 months' price");
});

test("web app checkout: its own price, product metadata and the /app/billing return page (mocked Stripe)", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("appbill-checkout");
  const { calls, fetchFn } = fakeStripe();
  await checkoutForPlan(ws, "a@example.test", "app-pro", "annual", fetchFn);
  const body = calls.at(-1)!.body;
  assert.match(body, /line_items\[0\]\[price\]=price_app-pro_annual/);
  assert.match(body, /metadata\[plan\]=app-pro/);
  assert.match(body, /metadata\[product\]=app/);
  assert.match(body, /subscription_data\[metadata\]\[product\]=app/);
  assert.match(body, /success_url=http:\/\/127\.0\.0\.1:3411\/app\?checkout=success/);
  await checkoutForPlan((await db.getWorkspace(ws.id))!, null, "api-basic", "monthly", fetchFn);
  assert.match(calls.at(-1)!.body, /success_url=http:\/\/127\.0\.0\.1:3411\/dashboard\/billing\?checkout=success/);
  assert.doesNotMatch(calls.at(-1)!.body, /metadata\]?\[product\]/, "API checkouts look exactly as before");
  process.env.STRIPE_PORTAL_CONFIGURATION = "bpc_api"; process.env.STRIPE_PORTAL_CONFIGURATION_APP = "bpc_app";
  try {
    await portal((await db.getWorkspace(ws.id))!, null, fetchFn, "app");
    assert.match(calls.at(-1)!.body, /configuration=bpc_app/);
    assert.match(calls.at(-1)!.body, /return_url=http:\/\/127\.0\.0\.1:3411\/app\/billing/);
    await portal((await db.getWorkspace(ws.id))!, null, fetchFn);
    assert.match(calls.at(-1)!.body, /configuration=bpc_api/, "each product's portal only switches between its own prices");
  } finally { delete process.env.STRIPE_PORTAL_CONFIGURATION; delete process.env.STRIPE_PORTAL_CONFIGURATION_APP; }
});

test("one workspace, two subscriptions: each event changes only its own product", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await workspace("appbill-both");
  const cus = "cus_" + ws.id;
  await db.sql`update workspaces set stripe_customer_id = ${cus} where id = ${ws.id}`;
  const subApi = "sub_api_" + randomUUID(), subApp = "sub_app_" + randomUUID();
  assert.equal(await handleStripeEvent(evt("checkout.session.completed", { payment_status: "paid", subscription: subApi, metadata: { workspace_id: ws.id, kind: "plan", plan: "api-basic", billing: "monthly" } })), "plan api-basic monthly");
  assert.equal(await handleStripeEvent(evt("checkout.session.completed", { payment_status: "paid", subscription: subApp, metadata: { workspace_id: ws.id, kind: "plan", plan: "app-pro", billing: "monthly", product: "app" } })), "app plan app-pro monthly");
  let w = (await db.getWorkspace(ws.id))!;
  assert.deepEqual([w.plan, w.stripe_subscription_id, w.app_plan, w.app_stripe_subscription_id, w.app_subscription_status], ["api-basic", subApi, "app-pro", subApp, "active"]);
  assert.equal((await db.balance(ws.id)).plan_words, 200_000);
  assert.deepEqual(await db.appAllowance(ws.id), { total: 15_000, left: 15_000, used: 0 });

  // Renewals: routed by the invoice's subscription.
  await spendAppTo(ws.id, 1_000);
  assert.equal(await handleStripeEvent(evt("invoice.paid", { customer: cus, subscription: subApp, billing_reason: "subscription_cycle", lines: { data: [{ period: { end: 1_900_000_000 } }] } })), "app refill app-pro");
  assert.equal((await db.appAllowance(ws.id)).left, 15_000);
  assert.equal((await db.getWorkspace(ws.id))!.app_plan_renews_at.getTime(), 1_900_000_000_000);
  assert.equal(await handleStripeEvent(evt("invoice.paid", { customer: cus, parent: { subscription_details: { subscription: subApi } }, billing_reason: "subscription_cycle" })), "refill api-basic", "newer invoice shape");
  assert.equal((await db.appAllowance(ws.id)).left, 15_000, "API renewal leaves the web app allowance alone");

  // Upgrade in the portal adds the difference now; another subscription can't change it.
  await spendAppTo(ws.id, 5_000);
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: subApp, customer: cus, status: "active", items: { data: [{ price: { id: "price_app-ultra_monthly" } }] } })), "app plan app-ultra monthly");
  assert.equal((await db.appAllowance(ws.id)).left, 5_000 + 15_000);
  assert.equal((await db.getWorkspace(ws.id))!.plan, "api-basic");
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: subApi, customer: cus, status: "active", items: { data: [{ price: { id: "price_api-pro_monthly" } }] } })), "plan api-pro monthly");
  assert.equal((await db.getWorkspace(ws.id))!.app_plan, "app-ultra", "an API change leaves the web app plan alone");
  await db.updateWorkspace(ws.id, { app_overage_enabled: true });
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: subApp, customer: cus, status: "active", items: { data: [{ price: { id: "price_app-unlimited_annual" } }] } })), "app plan app-unlimited annual");
  w = (await db.getWorkspace(ws.id))!;
  assert.equal(w.app_overage_enabled, false, "Unlimited has no pay as you go");
  assert.equal(await handleStripeEvent(evt("customer.subscription.updated", { id: subApp, customer: cus, status: "past_due", items: { data: [{ price: { id: "price_app-unlimited_annual" } }] } })), "app status past_due");

  // Cancelling the web app keeps the API plan.
  assert.equal(await handleStripeEvent(evt("customer.subscription.deleted", { id: subApp, customer: cus, metadata: { workspace_id: ws.id, product: "app" } })), "app plan none");
  w = (await db.getWorkspace(ws.id))!;
  assert.deepEqual([w.app_plan, w.app_stripe_subscription_id, w.plan], ["none", null, "api-pro"]);
  assert.equal((await db.appAllowance(ws.id)).left, 0);
  assert.ok((await db.balance(ws.id)).plan_words > 0);
});

test("event routing falls back to metadata, then price; old events default to the API", (t) => {
  if (!up) return t.skip("database not running");
  const none = { stripe_subscription_id: null, app_stripe_subscription_id: null };
  const e = (type: string, o: Record<string, unknown>) => ({ id: "evt_x", type, data: { object: o } });
  assert.equal(eventProduct(e("customer.subscription.updated", { id: "sub_x", metadata: { product: "app" } }), none), "app");
  assert.equal(eventProduct(e("customer.subscription.updated", { id: "sub_x", items: { data: [{ price: { id: "price_app-basic_monthly" } }] } }), none), "app");
  assert.equal(eventProduct(e("invoice.paid", { lines: { data: [{ pricing: { price_details: { price: "price_app-ultra_annual" } } }] } }), none), "app");
  assert.equal(eventProduct(e("invoice.paid", { customer: "cus_x" }), none), "api");
  assert.equal(eventProduct(e("checkout.session.completed", { metadata: { plan: "api-pro" } }), none), "api");
});

test("annual web app plans reset monthly from the timer, only while active", async (t) => {
  if (!up) return t.skip("database not running");
  const ws = await giveAppPlan((await workspace("appbill-annual")).id, "app-basic", "annual", { subscription: "sub_appann_" + randomUUID() });
  await spendAppTo(ws.id, 100);
  await db.sql`update workspaces set app_plan_renews_at = now() - interval '1 day' where id = ${ws.id}`;
  await db.refillDueAppPlans();
  assert.equal((await db.appAllowance(ws.id)).left, APP_PLANS["app-basic"].words);
  assert.ok((await db.getWorkspace(ws.id))!.app_plan_renews_at.getTime() > Date.now() + 25 * 86_400_000);
  await spendAppTo(ws.id, 100);
  await db.sql`update workspaces set app_plan_renews_at = now() - interval '1 day', app_subscription_status = 'past_due' where id = ${ws.id}`;
  await db.refillDueAppPlans();
  assert.equal((await db.appAllowance(ws.id)).left, 100);
});

test("web app overage is invoiced in arrears on its own invoice at its own rate (mocked Stripe)", async (t) => {
  if (!up) return t.skip("database not running");
  const subApi = "sub_arr_api_" + randomUUID(), subApp = "sub_arr_app_" + randomUUID();
  const ws = await givePlan((await workspace("appbill-arrears")).id, "api-basic", "monthly", { subscription: subApi, overage: true });
  await giveAppPlan(ws.id, "app-basic", "monthly", { subscription: subApp, overage: true, capUsd: 50 });
  await db.sql`update workspaces set stripe_customer_id = ${"cus_" + ws.id} where id = ${ws.id}`;
  await spendAppTo(ws.id, 0);
  for (const [job, words] of [["job_apparr_1", 1_200], ["job_apparr_2", 300]] as const) { assert.equal(await db.reserveAppCredits(ws.id, words, job), true); await db.settleAppCredits(ws.id, job, words); }
  const { calls, fetchFn } = fakeStripe();
  assert.equal(await billClosedOverage(fetchFn), 0, "the web app period is still open");
  await db.sql`select public.refill_plan(${ws.id}::uuid, 200000::bigint)`;
  assert.equal(await billClosedOverage(fetchFn), 0, "closing the API period doesn't bill web app overage");
  await db.sql`select public.refill_app_plan(${ws.id}::uuid, ${APP_PLANS["app-basic"].words}::bigint)`;
  assert.equal(await billClosedOverage(fetchFn), 1);
  const paths = calls.map((c) => `${c.method} ${c.url.replace("https://api.stripe.com/v1", "")}`);
  assert.deepEqual(paths.slice(0, 3), [`GET /subscriptions/${subApp}`, "POST /invoices", "POST /invoiceitems"], "charged to the web app subscription's card");
  assert.match(calls[1].body, /web app pay as you go/);
  assert.match(calls[1].body, /metadata\[product\]=app/);
  assert.match(calls[2].body, /amount=450/, "2 started thousands + 1 = 3 × $1.50");
  assert.match(calls[2].body, /\$1\.50 per started 1,000 words/);
  assert.equal(await billClosedOverage(fetchFn), 0, "billed once");
});

test("production config: web app prices are all eight or none", () => {
  const valid = {
    NODE_ENV: "production", ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0", DATABASE_URL: "postgresql://u:p@db.example.test:5432/postgres",
    SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", OPENAI_API_KEY: "sk-unit", WEBHOOK_SECRET_SALT: "s".repeat(40),
    APP_URL: "https://example.com", WEB_ORIGINS: "https://example.com", DETECT_URL: "https://detect.example.test", HUMANIZE_URL: "https://humanize.example.test",
  };
  assert.equal(STRIPE_APP_PRICE_VARS.length, 8);
  assert.ok(STRIPE_APP_PRICE_VARS.includes("STRIPE_PRICE_APP_UNLIMITED_MONTHLY"));
  assert.doesNotThrow(() => validateProductionEnv(valid), "none: the web app is simply not for sale");
  const all = Object.fromEntries(STRIPE_APP_PRICE_VARS.map((k) => [k, "price_" + k.toLowerCase()]));
  assert.doesNotThrow(() => validateProductionEnv({ ...valid, ...all }));
  assert.throws(() => validateProductionEnv({ ...valid, ...all, STRIPE_PRICE_APP_PRO_ANNUAL: "" }), /STRIPE_PRICE_APP_PRO_ANNUAL/);
});
