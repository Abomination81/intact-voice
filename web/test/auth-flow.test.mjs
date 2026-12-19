import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CALLBACK_MESSAGE, NEW_USER_WINDOW_MS, afterSignIn, authDestination, authMethods, billingChoice, callbackError, callbackPath,
  isAppPlan, isCallbackError, isNewUser, oauthOptions, paidPlan, parseCallback, pendingAuth, readPendingAuth, retryPath,
} from "../src/lib/auth-flow.ts";

test("API plan and billing period survive signup, login and a confirmation return path", () => {
  assert.equal(authDestination("?plan=api-pro&billing=annual"), "/dashboard?plan=api-pro&billing=annual");
  assert.equal(authDestination("?plan=api-basic&billing=monthly"), "/dashboard?plan=api-basic&billing=monthly");
  assert.equal(authDestination("?plan=api-ultra"), "/dashboard?plan=api-ultra&billing=annual", "annual is the default");
  assert.equal(authDestination("?next=%2Fdashboard%3Fplan%3Dapi-ultra%26billing%3Dmonthly"), "/dashboard?plan=api-ultra&billing=monthly");
  assert.equal(authDestination("?next=%2Fdashboard%2Fbilling&plan=api-basic&billing=monthly"), "/dashboard/billing?plan=api-basic&billing=monthly");
});

test("web app plans continue to the web app and on to its checkout confirmation", () => {
  assert.equal(authDestination("?plan=app-pro&billing=annual"), "/app?plan=app-pro&billing=annual");
  assert.equal(authDestination("?plan=app-unlimited&billing=monthly"), "/app?plan=app-unlimited&billing=monthly");
  assert.equal(authDestination("?plan=app-basic"), "/app?plan=app-basic&billing=annual", "annual is the default");
  assert.equal(authDestination("?next=%2Fapp%3Fplan%3Dapp-ultra%26billing%3Dmonthly"), "/app?plan=app-ultra&billing=monthly", "confirmation email return path");
  assert.equal(authDestination("?next=%2Fapp%2Fbilling&plan=app-pro&billing=monthly"), "/app/billing?plan=app-pro&billing=monthly");
  assert.equal(authDestination("?next=%2Fdashboard&plan=app-pro"), "/app?plan=app-pro&billing=annual", "a web app plan never lands in the API console");
  assert.equal(authDestination("?next=%2Fapp&plan=api-pro"), "/dashboard?plan=api-pro&billing=annual", "an API plan never lands in the web app");
  assert.ok(isAppPlan(paidPlan("app-ultra")) && !isAppPlan(paidPlan("api-ultra")));
});

test("without a plan, people land on /account, which routes them to the product they have", () => {
  assert.equal(authDestination(""), "/account");
  assert.equal(authDestination("?next=%2Fapp%2Fusage"), "/app/usage");
  assert.equal(authDestination("?next=%2Fdashboard%2Fkeys"), "/dashboard/keys");
  assert.equal(authDestination("?next=%2Faccount"), "/account");
});

test("return paths stay inside the signed-in areas; unknown or retired plans are ignored", () => {
  for (const next of ["https://evil.example", "//evil.example", "/dashboard-evil", "/apple", "/application", "/login", "/\\[bad", "/accounts"]) {
    assert.equal(authDestination(`?next=${encodeURIComponent(next)}&plan=invalid`), "/account", next);
  }
  for (const old of ["starter", "growth", "scale", "free", "pro", "basic", "app-free"]) assert.equal(paidPlan(old), null);
  assert.equal(authDestination("?plan=growth&billing=monthly"), "/account");
  assert.equal(billingChoice("weekly"), "annual");
});

/* ---------- OAuth and email-link sign-in ---------- */

test("sign-in options come from NEXT_PUBLIC_AUTH_PROVIDERS; Google, Microsoft and email by default, never a password", () => {
  assert.deepEqual(authMethods(undefined), ["google", "azure", "email"]);
  assert.deepEqual(authMethods(""), ["google", "azure", "email"]);
  assert.deepEqual(authMethods(" Email , google "), ["email", "google"], "order kept, case and spaces ignored");
  assert.deepEqual(authMethods("microsoft,azure,google"), ["azure", "google"], "microsoft means azure; duplicates dropped");
  assert.deepEqual(authMethods("apple,password,github"), ["email"], "unknown or retired methods are ignored; email stays as a way in");
  assert.deepEqual(authMethods("apple,google"), ["google"]);
});

test("provider requests: Microsoft asks for the email scope, both show the account picker", () => {
  const to = "https://example.com/auth/callback?next=%2Faccount";
  assert.deepEqual(oauthOptions("azure", to), { redirectTo: to, scopes: "email", queryParams: { prompt: "select_account" } });
  assert.deepEqual(oauthOptions("google", to), { redirectTo: to, queryParams: { prompt: "select_account" } });
});

