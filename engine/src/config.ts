/** Engine configuration from the environment. Secrets are read from env only, never logged. */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

export const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const env = (k: string, d?: string) => process.env[k] ?? d;

function databaseUrl() {
  if (!process.env.SUPABASE_DB_PASSWORD) return env("DATABASE_URL") || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  const url = new URL("postgresql://localhost:5432/postgres");
  const { DATABASE_HOST, DATABASE_USER } = process.env;
  if (!DATABASE_HOST || !DATABASE_USER) throw new Error("Set DATABASE_HOST and DATABASE_USER with SUPABASE_DB_PASSWORD.");
  url.hostname = DATABASE_HOST;
  url.username = DATABASE_USER;
  url.password = process.env.SUPABASE_DB_PASSWORD;
  url.searchParams.set("sslmode", "verify-full");
  return url.href;
}

export const config = {
  /** local = one model in memory at a time, workers spawned on demand (dev Mac). gpu = workers resident. */
  mode: (env("ENGINE_MODE", "local") as "local" | "gpu"),
  gpuProvider: env("GPU_PROVIDER", "private") as "private" | "vast",
  /** Requests the engine keeps in flight to the Vast gateway; match the gateway's GATEWAY_MAX_INFLIGHT. */
  vastGatewayMaxInflight: Math.max(1, Math.min(32, Number(env("VAST_GATEWAY_MAX_INFLIGHT", "4")))),
  port: Number(env("ENGINE_PORT", "8710")),
  detect: {
    url: env("DETECT_URL", "http://127.0.0.1:8711")!,
    spawn: env("DETECT_SPAWN", "1") === "1",
    python: env("PYTHON", "python3")!,
    script: resolve(ROOT, "workers/detect/server.py"),
  },
  humanize: {
    url: env("HUMANIZE_URL", "http://127.0.0.1:18765")!,
    spawn: env("HUMANIZE_SPAWN", "1") === "1",
    repo: "jialinyyzz/humanizer",
    revision: "4845f89d6750e5baac7baa644a7ffedc3a86b969",
    file: "humanizer-12b-Q8_0.gguf",
    gguf: env("HUMANIZE_GGUF"),
    promptFormat: resolve(ROOT, "workers/humanize/prompt_format.json"),
    parallel: Number(env("HUMANIZE_PARALLEL", "1")),
  },
  /**
   * GPU worker pool (engine/src/workers/pool.ts). WORKER_POOL (JSON) or WORKER_ENDPOINTS_FILE lists the endpoints; with
   * neither, DETECT_URL/HUMANIZE_URL form one endpoint exactly as before: "direct" (local spawn mode included), or
   * "vast-gateway" when GPU_PROVIDER=vast (the URLs then point at the private Vast gateway, deploy/VAST-SETUP.md).
   */
  workers: {
    poolJson: env("WORKER_POOL"),
    poolFile: env("WORKER_ENDPOINTS_FILE"),
    /** How long one GPU call may wait for a scaled-to-zero provider to start a worker before the job is deferred. */
    coldStartSeconds: Number(env("WORKER_COLD_START_SECONDS", "600")),
    /** Consecutive retryable failures that open an endpoint's circuit breaker, and its first cooldown. */
    breakerFailures: Number(env("WORKER_BREAKER_FAILURES", "3")),
    breakerCooldownSeconds: Number(env("WORKER_BREAKER_COOLDOWN_SECONDS", "30")),
  },
  luna: {
    apiKey: env("OPENAI_API_KEY"),
    perJobUsd: Number(env("LUNA_BUDGET_PER_JOB_USD", "0.25")),
  },
  /** Durable job leases and bounds (engine/src/jobs/runner.ts, durable.ts). */
  jobs: {
    /** A claimed job belongs to one process until its lease expires; the runner renews it every heartbeat. */
    leaseSeconds: Number(env("JOB_LEASE_SECONDS", "60")),
    heartbeatSeconds: Number(env("JOB_HEARTBEAT_SECONDS", "15")),
    /** Failed attempts (crashes, lease expiries, internal failures) before a job fails. Capacity waits don't count. */
    maxAttempts: Number(env("JOB_MAX_ATTEMPTS", "8")),
    /** A job still unfinished this long after it was created fails with capacity_unavailable; nothing is billed. */
    deadlineMinutes: Number(env("JOB_DEADLINE_MINUTES", "120")),
  },
  db: { url: databaseUrl() },
  supabase: {
    url: env("SUPABASE_URL", "http://127.0.0.1:54321")!,
    jwtSecret: env("SUPABASE_JWT_SECRET"),
  },
  webhookSecretSalt: env("WEBHOOK_SECRET_SALT", "dev-only-salt"),
};

