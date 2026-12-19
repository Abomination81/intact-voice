/**
 * Stripe billing over the REST API (no SDK). Off until STRIPE_SECRET_KEY is set; every route then answers
 * billing_unavailable and nothing else changes.
 *   plans     API plans (api-basic / api-pro / api-ultra), monthly or annual: six Stripe Prices from
 *             STRIPE_PRICE_API_{BASIC,PRO,ULTRA}_{MONTHLY,ANNUAL}. Web app plans (app-basic / app-pro / app-ultra /
 *             app-unlimited): eight more from STRIPE_PRICE_APP_{BASIC,PRO,ULTRA,UNLIMITED}_{MONTHLY,ANNUAL}; optional,
 *             a plan is only offered once its price exists. Checkout in subscription mode, kind "plan" for both.
 *             A workspace can hold one subscription of each product (workspaces.stripe_subscription_id for the API,
 *             app_stripe_subscription_id for the web app) on one Stripe customer; events are routed to the product
 *             by subscription id, then metadata.product, then the price.
 *   portal    Stripe customer portal for cards, invoices, switching plans and cancelling (configure it in Stripe, or
 *             pass STRIPE_PORTAL_CONFIGURATION for the API and STRIPE_PORTAL_CONFIGURATION_APP for the web app, so each
 *             subscription can only switch between its own product's prices).
 *   webhook   POST /webhooks/stripe, signature checked (Stripe-Signature t=,v1= HMAC-SHA256 of "{t}.{raw}"), each event
 *             applied once, in one transaction: checkout.session.completed (plan + words), invoice.paid (monthly
 *             reset for monthly plans), customer.subscription.updated (plan switch, status), .deleted (no plan).
 *   overage   Pay as you go is recorded per job in overage_charges and billed in arrears: once an allowance period
 *             has closed (the monthly reset, or cancellation), billClosedOverage() creates one Stripe invoice for that
 *             period's charges (draft invoice -> invoice item on it -> finalize, each call with an idempotency key)
 *             and charges the subscription's payment method. Works the same for monthly and annual plans, which
 *             is why it doesn't ride on the subscription's own invoice (annual plans invoice once a year). API and web
 *             app overage are invoiced separately (overage_charges.product), each at its own rate.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  APP_OVERAGE, APP_PLANS, BILLING_PERIODS, CHECKOUT_PLAN_IDS, OVERAGE, PLANS, checkoutPriceUsd, isAppPlanId, isBillingPeriod, isPlanId, planSpec,
  type AppPlanId, type BillingPeriod, type CheckoutPlanId, type PlanId, type WorkspaceAppPlan, type WorkspacePlan,
} from "contract";
import * as db from "./db.ts";
import type postgres from "postgres";
type BillingSql = postgres.Sql | postgres.TransactionSql;

export type PriceKey = `${CheckoutPlanId}:${BillingPeriod}`;
export type Product = "api" | "app";
export const productOfPlan = (plan: CheckoutPlanId): Product => (isAppPlanId(plan) ? "app" : "api");
/** STRIPE_PRICE_API_BASIC_MONTHLY … STRIPE_PRICE_API_ULTRA_ANNUAL, STRIPE_PRICE_APP_BASIC_MONTHLY … STRIPE_PRICE_APP_UNLIMITED_ANNUAL. */
export const priceEnvName = (plan: CheckoutPlanId, billing: BillingPeriod) => `STRIPE_PRICE_${plan.replace("-", "_").toUpperCase()}_${billing.toUpperCase()}`;
export const PRICE_ENV_NAMES = CHECKOUT_PLAN_IDS.flatMap((p) => BILLING_PERIODS.map((b) => priceEnvName(p, b)));

