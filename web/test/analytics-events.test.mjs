import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHECKOUT_RETURN_KEY, CHECKOUT_RETURN_TTL_MS, PARKABLE_EVENTS, bucketWords, clearCheckoutReturn, isParkable, markCheckoutReturn,
  purchaseActivated, purchaseValue, readCheckoutReturn, sanitizeParams, signInProvider, vendorPayloads,
} from "../src/lib/analytics-events.ts";

test("parameters are allow-listed: nothing personal or textual gets through", () => {
  const out = sanitizeParams({
    plan: "app-pro", billing: "annual", provider: "google", value: 189.899, currency: "USD", words: 287, trial: true,
    email: "someone@example.com", name: "Someone", text: "my draft", user_id: "abc", content: "x", page_title: "y",
  });
  assert.deepEqual(out, { plan: "app-pro", billing: "annual", provider: "google", value: 189.9, currency: "USD", words: 280, trial: true });
  assert.deepEqual(sanitizeParams({ plan: "not a plan id!", billing: "weekly", provider: "facebook", currency: "EUR", value: -1 }), {});
  assert.deepEqual(sanitizeParams(null), {});
  assert.deepEqual(sanitizeParams("string"), {});
});

test("word counts are bucketed to tens, never exact", () => {
  assert.equal(bucketWords(0), 0);
  assert.equal(bucketWords(9), 0);
  assert.equal(bucketWords(10), 10);
  assert.equal(bucketWords(287), 280);
  assert.equal(bucketWords(-5), 0);
});

test("purchase value is what was charged: twelve months up front on annual, rounded to cents", () => {
  // lib/plans.ts price(pro, annual) = 18.99 * 10 / 12 per month; the charge is that times 12 = ten months' price.
  assert.equal(purchaseValue((18.99 * 10) / 12, "annual"), 189.9);
  assert.equal(purchaseValue(18.99, "monthly"), 18.99);
  assert.equal(purchaseValue((389 * 10) / 12, "annual"), 3890);
});

test("only sign_up and purchase are ever parked for later", () => {
  assert.deepEqual([...PARKABLE_EVENTS], ["sign_up", "purchase"]);
  assert.equal(isParkable("purchase"), true);
  assert.equal(isParkable("checkout_started"), false);
  assert.equal(isParkable("try_box_submit"), false);
  assert.equal(isParkable("trial_rewrite_done"), false);
});

test("sign-in provider is read from the session user, unknown values are dropped", () => {
  assert.equal(signInProvider({ app_metadata: { provider: "google" } }), "google");
  assert.equal(signInProvider({ app_metadata: { provider: "azure" } }), "azure");
  assert.equal(signInProvider({ app_metadata: {}, identities: [{ provider: "email" }] }), "email");
  assert.equal(signInProvider({ app_metadata: { provider: "github" } }), undefined);
  assert.equal(signInProvider(null), undefined);
});

test("vendor mapping uses each tag's standard event where one exists", () => {
  const signUp = vendorPayloads("sign_up", { provider: "google" });
  assert.deepEqual(signUp.ga, { name: "sign_up", params: { method: "google" } });
  assert.equal(signUp.adsLabel, "signup");
  assert.deepEqual(signUp.meta, { method: "track", name: "Lead", params: { method: "google" } });
  assert.deepEqual(signUp.tiktok, { name: "CompleteRegistration", params: { method: "google" } });

  const trial = vendorPayloads("trial_rewrite_done", { trial: true });
  assert.equal(trial.meta.name, "StartTrial");
  assert.equal(trial.tiktok.name, "StartTrial");
  assert.equal(trial.adsLabel, null);

  const checkout = vendorPayloads("checkout_started", { plan: "app-pro", billing: "annual", value: 189.9, currency: "USD" });
  assert.deepEqual(checkout.ga, { name: "begin_checkout", params: { value: 189.9, currency: "USD", plan: "app-pro", billing: "annual" } });
  assert.deepEqual(checkout.meta, { method: "track", name: "InitiateCheckout", params: { value: 189.9, currency: "USD", content_name: "app-pro", content_type: "product" } });
  assert.deepEqual(checkout.tiktok, { name: "InitiateCheckout", params: { value: 189.9, currency: "USD", content_id: "app-pro", content_type: "product" } });

  const purchase = vendorPayloads("purchase", { plan: "api-pro", billing: "monthly", value: 189, currency: "USD" });
  assert.equal(purchase.ga.name, "purchase");
  assert.equal(purchase.adsLabel, "purchase");
  assert.deepEqual(purchase.meta, { method: "track", name: "Purchase", params: { value: 189, currency: "USD", content_name: "api-pro", content_type: "product" } });
  assert.equal(purchase.tiktok.name, "CompletePayment");

  const tryBox = vendorPayloads("try_box_submit", { words: 280 });
  assert.deepEqual(tryBox.ga, { name: "try_box_submit", params: { words: 280 } });
  assert.equal(tryBox.meta.method, "trackCustom");
  assert.equal(vendorPayloads("signup_started", { provider: "email" }).meta.method, "trackCustom");
});