/** The six Stripe Price ids: API plans × monthly/annual (see engine/src/billing.ts priceEnvName). */
export const STRIPE_PRICE_VARS = ["API_BASIC", "API_PRO", "API_ULTRA"].flatMap((p) => ["MONTHLY", "ANNUAL"].map((b) => `STRIPE_PRICE_${p}_${b}`));
/**
 * The eight web app Price ids (4 plans × monthly/annual). Optional as a set: with none, the web app is simply not for
 * sale (checkout offers only API plans); with some, all eight are required so no plan or period is missing.
 */
export const STRIPE_APP_PRICE_VARS = ["APP_BASIC", "APP_PRO", "APP_ULTRA", "APP_UNLIMITED"].flatMap((p) => ["MONTHLY", "ANNUAL"].map((b) => `STRIPE_PRICE_${p}_${b}`));

/** Refuse to accept real jobs with missing credentials or a local-development setup. */
export function validateProductionEnv(values: Record<string, string | undefined> = process.env) {
  if (values.NODE_ENV !== "production") return;
  const poolConfigured = !!(values.WORKER_POOL?.trim() || values.WORKER_ENDPOINTS_FILE?.trim());
  const required = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "OPENAI_API_KEY", "WEBHOOK_SECRET_SALT", "APP_URL", "WEB_ORIGINS", ...(poolConfigured ? [] : ["DETECT_URL", "HUMANIZE_URL"])];
  const missing = required.filter(key => !values[key]?.trim());
  if (!values.DATABASE_URL && !values.SUPABASE_DB_PASSWORD) missing.push("DATABASE_URL or SUPABASE_DB_PASSWORD");
  if (missing.length) throw new Error(`Missing production configuration: ${missing.join(", ")}`);
  if (values.ENGINE_MODE !== "gpu" || values.DETECT_SPAWN !== "0" || values.HUMANIZE_SPAWN !== "0") throw new Error("Production requires remote GPU workers with local spawning disabled.");
  if (values.GPU_PROVIDER && !["private", "vast"].includes(values.GPU_PROVIDER)) throw new Error("GPU_PROVIDER must be private or vast.");
  if (values.WEBHOOK_SECRET_SALT!.length < 32 || values.WEBHOOK_SECRET_SALT === "dev-only-salt") throw new Error("WEBHOOK_SECRET_SALT must be a production secret of at least 32 characters.");
  for (const key of ["SUPABASE_URL", "APP_URL"]) {
    let url: URL;
    try { url = new URL(values[key]!); } catch { throw new Error(`${key} must be a valid HTTPS URL.`); }
    if (url.protocol !== "https:") throw new Error(`${key} must use HTTPS in production.`);
  }
  if (values.WEB_ORIGINS!.split(",").some(origin => !origin.startsWith("https://") || origin.includes("*"))) throw new Error("WEB_ORIGINS must list explicit HTTPS origins.");
  if (values.DATABASE_URL && !values.SUPABASE_DB_PASSWORD) {
    let url: URL;
    let password: string;
    try { url = new URL(values.DATABASE_URL); password = decodeURIComponent(url.password); }
    catch { throw new Error("Invalid DATABASE_URL configuration. Credentials were not printed."); }
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error("DATABASE_URL must use the Postgres protocol.");
    if (/YOUR.PASSWORD/i.test(password)) throw new Error("DATABASE_URL still contains a password placeholder.");
  }
  if (values.STRIPE_SECRET_KEY && ["STRIPE_WEBHOOK_SECRET", ...STRIPE_PRICE_VARS].some(key => !values[key])) throw new Error(`Stripe requires STRIPE_WEBHOOK_SECRET and all six plan prices (${STRIPE_PRICE_VARS.join(", ")}) before billing is enabled.`);
  const appPrices = STRIPE_APP_PRICE_VARS.filter((key) => values[key]?.trim());
  if (appPrices.length && appPrices.length < STRIPE_APP_PRICE_VARS.length) throw new Error(`Web app billing needs all eight web app prices or none (missing ${STRIPE_APP_PRICE_VARS.filter((key) => !values[key]?.trim()).join(", ")}).`);
  if (values.STRIPE_SECRET_KEY) {
    const mode = values.STRIPE_BILLING_MODE;
    if (mode !== "sandbox" && mode !== "live") throw new Error("Stripe requires explicit STRIPE_BILLING_MODE=sandbox or live.");
    if (!new RegExp(`^(sk|rk)_${mode === "sandbox" ? "test" : "live"}_`).test(values.STRIPE_SECRET_KEY)) throw new Error("Stripe key does not match STRIPE_BILLING_MODE. Credentials were not printed.");
    if (!/^acct_[A-Za-z0-9]+$/.test(values.STRIPE_ACCOUNT_ID ?? "")) throw new Error("Stripe requires the verified STRIPE_ACCOUNT_ID for this billing mode.");
    if (!/^bpc_[A-Za-z0-9_]+$/.test(values.STRIPE_PORTAL_CONFIGURATION ?? "")) throw new Error("Stripe requires the API STRIPE_PORTAL_CONFIGURATION.");
    if (appPrices.length && !/^bpc_[A-Za-z0-9_]+$/.test(values.STRIPE_PORTAL_CONFIGURATION_APP ?? "")) throw new Error("Web app billing requires its own STRIPE_PORTAL_CONFIGURATION_APP.");
    if (appPrices.length && values.STRIPE_PORTAL_CONFIGURATION_APP === values.STRIPE_PORTAL_CONFIGURATION) throw new Error("API and web app billing require separate portal configurations.");
  }
  if (poolConfigured) {
    const pool = loadWorkerPool(values.WORKER_POOL, values.WORKER_ENDPOINTS_FILE)!;
    validateWorkerPool(pool, values);
    if (values.GPU_PROVIDER === "vast" && !pool.some((ep) => ep.provider === "vast-gateway")) throw new Error("GPU_PROVIDER=vast with a worker pool needs a vast-gateway endpoint in it.");
  }
}