export const stripeConfig = () => ({
  key: process.env.STRIPE_SECRET_KEY ?? "",
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  prices: Object.fromEntries(CHECKOUT_PLAN_IDS.flatMap((p) => BILLING_PERIODS.map((b) => [`${p}:${b}`, process.env[priceEnvName(p, b)] ?? ""]))) as Record<PriceKey, string>,
  portalConfiguration: process.env.STRIPE_PORTAL_CONFIGURATION ?? "",
  /** The web app's portal configuration: plan switches limited to the eight web app prices (falls back to the default). */
  portalConfigurationApp: process.env.STRIPE_PORTAL_CONFIGURATION_APP ?? "",
  appUrl: (process.env.APP_URL ?? "http://127.0.0.1:3411").replace(/\/$/, ""),
});
export const billingEnabled = () => !!stripeConfig().key;

/** Plan × billing period offers that have a Stripe price configured (what the dashboard and the web app may sell). */
export function plansAvailable(product?: Product) {
  if (!billingEnabled()) return [];
  const prices = stripeConfig().prices;
  return CHECKOUT_PLAN_IDS.filter((plan) => !product || productOfPlan(plan) === product).flatMap((plan) => BILLING_PERIODS.filter((billing) => prices[`${plan}:${billing}`]).map((billing) => ({
    plan, billing, name: planSpec(plan).name, words: planSpec(plan).words, usd: checkoutPriceUsd(plan, billing),
    usd_per_month: Math.round((checkoutPriceUsd(plan, billing) / (billing === "annual" ? 12 : 1)) * 100) / 100,
    ...(productOfPlan(plan) === "app" ? { product: "app" as const } : {}),
  })));
}

/** Stripe's form encoding: nested objects and arrays as key[sub][0]=value. */
export function formEncode(obj: Record<string, unknown>, prefix = ""): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => out.push(typeof x === "object" ? formEncode(x as Record<string, unknown>, `${key}[${i}]`) : `${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(x))}`));
    else if (typeof v === "object") out.push(formEncode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.filter(Boolean).join("&");
}

export async function stripe<T = Record<string, unknown>>(path: string, body?: Record<string, unknown>, fetchFn: typeof fetch = fetch, opts: { idempotencyKey?: string } = {}): Promise<T> {
  let r: Response;
  try { r = await fetchFn(`https://api.stripe.com/v1${path}`, {
    method: body ? "POST" : "GET",
    redirect: "error",
    headers: {
      authorization: `Bearer ${stripeConfig().key}`, "content-type": "application/x-www-form-urlencoded", "stripe-version": "2025-09-30.clover",
      ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
    },
    body: body ? formEncode(body) : undefined, signal: AbortSignal.timeout(20_000),
  }); } catch { throw new Error("Stripe request failed or timed out. Retry shortly."); }
  let data: T;
  try { data = await r.json() as T; } catch { throw new Error("Stripe returned an invalid response."); }
  // Billing errors are sent to the dashboard. Never forward raw provider payloads or network exceptions.
  if (!r.ok) throw Object.assign(new Error(`Stripe request failed (HTTP ${r.status}).`), { status: r.status });
  return data;
}

async function customerFor(ws: db.WorkspaceRow, email: string | null, fetchFn?: typeof fetch) {
  const [row] = await db.sql<{ stripe_customer_id: string | null }[]>`select stripe_customer_id from workspaces where id = ${ws.id}`;
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  const c = await stripe<{ id: string }>("/customers", { email: email ?? undefined, name: ws.name, metadata: { workspace_id: ws.id } }, fetchFn, { idempotencyKey: `intactvoice:customer:${ws.id}` });
  await db.sql`update workspaces set stripe_customer_id = ${c.id} where id = ${ws.id}`;
  return c.id;
}

/** Where each product's billing page lives on the website (Stripe returns there). */
const billingPath = (product: Product) => (product === "app" ? "/app/billing" : "/dashboard/billing");