test("the plan survives the round trip: sign-in page → provider → /auth/callback → Billing confirmation", () => {
  for (const [search, dest] of [
    ["?plan=app-pro&billing=annual", "/app?plan=app-pro&billing=annual"],
    ["?plan=api-basic&billing=monthly", "/dashboard?plan=api-basic&billing=monthly"],
    ["?next=%2Fapp%2Fbilling&plan=app-ultra", "/app/billing?plan=app-ultra&billing=annual"],
    ["", "/account"],
    ["?next=https%3A%2F%2Fevil.example", "/account"],
  ]) {
    const path = callbackPath(search);
    assert.ok(path.startsWith("/auth/callback?next="), path);
    const back = new URL(path, "https://example.com");
    // What the provider sends back: our redirect URL plus a one-time code.
    back.searchParams.set("code", "abc123");
    assert.deepEqual(parseCallback(back.search), { kind: "code", code: "abc123", next: dest }, search);
  }
});

test("callback URLs: PKCE code, email token hash, errors in the query or the fragment", () => {
  assert.deepEqual(parseCallback("?token_hash=th1&type=magiclink&next=%2Fapp"), { kind: "token_hash", tokenHash: "th1", type: "magiclink", next: "/app" });
  assert.deepEqual(parseCallback("?token_hash=th1"), { kind: "token_hash", tokenHash: "th1", type: "email", next: "/account" });
  assert.equal(parseCallback("?token_hash=th1&type=recovery").kind, "none", "password recovery links are not accepted");
  assert.deepEqual(parseCallback("?next=%2Fdashboard"), { kind: "none", next: "/dashboard" });
  assert.deepEqual(parseCallback("?error=access_denied&error_description=The+user+denied&next=%2Fapp"), { kind: "error", reason: "cancelled", next: "/app" });
  assert.deepEqual(parseCallback("?next=%2Fapp", "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"),
    { kind: "error", reason: "expired", next: "/app" });
  assert.equal(parseCallback("?error=invalid_request&error_code=validation_failed&error_description=Unsupported+provider%3A+provider+is+not+enabled").kind, "error");
  assert.equal(parseCallback("?error=server_error&error_description=Unsupported+provider%3A+provider+is+not+enabled").reason, "provider_disabled");
});

test("failures map to a few plain reasons, each with friendly copy", () => {
  assert.equal(callbackError("validation_failed", "Unsupported provider: provider is not enabled"), "provider_disabled");
  assert.equal(callbackError("access_denied", "AADSTS65004: User declined to consent"), "cancelled");
  assert.equal(callbackError("otp_expired"), "expired");
  assert.equal(callbackError("flow_state_not_found", "invalid flow state, no valid flow state found"), "expired");
  assert.equal(callbackError(undefined, "invalid request: both auth code and code verifier should be non-empty"), "other_browser");
  assert.equal(callbackError("identity_already_exists", "Identity is already linked to another user"), "already_linked");
  assert.equal(callbackError("unexpected_failure", "boom"), "failed");
  assert.equal(CALLBACK_MESSAGE.provider_disabled, "This sign-in option isn't switched on yet. Use one of the other options below.");
  for (const m of Object.values(CALLBACK_MESSAGE)) assert.ok(!/\u2014|password/i.test(m), m);
});

test("a failed sign-in goes back to the page it started on, keeping the plan", () => {
  assert.equal(retryPath("signup", "provider_disabled", "/app?plan=app-pro&billing=annual"), "/signup?error=provider_disabled&next=%2Fapp%3Fplan%3Dapp-pro%26billing%3Dannual");
  assert.equal(retryPath("login", "cancelled", "/account"), "/login?error=cancelled");
  assert.equal(retryPath(undefined, "expired", "/dashboard"), "/login?error=expired&next=%2Fdashboard", "an email link opened in a new tab has no stored intent");
  assert.equal(retryPath("link", "already_linked", "/app/settings"), "/app/settings?auth_error=already_linked");
});

test("signup consent is carried across the provider redirect, without personal data, and expires", () => {
  const now = Date.parse("2026-10-06T12:00:00Z");
  const raw = pendingAuth("google", "signup", "2026-10-06T11:59:00.000Z", now);
  assert.deepEqual(JSON.parse(raw), { method: "google", intent: "signup", consentAt: "2026-10-06T11:59:00.000Z", at: now });
  assert.deepEqual(readPendingAuth(raw, now + 5 * 60_000), { method: "google", intent: "signup", consentAt: "2026-10-06T11:59:00.000Z", at: now });
  assert.equal(readPendingAuth(raw, now + 61 * 60_000), null, "stale after an hour");
  assert.equal(readPendingAuth(pendingAuth("apple", "signup", null, now), now), null, "retired provider");
  assert.equal(readPendingAuth("{not json", now), null);
  assert.equal(readPendingAuth(JSON.stringify({ method: "azure", intent: "login", consentAt: "yesterday", at: now }), now).consentAt, null, "a junk timestamp is not consent");
});