// ---------------------------------------------------------------- GPU worker pool configuration

export type WorkKind = "humanize" | "detect";
export const WORK_KINDS: readonly WorkKind[] = ["humanize", "detect"];

/**
 * One GPU endpoint. Credentials are referenced by environment variable NAME (`tokenEnv`), never by value.
 *   direct  plain HTTP(S) to llama-server /completion and the detect worker /score (a Pod/instance behind TLS + bearer
 *           auth via workers/pod-gateway, or the private Tailscale host). `url` is a gateway base; `urls` per kind instead.
 *   runpod  RunPod Serverless queue endpoint `endpointId` (async /run + /status). Token: a RunPod API key.
 *   vast-gateway  the private CPU-side Vast gateway (workers/vast/gateway.py, deploy/docker-compose.vast.yml). Plain HTTP
 *           on the Docker network: `urls` per kind (e.g. http://vast-gateway:8712/detect and /humanize) or `url` = the
 *           gateway base (then /detect and /humanize are appended). The gateway holds the Vast key; no tokenEnv here.
 *           Cold start = the gateway's shared POST {detect}/prepare.
 */
export type EndpointConfig = {
  name: string;
  provider: "direct" | "runpod" | "vast-gateway";
  /** Work this endpoint serves; colocated humanize + detect per GPU by default. */
  kinds: WorkKind[];
  url?: string;
  urls?: Partial<Record<WorkKind, string>>;
  endpointId?: string;
  tokenEnv?: string;
  /** Concurrent atomic calls this engine sends to the endpoint. */
  maxInFlight: number;
  /** Lower tiers are used first; higher tiers only when lower ones are full, open or misconfigured. */
  priority: number;
  region?: string;
  /** Provider API base override (staging, tests). */
  apiBase?: string;
};