export async function checkoutForPlan(ws: db.WorkspaceRow, email: string | null, plan: CheckoutPlanId, billing: BillingPeriod, fetchFn?: typeof fetch) {
  const cfg = stripeConfig();
  const price = cfg.prices[`${plan}:${billing}`];
  if (!price) throw Object.assign(new Error(`No Stripe price is configured for ${planSpec(plan).name}${isAppPlanId(plan) ? " (web app)" : ""}, ${billing} (${priceEnvName(plan, billing)}).`), { code: "billing_unavailable" });
  const customer = await customerFor(ws, email, fetchFn);
  const product = productOfPlan(plan);
  const meta = { workspace_id: ws.id, plan, billing, ...(product === "app" ? { product } : {}) };
  return stripe<{ id: string; url: string }>("/checkout/sessions", {
    mode: "subscription", customer, client_reference_id: ws.id, payment_method_types: ["card"],
    line_items: [{ price, quantity: 1 }],
    metadata: { ...meta, kind: "plan" }, subscription_data: { metadata: meta },
    // Web app customers land in the editor after paying; API customers on their Billing page. Cancel returns to Billing.
    success_url: `${cfg.appUrl}${product === "app" ? "/app" : billingPath(product)}?checkout=success`, cancel_url: `${cfg.appUrl}${billingPath(product)}?checkout=cancelled`,
    allow_promotion_codes: true,
  }, fetchFn);
}

export async function portal(ws: db.WorkspaceRow, email: string | null, fetchFn?: typeof fetch, product: Product = "api") {
  const customer = await customerFor(ws, email, fetchFn);
  const cfg = stripeConfig();
  const configuration = (product === "app" ? cfg.portalConfigurationApp || cfg.portalConfiguration : cfg.portalConfiguration) || undefined;
  return stripe<{ url: string }>("/billing_portal/sessions", { customer, return_url: `${cfg.appUrl}${billingPath(product)}`, configuration }, fetchFn);
}

/** Stripe-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "{t}.{raw}">; several v1 values may be present during secret rotation. */
export function verifyStripeSignature(raw: string, header: string, secret: string, toleranceS = 300, now = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.split("=", 2) as [string, string]);
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!t || Math.abs(now - t) > toleranceS) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  return parts.filter(([k]) => k === "v1").some(([, v]) => { const got = Buffer.from(v ?? ""); return got.length === expected.length && timingSafeEqual(got, expected); });
}

/** Which plan and billing period a Stripe price id stands for (null for an unknown price). API or web app. */
export function planForPrice(price: string | undefined): { plan: CheckoutPlanId; billing: BillingPeriod } | null {
  if (!price) return null;
  const hit = (Object.entries(stripeConfig().prices) as [PriceKey, string][]).find(([, id]) => id && id === price);
  if (!hit) return null;
  const [plan, billing] = hit[0].split(":") as [CheckoutPlanId, BillingPeriod];
  return { plan, billing };
}

const ACTIVE = ["active", "trialing"];

type StripeEvent = { id: string; type: string; data: { object: Record<string, any> } };
type WsBilling = {
  plan: WorkspacePlan; billing_interval: BillingPeriod | null; stripe_subscription_id: string | null;
  app_plan: WorkspaceAppPlan; app_billing_interval: BillingPeriod | null; app_stripe_subscription_id: string | null;
};

/** The subscription an invoice belongs to (older and newer Stripe API shapes). */
const invoiceSubscription = (o: Record<string, any>): string | null =>
  o.subscription ?? o.parent?.subscription_details?.subscription ?? o.lines?.data?.[0]?.subscription ?? o.lines?.data?.[0]?.parent?.subscription_item_details?.subscription ?? null;
const invoicePrice = (o: Record<string, any>): string | undefined => o.lines?.data?.[0]?.price?.id ?? o.lines?.data?.[0]?.pricing?.price_details?.price;

/**
 * Which product an event is about: checkout by the plan bought; subscription and invoice events by the subscription id
 * the workspace holds for each product, then the product in the subscription's metadata, then the price. Default API
 * (events from before web app plans existed carry none of these).
 */
