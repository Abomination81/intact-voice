/**
 * Conversion funnel events: names, the allow-listed parameters each may carry, and how each maps to the three tags
 * (GA4 / Google Ads, Meta Pixel, TikTok Pixel). Pure functions only (plus two sessionStorage helpers for the checkout
 * return), so `node --test test/analytics-events.test.mjs` can import this file without path aliases.
 *
 * Sending is in src/lib/consent.ts (trackEvent): nothing here talks to a tag, reads a cookie or runs on the server.
 *
 * Privacy rule (the one that matters): parameters are a plan id, a billing period, a sign-in provider, a price and a
 * currency, a word-count bucket or a trial flag. Never an email address, a name, a user id or any text a person wrote.
 * sanitizeParams() enforces that allow-list so a careless caller can't widen it.
 */

export const FUNNEL_EVENTS = [
  "try_box_submit",     // home page "Try it on your own draft" submitted
  "signup_started",     // a sign-up option was chosen (before the provider redirect / email send)
  "sign_up",            // account created (auth callback)
  "trial_rewrite_done", // the free try's rewrite finished successfully
  "rewrite_done",       // a paid rewrite finished (reserved; not fired yet, see Editor.tsx)
  "checkout_started",   // Stripe checkout session requested
  "purchase",           // plan active after returning from checkout
] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export type Provider = "google" | "azure" | "email";
export type BillingPeriod = "annual" | "monthly";

export type EventParams = {
  plan?: string;
  billing?: BillingPeriod;
  provider?: Provider;
  value?: number;
  currency?: "USD";
  /** Word count bucketed to tens (bucketWords), never the exact figure. */
  words?: number;
  trial?: boolean;
};

/** Events worth keeping when no tag could receive them right away (confirmed off the pixel paths). Nothing else is replayed. */
export const PARKABLE_EVENTS: readonly FunnelEvent[] = ["sign_up", "purchase"];
export const isFunnelEvent = (s: unknown): s is FunnelEvent => typeof s === "string" && (FUNNEL_EVENTS as readonly string[]).includes(s);
export const isParkable = (e: FunnelEvent) => PARKABLE_EVENTS.includes(e);

const PROVIDERS: readonly Provider[] = ["google", "azure", "email"];
const PERIODS: readonly BillingPeriod[] = ["annual", "monthly"];
/** Plan ids are short slugs ("app-pro", "api-basic"); anything else is dropped rather than sent. */
const PLAN_ID = /^[a-z][a-z0-9-]{0,31}$/;

/** Keeps only the allow-listed keys, each with its expected type. Unknown keys and odd values are dropped silently. */
export function sanitizeParams(input: unknown): EventParams {
  const out: EventParams = {};
  if (!input || typeof input !== "object") return out;
  const p = input as Record<string, unknown>;
  if (typeof p.plan === "string" && PLAN_ID.test(p.plan)) out.plan = p.plan;
  if (typeof p.billing === "string" && (PERIODS as readonly string[]).includes(p.billing)) out.billing = p.billing as BillingPeriod;
  if (typeof p.provider === "string" && (PROVIDERS as readonly string[]).includes(p.provider)) out.provider = p.provider as Provider;
  if (typeof p.value === "number" && Number.isFinite(p.value) && p.value >= 0) out.value = Math.round(p.value * 100) / 100;
  if (p.currency === "USD") out.currency = "USD";
  if (typeof p.words === "number" && Number.isFinite(p.words) && p.words >= 0) out.words = bucketWords(p.words);
  if (typeof p.trial === "boolean") out.trial = p.trial;
  return out;
}

/** 0–9 → 0, 10–19 → 10, …: enough for a funnel chart, never an exact draft length. */
export const bucketWords = (n: number) => Math.max(0, Math.floor(n / 10) * 10);

/**
 * What was actually paid at checkout, from the per-month price the site shows (lib/plans.ts price(plan, billing)):
 * annual plans are charged twelve months up front. Rounded to cents.
 */
export const purchaseValue = (pricePerMonth: number, billing: BillingPeriod) => Math.round(pricePerMonth * (billing === "annual" ? 12 : 1) * 100) / 100;

/** The Supabase sign-in provider ("google", "azure", "email") from a session user, or undefined when unknown. */
export function signInProvider(user: { app_metadata?: { provider?: unknown } | null; identities?: { provider?: unknown }[] | null } | null | undefined): Provider | undefined {
  const raw = user?.app_metadata?.provider ?? user?.identities?.[0]?.provider;
  return typeof raw === "string" && (PROVIDERS as readonly string[]).includes(raw) ? (raw as Provider) : undefined;
}

/* ---------- Vendor mapping ---------- */

export type VendorPayload = {
  /** gtag('event', name, params). GA4 recommended names where one exists (sign_up, begin_checkout, purchase). */
  ga: { name: string; params: Record<string, unknown> };
  /** Google Ads conversion label slot used alongside the GA4 event, if any. */
  adsLabel: "signup" | "purchase" | null;
  /** fbq(method, name, params): "track" for a standard Meta event, "trackCustom" otherwise. */
  meta: { method: "track" | "trackCustom"; name: string; params: Record<string, unknown> };
  /** ttq.track(name, params). TikTok's standard names where one exists; custom names are accepted by ttq.track too. */
  tiktok: { name: string; params: Record<string, unknown> };
};