const ENDPOINT_FIELDS = new Set(["name", "provider", "kinds", "url", "urls", "endpointId", "tokenEnv", "maxInFlight", "priority", "region", "apiBase"]);

/** Parse and normalise a pool definition. Errors name the field, never a credential. */
export function parseWorkerPool(raw: unknown): EndpointConfig[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { endpoints?: unknown }).endpoints) ? (raw as { endpoints: unknown[] }).endpoints : null;
  if (!list || !list.length) throw new Error("WORKER_POOL must be a non-empty JSON array of endpoints (or {\"endpoints\": [...]}).");
  const names = new Set<string>();
  return list.map((item, i) => {
    if (!item || typeof item !== "object") throw new Error(`WORKER_POOL[${i}] must be an object.`);
    const e = item as Record<string, unknown>;
    if (e.provider === "vast") throw new Error(`WORKER_POOL[${i}]: Vast runs through the private gateway: use provider "vast-gateway" with its URL (deploy/VAST-SETUP.md).`);
    const unknown = Object.keys(e).filter((k) => !ENDPOINT_FIELDS.has(k));
    if (unknown.length) throw new Error(`WORKER_POOL[${i}] has unknown field(s): ${unknown.join(", ")}. Credentials go in environment variables named by tokenEnv.`);
    const str = (k: string) => (typeof e[k] === "string" && (e[k] as string).trim() ? (e[k] as string).trim() : undefined);
    const name = str("name");
    if (!name || !/^[\w.-]{1,64}$/.test(name)) throw new Error(`WORKER_POOL[${i}].name must be 1-64 letters, digits, '.', '_' or '-'.`);
    if (names.has(name)) throw new Error(`WORKER_POOL has two endpoints named ${name}.`);
    names.add(name);
    const provider = e.provider;
    if (provider !== "direct" && provider !== "runpod" && provider !== "vast-gateway") throw new Error(`WORKER_POOL ${name}: provider must be direct, runpod or vast-gateway.`);
    const kinds = (e.kinds ?? WORK_KINDS) as unknown;
    if (!Array.isArray(kinds) || !kinds.length || kinds.some((k) => !WORK_KINDS.includes(k as WorkKind))) throw new Error(`WORKER_POOL ${name}: kinds must list humanize and/or detect.`);
    const num = (k: string, d: number, min: number) => {
      const v = e[k] ?? d;
      if (typeof v !== "number" || !Number.isFinite(v) || v < min) throw new Error(`WORKER_POOL ${name}: ${k} must be a number >= ${min}.`);
      return v;
    };
    const urls = e.urls && typeof e.urls === "object" ? Object.fromEntries(Object.entries(e.urls as Record<string, unknown>).filter(([k, v]) => WORK_KINDS.includes(k as WorkKind) && typeof v === "string")) as Partial<Record<WorkKind, string>> : undefined;
    const tokenEnv = str("tokenEnv");
    if (tokenEnv && !/^[A-Z_][A-Z0-9_]*$/.test(tokenEnv)) throw new Error(`WORKER_POOL ${name}: tokenEnv must be an environment variable NAME (A-Z, 0-9, _), not a credential.`);
    const out: EndpointConfig = {
      name, provider, kinds: [...new Set(kinds as WorkKind[])], tokenEnv,
      maxInFlight: Math.floor(num("maxInFlight", 4, 1)), priority: num("priority", 0, 0),
      url: str("url"), urls, endpointId: str("endpointId"), region: str("region"), apiBase: str("apiBase"),
    };
    if (provider === "direct" && !out.url && !out.kinds.every((k) => out.urls?.[k])) throw new Error(`WORKER_POOL ${name}: direct endpoints need url (gateway base) or urls for each kind.`);
    if (provider === "runpod" && (!out.endpointId || !/^[\w-]+$/.test(out.endpointId))) throw new Error(`WORKER_POOL ${name}: runpod endpoints need endpointId.`);
    if (provider === "vast-gateway") {
      if (!out.urls && out.url) out.urls = { humanize: out.url.replace(/\/+$/, "") + "/humanize", detect: out.url.replace(/\/+$/, "") + "/detect" };
      if (!out.kinds.every((k) => out.urls?.[k])) throw new Error(`WORKER_POOL ${name}: vast-gateway endpoints need url (gateway base) or urls for each kind.`);
      if (tokenEnv) throw new Error(`WORKER_POOL ${name}: vast-gateway takes no tokenEnv; the gateway holds the Vast key (VAST_API_KEY).`);
    }
    if (provider === "runpod" && !tokenEnv) throw new Error(`WORKER_POOL ${name}: ${provider} endpoints need tokenEnv (the NAME of the variable holding the API key).`);
    for (const u of [out.url, ...Object.values(out.urls ?? {}), out.apiBase].filter(Boolean) as string[]) {
      let parsed: URL;
      try { parsed = new URL(u); } catch { throw new Error(`WORKER_POOL ${name}: invalid URL.`); }
      if (parsed.username || parsed.password || parsed.search) throw new Error(`WORKER_POOL ${name}: URLs must not carry credentials or query strings; use tokenEnv.`);
    }
    return out;
  });
}