export function eventProduct(evt: StripeEvent, w: Pick<WsBilling, "stripe_subscription_id" | "app_stripe_subscription_id">): Product {
  const o = evt.data.object;
  if (evt.type === "checkout.session.completed") return isAppPlanId(o.metadata?.plan) ? "app" : "api";
  const isSub = evt.type.startsWith("customer.subscription.");
  const sub = isSub ? o.id : invoiceSubscription(o);
  if (sub && w.app_stripe_subscription_id === sub) return "app";
  if (sub && w.stripe_subscription_id === sub) return "api";
  const meta = (isSub ? o.metadata : o.subscription_details?.metadata ?? o.parent?.subscription_details?.metadata) ?? {};
  if (meta.product === "app" || isAppPlanId(meta.plan)) return "app";
  const p = planForPrice(isSub ? o.items?.data?.[0]?.price?.id : invoicePrice(o));
  return p && isAppPlanId(p.plan) ? "app" : "api";
}

/** Applies one verified event. Returns what it did; an event id is only ever applied once. */
export async function handleStripeEvent(evt: StripeEvent): Promise<string> {
  return db.sql.begin(async (sql) => {
    const o = evt.data.object;
    const wsId: string | undefined = o.metadata?.workspace_id ?? o.client_reference_id ?? o.subscription_details?.metadata?.workspace_id ?? o.parent?.subscription_details?.metadata?.workspace_id
      ?? (o.customer ? (await sql<{ id: string }[]>`select id from workspaces where stripe_customer_id = ${o.customer}`)[0]?.id : undefined);
    const inserted = await sql`insert into stripe_events (id, type, workspace_id) values (${evt.id}, ${evt.type}, ${wsId ?? null}) on conflict (id) do nothing returning id`;
    if (!inserted.length) return "duplicate";
    if (!wsId) return "no workspace";
    // Serialize different events affecting the same workspace. No network calls in this transaction.
    const [w] = await sql<WsBilling[]>`
      select plan, billing_interval, stripe_subscription_id, app_plan, app_billing_interval, app_stripe_subscription_id from workspaces where id = ${wsId} for no key update`;
    if (!w) return "no workspace";
    return eventProduct(evt, w) === "app" ? applyApp(sql, evt, o, wsId, w) : apply(sql, evt, o, wsId, w);
  });
}

/** Grants a plan's words for a new allowance period (expiring what was left) and records the subscription. */
async function startPlan(sql: BillingSql, wsId: string, plan: PlanId, billing: BillingPeriod, subscriptionId: string | null, renews?: number) {
  // Any plan ends the web app free try and stops the follow-up emails (engine/src/trial.ts, lifecycle.ts).
  await sql`select public.on_plan_purchased(${wsId}::uuid)`;
  await sql`update workspaces set plan = ${plan}, billing_interval = ${billing}, stripe_subscription_id = ${subscriptionId}, subscription_status = 'active',
    alerts_sent = '{}', plan_renews_at = ${renews ? new Date(renews * 1000) : sql`now() + interval '1 month'`} where id = ${wsId}`;
  await sql`select public.refill_plan(${wsId}::uuid, ${PLANS[plan].words}::bigint)`;
}

/** The workspace lock serializes grants. A lower plan followed by an upgrade must not mint words twice. */
async function grantUpgrade(sql: BillingSql, wsId: string, bucket: "plan" | "app", words: number, plan: string) {
  const [r] = await sql<{ granted: string }[]>`select coalesce(sum(l.credits), 0) granted
    from credit_ledger l join workspaces w on w.id = l.workspace_id
    where l.workspace_id = ${wsId} and l.bucket = ${bucket} and l.kind = 'grant'
      and l.created_at >= case when ${bucket} = 'app' then w.app_period_started_at else w.period_started_at end`;
  const extra = Math.max(0, words - Number(r.granted));
  if (extra) await sql`insert into credit_ledger (workspace_id, bucket, kind, credits, note)
    values (${wsId}, ${bucket}, 'grant', ${extra}, ${`upgrade to ${plan}`})`;
}