test("vendor payloads never carry anything but the allow-listed keys", () => {
  const events = ["try_box_submit", "signup_started", "sign_up", "trial_rewrite_done", "rewrite_done", "checkout_started", "purchase"];
  const allowed = new Set(["value", "currency", "plan", "billing", "method", "content_name", "content_id", "content_type", "words", "trial"]);
  for (const e of events) {
    const v = vendorPayloads(e, { plan: "app-pro", billing: "annual", provider: "google", value: 1, currency: "USD", words: 10, trial: true });
    for (const params of [v.ga.params, v.meta.params, v.tiktok.params]) {
      for (const k of Object.keys(params)) assert.ok(allowed.has(k), `${e}: unexpected key ${k}`);
    }
  }
});

test("purchase counts once the plan is active and differs from the one held on arrival", () => {
  const m = (plan, billing = null) => ({ product: "app", ts: 0, plan, billing });
  // No plan on arrival (or account not loaded yet): any active plan is the purchase.
  assert.equal(purchaseActivated(m(null), { plan: "pro", billing: "annual", active: true }), true);
  assert.equal(purchaseActivated(m("none"), { plan: "pro", billing: "annual", active: true }), true);
  // Webhook not landed yet.
  assert.equal(purchaseActivated(m("none"), { plan: "none", billing: null, active: false }), false);
  assert.equal(purchaseActivated(m(null), { plan: "pro", billing: "annual", active: false }), false);
  // Already on Basic when arriving (upgrade): only the new plan counts.
  assert.equal(purchaseActivated(m("basic", "monthly"), { plan: "basic", billing: "monthly", active: true }), false);
  assert.equal(purchaseActivated(m("basic", "monthly"), { plan: "pro", billing: "monthly", active: true }), true);
  assert.equal(purchaseActivated(m("basic", "monthly"), { plan: "basic", billing: "annual", active: true }), true);
});

test("the checkout-return marker lives in sessionStorage, expires, and is cleared on send", () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
  };
  try {
    markCheckoutReturn({ product: "app", plan: "none", billing: null }, 1000);
    assert.ok(store.has(CHECKOUT_RETURN_KEY));
    assert.deepEqual(readCheckoutReturn("app", 2000), { product: "app", ts: 1000, plan: "none", billing: null });
    assert.equal(readCheckoutReturn("api", 2000), null, "a web app return is not an API return");
    assert.equal(store.has(CHECKOUT_RETURN_KEY), false, "a mismatched marker is discarded");

    markCheckoutReturn({ product: "api", plan: "api-basic", billing: "monthly" }, 1000);
    assert.equal(readCheckoutReturn("api", 1000 + CHECKOUT_RETURN_TTL_MS + 1), null, "expired");
    assert.equal(store.has(CHECKOUT_RETURN_KEY), false);

    markCheckoutReturn({ product: "api", plan: null, billing: null }, 5000);
    clearCheckoutReturn();
    assert.equal(readCheckoutReturn("api", 5001), null);

    store.set(CHECKOUT_RETURN_KEY, "{not json");
    assert.equal(readCheckoutReturn("api", 1), null, "garbage never throws");
  } finally {
    delete globalThis.sessionStorage;
  }
});
