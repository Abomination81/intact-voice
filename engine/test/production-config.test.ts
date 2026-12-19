import { test } from "node:test";
import assert from "node:assert/strict";
import { STRIPE_APP_PRICE_VARS, validateProductionEnv } from "../src/config.ts";

const valid = {
  NODE_ENV: "production", ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0",
  DATABASE_URL: "postgresql://unit:unit@db.invalid:5432/postgres", SUPABASE_URL: "https://unit.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "unit", OPENAI_API_KEY: "unit", WEBHOOK_SECRET_SALT: "x".repeat(32),
  APP_URL: "https://example.com", WEB_ORIGINS: "https://example.com,https://www.example.com",
  DETECT_URL: "http://100.64.0.2:8711", HUMANIZE_URL: "http://100.64.0.2:8080",
};
test("production refuses missing keys, development settings and partial Stripe setup", () => {
  assert.doesNotThrow(() => validateProductionEnv(valid));
  assert.throws(() => validateProductionEnv({ ...valid, OPENAI_API_KEY: "" }), /OPENAI_API_KEY/);
  assert.throws(() => validateProductionEnv({ ...valid, DETECT_SPAWN: "1" }), /remote GPU/);
  assert.throws(() => validateProductionEnv({ ...valid, WEBHOOK_SECRET_SALT: "dev-only-salt" }), /production secret/);
  assert.throws(() => validateProductionEnv({ ...valid, WEB_ORIGINS: "*" }), /explicit HTTPS/);
  assert.throws(() => validateProductionEnv({ ...valid, STRIPE_SECRET_KEY: "sk_test_unit" }), /Stripe requires/);
  const invalid = "invalid-credential-must-not-appear";
  for (const key of ["DATABASE_URL", "APP_URL", "SUPABASE_URL"]) {
    assert.throws(() => validateProductionEnv({ ...valid, [key]: invalid }), error => error instanceof Error && !error.message.includes(invalid));
  }
});

test("Stripe needs all six API plan prices (3 plans × monthly/annual)", async () => {
  const { STRIPE_PRICE_VARS } = await import("../src/config.ts");
  assert.deepEqual(STRIPE_PRICE_VARS, ["STRIPE_PRICE_API_BASIC_MONTHLY", "STRIPE_PRICE_API_BASIC_ANNUAL", "STRIPE_PRICE_API_PRO_MONTHLY", "STRIPE_PRICE_API_PRO_ANNUAL", "STRIPE_PRICE_API_ULTRA_MONTHLY", "STRIPE_PRICE_API_ULTRA_ANNUAL"]);
  const stripe = { STRIPE_SECRET_KEY: "sk_test_unit", STRIPE_WEBHOOK_SECRET: "whsec_unit", STRIPE_BILLING_MODE: "sandbox", STRIPE_ACCOUNT_ID: "acct_unit", STRIPE_PORTAL_CONFIGURATION: "bpc_api", ...Object.fromEntries(STRIPE_PRICE_VARS.map((k) => [k, "price_" + k.toLowerCase()])) };
  assert.doesNotThrow(() => validateProductionEnv({ ...valid, ...stripe }));
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, STRIPE_PRICE_API_PRO_ANNUAL: "" }), /STRIPE_PRICE_API_PRO_ANNUAL/);
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, STRIPE_BILLING_MODE: "" }), /explicit STRIPE_BILLING_MODE/);
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, STRIPE_BILLING_MODE: "live" }), error => error instanceof Error && /does not match/.test(error.message) && !error.message.includes(stripe.STRIPE_SECRET_KEY));
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, STRIPE_ACCOUNT_ID: "" }), /verified STRIPE_ACCOUNT_ID/);
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, STRIPE_PORTAL_CONFIGURATION: "" }), /API STRIPE_PORTAL_CONFIGURATION/);
  const app = Object.fromEntries(STRIPE_APP_PRICE_VARS.map(k => [k, "price_" + k.toLowerCase()]));
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, ...app }), /own STRIPE_PORTAL_CONFIGURATION_APP/);
  assert.throws(() => validateProductionEnv({ ...valid, ...stripe, ...app, STRIPE_PORTAL_CONFIGURATION_APP: stripe.STRIPE_PORTAL_CONFIGURATION }), /separate portal configurations/);
  assert.doesNotThrow(() => validateProductionEnv({ ...valid, ...stripe, ...app, STRIPE_PORTAL_CONFIGURATION_APP: "bpc_app" }));
});