async function apply(sql: BillingSql, evt: StripeEvent, o: Record<string, any>, wsId: string, w: WsBilling): Promise<string> {
  switch (evt.type) {
    case "checkout.session.completed": {
      if (o.payment_status !== "paid" && o.payment_status !== "no_payment_required") return "unpaid";
      if (o.metadata?.kind !== "plan" || !isPlanId(o.metadata.plan)) return "ignored";
      const billing: BillingPeriod = isBillingPeriod(o.metadata.billing) ? o.metadata.billing : "monthly";
      await startPlan(sql, wsId, o.metadata.plan, billing, o.subscription ?? null);
      return `plan ${o.metadata.plan} ${billing}`;
    }
    case "invoice.paid": {
      // The first invoice is covered by checkout.session.completed. Monthly renewals reset the allowance here (after
      // payment); annual plans are reset monthly by the engine's timer while the subscription is active.
      if (o.billing_reason !== "subscription_cycle") return "ignored";
      if (w.plan === "none" || w.billing_interval !== "monthly") return "ignored";
      const periodEnd = o.lines?.data?.[0]?.period?.end;
      await sql`select public.refill_plan(${wsId}::uuid, ${PLANS[w.plan].words}::bigint)`;
      await sql`update workspaces set alerts_sent = '{}', subscription_status = 'active',
        plan_renews_at = ${periodEnd ? new Date(periodEnd * 1000) : sql`now() + interval '1 month'`} where id = ${wsId}`;
      return `refill ${w.plan}`;
    }
    case "customer.subscription.updated": {
      if (w.stripe_subscription_id && o.id && w.stripe_subscription_id !== o.id) return "ignored";
      await sql`update workspaces set subscription_status = ${String(o.status ?? "")}, stripe_subscription_id = coalesce(stripe_subscription_id, ${o.id ?? null}) where id = ${wsId}`;
      const found = planForPrice(o.items?.data?.[0]?.price?.id);
      const next = found && isPlanId(found.plan) ? { plan: found.plan, billing: found.billing } : null;
      if (!next || !ACTIVE.includes(o.status)) return `status ${o.status}`;
      if (next.plan === w.plan && next.billing === w.billing_interval) return "unchanged";
      if (w.plan === "none") { await startPlan(sql, wsId, next.plan, next.billing, o.id ?? null); return `plan ${next.plan} ${next.billing}`; }
      await sql`update workspaces set plan = ${next.plan}, billing_interval = ${next.billing} where id = ${wsId}`;
      // Keep words already used. Downgrading does not replenish this period's allowance.
      await grantUpgrade(sql, wsId, "plan", PLANS[next.plan].words, next.plan);
      return `plan ${next.plan} ${next.billing}`;
    }
    case "customer.subscription.deleted":
      if (w.stripe_subscription_id && o.id && w.stripe_subscription_id !== o.id) return "ignored";
      // No plan: words end, pay as you go switches off, and the period closes so its overage is invoiced.
      await sql`update workspaces set plan = 'none', billing_interval = null, stripe_subscription_id = null, subscription_status = 'canceled',
        overage_enabled = false, alerts_sent = '{}' where id = ${wsId}`;
      await sql`select public.refill_plan(${wsId}::uuid, 0)`;
      return "plan none";
    default:
      return "ignored";
  }
}

// ---------------------------------------------------------------- web app subscription events

/** Grants a web app plan's words for a new web app allowance period and records its subscription. */
async function startAppPlan(sql: BillingSql, wsId: string, plan: AppPlanId, billing: BillingPeriod, subscriptionId: string | null, renews?: number) {
  await sql`select public.on_plan_purchased(${wsId}::uuid)`;
  await sql`update workspaces set app_plan = ${plan}, app_billing_interval = ${billing}, app_stripe_subscription_id = ${subscriptionId}, app_subscription_status = 'active',
    app_overage_enabled = case when ${plan} = 'app-unlimited' then false else app_overage_enabled end,
    app_plan_renews_at = ${renews ? new Date(renews * 1000) : sql`now() + interval '1 month'`} where id = ${wsId}`;
  await sql`select public.refill_app_plan(${wsId}::uuid, ${APP_PLANS[plan].words}::bigint)`;
}