/** WORKER_POOL wins over WORKER_ENDPOINTS_FILE; null means legacy DETECT_URL/HUMANIZE_URL mode. */
export function loadWorkerPool(json = config.workers.poolJson, file = config.workers.poolFile): EndpointConfig[] | null {
  if (json?.trim()) {
    let raw: unknown;
    try { raw = JSON.parse(json); } catch { throw new Error("WORKER_POOL is not valid JSON."); }
    return parseWorkerPool(raw);
  }
  if (file?.trim()) {
    let raw: unknown;
    try { raw = JSON.parse(readFileSync(file, "utf8")); } catch { throw new Error("WORKER_ENDPOINTS_FILE could not be read as JSON."); }
    return parseWorkerPool(raw);
  }
  return null;
}

const privateHost = (host: string) => !host.includes(".") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host) || host === "localhost" || host.endsWith(".ts.net") || host.endsWith(".internal");

/** Production rules: credentials present (checked by name only), TLS or a private network for direct workers. */
export function validateWorkerPool(pool: EndpointConfig[], values: Record<string, string | undefined>) {
  for (const ep of pool) {
    if (ep.tokenEnv && !values[ep.tokenEnv]?.trim()) throw new Error(`Worker endpoint ${ep.name}: environment variable ${ep.tokenEnv} is not set.`);
    if (ep.provider === "direct") for (const u of [ep.url, ...Object.values(ep.urls ?? {})].filter(Boolean) as string[]) {
      const url = new URL(u);
      if (url.protocol !== "https:" && !privateHost(url.hostname)) throw new Error(`Worker endpoint ${ep.name}: a public direct worker must use HTTPS.`);
      if (url.protocol === "https:" && !privateHost(url.hostname) && !ep.tokenEnv) throw new Error(`Worker endpoint ${ep.name}: a public direct worker needs bearer auth (tokenEnv).`);
    }
    if (ep.provider === "vast-gateway") for (const u of Object.values(ep.urls ?? {}) as string[]) {
      if (!privateHost(new URL(u).hostname)) throw new Error(`Worker endpoint ${ep.name}: the Vast gateway must stay on the private Docker network (it is never published).`);
    }
  }
  if (!WORK_KINDS.every((k) => pool.some((ep) => ep.kinds.includes(k)))) throw new Error("The worker pool must serve both humanize and detect.");
}