/** Builds each vendor's call for a funnel event. Pure: no window, no consent, no side effects. */
export function vendorPayloads(event: FunnelEvent, params: EventParams): VendorPayload {
  const money = typeof params.value === "number" ? { value: params.value, currency: params.currency ?? "USD" } : {};
  const plan = params.plan ? { plan: params.plan } : {};
  const billing = params.billing ? { billing: params.billing } : {};
  const metaContent = params.plan ? { content_name: params.plan, content_type: "product" } : {};
  const ttContent = params.plan ? { content_id: params.plan, content_type: "product" } : {};

  switch (event) {
    case "try_box_submit": {
      const p = typeof params.words === "number" ? { words: params.words } : {};
      return { ga: { name: "try_box_submit", params: p }, adsLabel: null, meta: { method: "trackCustom", name: "TryBoxSubmit", params: p }, tiktok: { name: "TryBoxSubmit", params: p } };
    }
    case "signup_started": {
      const p = params.provider ? { method: params.provider } : {};
      return { ga: { name: "signup_started", params: p }, adsLabel: null, meta: { method: "trackCustom", name: "SignupStarted", params: p }, tiktok: { name: "SignupStarted", params: p } };
    }
    case "sign_up": {
      const p = params.provider ? { method: params.provider } : {};
      return { ga: { name: "sign_up", params: p }, adsLabel: "signup", meta: { method: "track", name: "Lead", params: p }, tiktok: { name: "CompleteRegistration", params: p } };
    }
    case "trial_rewrite_done":
      return { ga: { name: "trial_rewrite_done", params: {} }, adsLabel: null, meta: { method: "track", name: "StartTrial", params: {} }, tiktok: { name: "StartTrial", params: {} } };
    case "rewrite_done": {
      const p = typeof params.trial === "boolean" ? { trial: params.trial } : {};
      return { ga: { name: "rewrite_done", params: p }, adsLabel: null, meta: { method: "trackCustom", name: "RewriteDone", params: p }, tiktok: { name: "RewriteDone", params: p } };
    }
    case "checkout_started":
      return {
        ga: { name: "begin_checkout", params: { ...money, ...plan, ...billing } },
        adsLabel: null,
        meta: { method: "track", name: "InitiateCheckout", params: { ...money, ...metaContent } },
        tiktok: { name: "InitiateCheckout", params: { ...money, ...ttContent } },
      };
    case "purchase":
      return {
        ga: { name: "purchase", params: { ...money, ...plan, ...billing } },
        adsLabel: "purchase",
        meta: { method: "track", name: "Purchase", params: { ...money, ...metaContent } },
        tiktok: { name: "CompletePayment", params: { ...money, ...ttContent } },
      };
  }
}

/* ---------- Checkout return marker ---------- */

/**
 * Set when the browser comes back from Stripe with ?checkout=success and cleared when `purchase` is sent, so the event
 * fires once per checkout even though the plan activates a few seconds later and React may run effects twice.
 * Stripe's success URL carries no session id, so the key is the plan the account held on arrival plus the arrival time.
 * sessionStorage: one tab, gone when the tab closes. Expires after CHECKOUT_RETURN_TTL_MS so a stale marker can't
 * count a later, unrelated plan change as a purchase.
 */
export type CheckoutReturn = { product: "app" | "api"; ts: number; plan: string | null; billing: BillingPeriod | null };
export const CHECKOUT_RETURN_KEY = "iv_checkout_return";
export const CHECKOUT_RETURN_TTL_MS = 15 * 60 * 1000;

export function markCheckoutReturn(m: Omit<CheckoutReturn, "ts">, now = Date.now()) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(CHECKOUT_RETURN_KEY, JSON.stringify({ ...m, ts: now } satisfies CheckoutReturn));
  } catch { /* storage blocked: the purchase is simply not measured */ }
}

export function readCheckoutReturn(product: CheckoutReturn["product"], now = Date.now()): CheckoutReturn | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(CHECKOUT_RETURN_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<CheckoutReturn>;
    if (m.product !== product || typeof m.ts !== "number" || now - m.ts > CHECKOUT_RETURN_TTL_MS) { sessionStorage.removeItem(CHECKOUT_RETURN_KEY); return null; }
    return { product: m.product, ts: m.ts, plan: typeof m.plan === "string" ? m.plan : null, billing: m.billing === "annual" || m.billing === "monthly" ? m.billing : null };
  } catch {
    return null;
  }
}

export function clearCheckoutReturn() {
  try { sessionStorage.removeItem(CHECKOUT_RETURN_KEY); } catch { /* ignore */ }
}

/**
 * True when the account now holds an active plan that counts as this checkout's result: any active plan if the
 * account had none on arrival (or wasn't loaded yet), otherwise a different plan or billing period than on arrival.
 */
export function purchaseActivated(marker: CheckoutReturn, now: { plan: string; billing: BillingPeriod | null; active: boolean }): boolean {
  if (!now.active || now.plan === "none") return false;
  if (marker.plan === null || marker.plan === "none") return true;
  return now.plan !== marker.plan || (now.billing !== null && marker.billing !== null && now.billing !== marker.billing);
}