/** The same lifecycle as the API plan (apply above), on the web app columns and the 'app' allowance. */
async function applyApp(sql: BillingSql, evt: StripeEvent, o: Record<string, any>, wsId: string, w: WsBilling): Promise<string> {
  switch (evt.type) {
    case "checkout.session.completed": {
      if (o.payment_status !== "paid" && o.payment_status !== "no_payment_required") return "unpaid";
      if (o.metadata?.kind !== "plan" || !isAppPlanId(o.metadata.plan)) return "ignored";
      const billing: BillingPeriod = isBillingPeriod(o.metadata.billing) ? o.metadata.billing : "monthly";
      await startAppPlan(sql, wsId, o.metadata.plan, billing, o.subscription ?? null);
      return `app plan ${o.metadata.plan} ${billing}`;
    }
    case "invoice.paid": {
      if (o.billing_reason !== "subscription_cycle") return "ignored";
      if (w.app_plan === "none" || w.app_billing_interval !== "monthly") return "ignored";
      const periodEnd = o.lines?.data?.[0]?.period?.end;
      await sql`select public.refill_app_plan(${wsId}::uuid, ${APP_PLANS[w.app_plan].words}::bigint)`;
      await sql`update workspaces set app_subscription_status = 'active',
        app_plan_renews_at = ${periodEnd ? new Date(periodEnd * 1000) : sql`now() + interval '1 month'`} where id = ${wsId}`;
      return `app refill ${w.app_plan}`;
    }
    case "customer.subscription.updated": {
      if (w.app_stripe_subscription_id && o.id && w.app_stripe_subscription_id !== o.id) return "ignored";
      await sql`update workspaces set app_subscription_status = ${String(o.status ?? "")}, app_stripe_subscription_id = coalesce(app_stripe_subscription_id, ${o.id ?? null}) where id = ${wsId}`;
      const found = planForPrice(o.items?.data?.[0]?.price?.id);
      const next = found && isAppPlanId(found.plan) ? { plan: found.plan, billing: found.billing } : null;
      if (!next || !ACTIVE.includes(o.status)) return `app status ${o.status}`;
      if (next.plan === w.app_plan && next.billing === w.app_billing_interval) return "unchanged";
      if (w.app_plan === "none") { await startAppPlan(sql, wsId, next.plan, next.billing, o.id ?? null); return `app plan ${next.plan} ${next.billing}`; }
      // Unlimited has no pay as you go: switching to it turns it off.
      await sql`update workspaces set app_plan = ${next.plan}, app_billing_interval = ${next.billing},
        app_overage_enabled = case when ${next.plan} = 'app-unlimited' then false else app_overage_enabled end where id = ${wsId}`;
      // Keep words already used. Downgrading does not replenish this period's allowance.
      await grantUpgrade(sql, wsId, "app", APP_PLANS[next.plan].words, next.plan);
      return `app plan ${next.plan} ${next.billing}`;
    }
    case "customer.subscription.deleted":
      if (w.app_stripe_subscription_id && o.id && w.app_stripe_subscription_id !== o.id) return "ignored";
      await sql`update workspaces set app_plan = 'none', app_billing_interval = null, app_stripe_subscription_id = null, app_subscription_status = 'canceled',
        app_overage_enabled = false where id = ${wsId}`;
      await sql`select public.refill_app_plan(${wsId}::uuid, 0)`;
      return "app plan none";
    default:
      return "ignored";
  }
}

// ---------------------------------------------------------------- overage, billed in arrears

type OverageGroup = { workspace_id: string; product: Product; period_start: Date; invoice_id: string | null; cents: string; words: string; jobs: string[]; customer: string | null; subscription: string | null };

/**
 * Invoices every closed period's pay-as-you-go charges: one Stripe invoice per workspace and period (late settlements
 * for an already invoiced period get their own). Idempotent: the draft invoice id is stored before items are added,
 * and every Stripe call carries an idempotency key derived from the period and the charges, so a crash or a second
 * engine process cannot bill twice. Returns the number of invoices finalized.
 */