test("after sign-in: consent written once, asked for when missing, new sign-ups counted once", () => {
  const now = Date.parse("2026-10-06T12:00:00Z");
  const at = "2026-10-06T11:58:00.000Z";
  const fresh = { created_at: "2026-10-06T11:59:30Z", user_metadata: { full_name: "Ada" } };

  // New account from /signup via Google: consent carried in sessionStorage is written, sign-up counted.
  assert.deepEqual(afterSignIn(fresh, at, now), {
    update: { terms_accepted_at: at, aup_accepted_at: at, signup_recorded_at: "2026-10-06T12:00:00.000Z" }, needsConsent: false, trackSignUp: true,
  });
  // New account from an email link: consent was written at creation, so only the sign-up marker is added.
  const viaEmail = { created_at: "2026-10-06T11:20:00Z", user_metadata: { terms_accepted_at: at, aup_accepted_at: at } };
  assert.deepEqual(afterSignIn(viaEmail, null, now), { update: { signup_recorded_at: "2026-10-06T12:00:00.000Z" }, needsConsent: false, trackSignUp: true });
  // Someone new who pressed "Sign in" with Google: no consent yet, nothing counted until they agree.
  assert.deepEqual(afterSignIn(fresh, null, now), { update: null, needsConsent: true, trackSignUp: false });
  // Returning user: nothing to write, nothing counted, even if they ticked the box again on /signup.
  const returning = { created_at: "2026-09-01T10:00:00Z", user_metadata: { terms_accepted_at: "2026-09-01T10:00:00Z", signup_recorded_at: "2026-09-01T10:00:05Z" } };
  assert.deepEqual(afterSignIn(returning, at, now), { update: null, needsConsent: false, trackSignUp: false });
  // Signed in again within the window: already counted.
  assert.deepEqual(afterSignIn({ ...viaEmail, user_metadata: { ...viaEmail.user_metadata, signup_recorded_at: "2026-10-06T11:21:00Z" } }, null, now).trackSignUp, false);
  // An old account without consent (an early test user) is asked, and agreeing is not a new sign-up.
  const old = { created_at: "2026-09-20T10:00:00Z", user_metadata: {} };
  assert.equal(afterSignIn(old, null, now).needsConsent, true);
  assert.deepEqual(afterSignIn(old, at, now), { update: { terms_accepted_at: at, aup_accepted_at: at }, needsConsent: false, trackSignUp: false });
});

test("new-user detection uses the account's age and the sign-up marker only", () => {
  const now = Date.parse("2026-10-06T12:00:00Z");
  assert.equal(isNewUser({ created_at: new Date(now - 30_000).toISOString() }, now), true);
  assert.equal(isNewUser({ created_at: new Date(now - NEW_USER_WINDOW_MS - 1).toISOString() }, now), false);
  assert.equal(isNewUser({ created_at: new Date(now - 30_000).toISOString(), user_metadata: { signup_recorded_at: "x" } }, now), false);
  assert.equal(isNewUser({ created_at: null }, now), false);
  assert.equal(isNewUser({}, now), false);
});

test("untrusted callback and pending data stay bounded and cannot introduce arbitrary metadata", () => {
  const now = Date.parse("2026-10-06T20:00:00Z");
  assert.equal(parseCallback(`?code=${"x".repeat(8193)}`).kind, "none");
  assert.equal(parseCallback(`?token_hash=${"x".repeat(8193)}`).kind, "none");
  assert.equal(readPendingAuth("x".repeat(4097), now), null);
  const intent = JSON.parse(pendingAuth("azure", "signup", null, now));
  assert.equal(readPendingAuth(JSON.stringify({ ...intent, role: "admin" }), now), null);
  assert.equal(readPendingAuth(JSON.stringify({ ...intent, at: -1 }), now), null);
  assert.equal(isCallbackError("constructor"), false);
  assert.equal(isCallbackError("__proto__"), false);
  assert.equal(isCallbackError("cancelled"), true);
  assert.equal(retryPath("link", "failed", "//evil.example/app"), "/account?auth_error=failed");
});

test("the marketing-email choice rides along only where the box was shown", () => {
  const now = Date.parse("2026-10-10T12:00:00Z");
  assert.equal(readPendingAuth(pendingAuth("google", "signup", "2026-10-10T11:59:00.000Z", now, true), now).marketing, true);
  assert.equal(readPendingAuth(pendingAuth("azure", "signup", "2026-10-10T11:59:00.000Z", now, false), now).marketing, false);
  const none = readPendingAuth(pendingAuth("google", "signup", null, now), now);
  assert.equal("marketing" in none, false, "no box shown: no choice recorded, the default rule applies");
  assert.equal(readPendingAuth(JSON.stringify({ method: "google", intent: "signup", consentAt: null, at: now, marketing: "yes" }), now), null);
});
