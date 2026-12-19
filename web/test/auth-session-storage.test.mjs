import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { authSessionStorage } from "../src/lib/auth-session-storage.ts";

test("the real SDK can exchange PKCE and persist its session without provider API tokens", async () => {
  const values = new Map();
  const storage = authSessionStorage({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) });
  const sb = createClient("https://auth.example.test", "fixture-public-key", { auth: { storageKey: "fixture-auth", storage, flowType: "pkce", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: async (input, init) => {
    assert.equal(new URL(input).pathname, "/auth/v1/token");
    const body = JSON.parse(init.body);
    assert.equal(body.auth_code, "fixture-code");
    assert.equal(body.code_verifier, JSON.parse(values.get("fixture-auth-code-verifier")));
    return new Response(JSON.stringify({ access_token: "fixture-supabase-access", refresh_token: "fixture-supabase-refresh", provider_token: "fixture-google-access", provider_refresh_token: "fixture-google-refresh", expires_in: 3600, token_type: "bearer", user: { id: "fixture-user", aud: "authenticated", created_at: "2026-10-06T20:00:00Z", user_metadata: {}, app_metadata: {} } }), { headers: { "Content-Type": "application/json" } });
  } } });
  const start = await sb.auth.signInWithOAuth({ provider: "google", options: { skipBrowserRedirect: true } });
  assert.equal(start.error, null);
  const url = new URL(start.data.url);
  const verifier = JSON.parse(values.get("fixture-auth-code-verifier"));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  assert.equal(url.searchParams.get("code_challenge"), Buffer.from(hash).toString("base64url"));
  assert.equal((await sb.auth.exchangeCodeForSession("fixture-code")).error, null);
  const stored = JSON.parse(values.get("fixture-auth"));
  assert.equal(stored.access_token, "fixture-supabase-access");
  assert.equal(stored.refresh_token, "fixture-supabase-refresh");
  assert.equal(stored.user.id, "fixture-user");
  assert.equal(Object.hasOwn(stored, "provider_token"), false);
  assert.equal(Object.hasOwn(stored, "provider_refresh_token"), false);
  assert.equal((await sb.auth.getSession()).data.session.user.id, "fixture-user");
  sb.auth.stopAutoRefresh();
});