export async function billClosedOverage(fetchFn: typeof fetch = fetch): Promise<number> {
  if (!billingEnabled()) return 0;
  const conn = await db.sql.reserve();
  try {
    const [{ locked }] = await conn<{ locked: boolean }[]>`select pg_try_advisory_lock(hashtext('overage-billing')) locked`;
    if (!locked) return 0;
    try {
      const groups = await conn<OverageGroup[]>`
        select c.workspace_id, c.product, c.period_start, c.stripe_invoice_id invoice_id, sum(c.amount_cents) cents, sum(c.words) words, array_agg(c.job_id order by c.job_id) jobs,
          w.stripe_customer_id customer, case when c.product = 'app' then w.app_stripe_subscription_id else w.stripe_subscription_id end subscription
        from overage_charges c join workspaces w on w.id = c.workspace_id
        where c.state = 'charged' and c.invoiced_at is null and c.period_start < case when c.product = 'app' then w.app_period_started_at else w.period_started_at end
        group by c.workspace_id, c.product, c.period_start, c.stripe_invoice_id, w.stripe_customer_id, w.stripe_subscription_id, w.app_stripe_subscription_id limit 50`;
      let finalized = 0;
      for (const g of groups) {
        if (!g.customer) { console.error(`[overage billing] workspace ${g.workspace_id} has overage but no Stripe customer`); continue; }
        const app = g.product === "app";
        const tag = createHash("sha256").update(`${app ? "app:" : ""}${g.workspace_id}:${new Date(g.period_start).toISOString()}:${g.jobs.join(",")}`).digest("hex").slice(0, 32);
        const period = new Date(g.period_start).toISOString().slice(0, 10);
        const words = Number(g.words), cents = Number(g.cents);
        let invoiceId = g.invoice_id;
        if (!invoiceId) {
          let pm: string | undefined;
          if (g.subscription) pm = (await stripe<{ default_payment_method?: string | null }>(`/subscriptions/${g.subscription}`, undefined, fetchFn)).default_payment_method ?? undefined;
          const inv = await stripe<{ id: string }>("/invoices", {
            customer: g.customer, collection_method: "charge_automatically", auto_advance: false, pending_invoice_items_behavior: "exclude",
            default_payment_method: pm, description: `IntactVoice ${app ? "web app " : ""}pay as you go, period starting ${period}`,
            metadata: { workspace_id: g.workspace_id, kind: "overage", period_start: period, ...(app ? { product: "app" } : {}) },
          }, fetchFn, { idempotencyKey: `overage-invoice-${tag}` });
          invoiceId = inv.id;
          await conn`update overage_charges set stripe_invoice_id = ${invoiceId} where job_id in ${conn(g.jobs)} and invoiced_at is null`;
        }
        await stripe("/invoiceitems", {
          customer: g.customer, invoice: invoiceId, currency: "usd", amount: cents,
          description: `${app ? "Web app pay" : "Pay"} as you go: ${words.toLocaleString("en-US")} words over the plan allowance ($${(app ? APP_OVERAGE.usd_per_1k : OVERAGE.usd_per_1k).toFixed(2)} per started 1,000 words per request), period starting ${period}`,
          metadata: { workspace_id: g.workspace_id, kind: "overage", period_start: period, words: String(words), ...(app ? { product: "app" } : {}) },
        }, fetchFn, { idempotencyKey: `overage-item-${invoiceId}` });
        await stripe(`/invoices/${invoiceId}/finalize`, { auto_advance: true }, fetchFn, { idempotencyKey: `overage-finalize-${invoiceId}` });
        await conn`update overage_charges set invoiced_at = now() where stripe_invoice_id = ${invoiceId} and invoiced_at is null`;
        finalized++;
      }
      return finalized;
    } finally {
      await conn`select pg_advisory_unlock(hashtext('overage-billing'))`;
    }
  } finally {
    conn.release();
  }
}
