/**
 * Typed client for the engine API.
 *   Dashboard routes  `${API_BASE}/dashboard/v1/*`  Authorization: Bearer <Supabase access token>, X-Env: test|live
 *   Web app routes    `${API_BASE}/app/v1/*`        the same session; the web app's own plan, allowance and billing
 *   Public routes     `${API_BASE}/v1/*`            Authorization: Bearer sk_test_…|sk_live_… (docs "Try it")
 * Shapes come from the shared `contract` package; errors are thrown as ApiClientError with the documented fields.
 * Tokens and keys only ever travel in headers, never in URLs.
 */
import type { z } from "zod";
import type {
  AppAccount, AppAccountUpdate as AppAccountUpdateSchema, AppActivity, AppUsage,
  ApiKey as ApiKeySchema, ApiKeyCreate as ApiKeyCreateSchema, BillingCheckout as BillingCheckoutSchema, BillingStatus as BillingStatusSchema,
  ChangedFact as ChangedFactSchema, DetectRequest, Detection, Job, JobEvent,
  RequestLog as RequestLogSchema, Rewrite, RewriteRequest, Voice, VoiceCreateRequest, WebhookEndpoint as WebhookEndpointSchema,
  WebhookEndpointCreate as WebhookEndpointCreateSchema, Workspace as WorkspaceSchema, WorkspaceUpdate as WorkspaceUpdateSchema,
} from "contract";

export type { AppAccount, AppActivity, AppUsage, Detection, Job, JobEvent, Rewrite, Voice };
export type AppAccountUpdate = z.input<typeof AppAccountUpdateSchema>;
export type Env = "test" | "live";
export type Workspace = z.infer<typeof WorkspaceSchema>;
export type WorkspaceUpdate = z.input<typeof WorkspaceUpdateSchema>;
export type BillingStatus = z.infer<typeof BillingStatusSchema>;
export type BillingCheckout = z.input<typeof BillingCheckoutSchema>;
export type ApiKey = z.infer<typeof ApiKeySchema>;
export type ApiKeyCreate = z.input<typeof ApiKeyCreateSchema>;
export type RequestLog = z.infer<typeof RequestLogSchema>;
export type WebhookEndpoint = z.infer<typeof WebhookEndpointSchema>;
export type WebhookEndpointCreate = z.input<typeof WebhookEndpointCreateSchema>;
export type WebhookEndpointUpdate = { url?: string; events?: WebhookEndpointCreate["events"]; enabled?: boolean };
export type ChangedFact = z.infer<typeof ChangedFactSchema>;
/** Request bodies as callers write them (defaults filled in by the server). */
export type RewriteInput = z.input<typeof RewriteRequest>;
export type DetectInput = z.input<typeof DetectRequest>;
export type VoiceInput = z.input<typeof VoiceCreateRequest>;

export type List<T> = { object: "list"; data: T[]; has_more?: boolean };
/** words: words processed; allowance_words: what they drew from the plan allowance (Detect counts 1 per 5 scanned). */
export type UsageRow = { bucket: string; requests: number; words: number; allowance_words: number };
export type UsageList = List<UsageRow> & { balance: { plan_words_remaining: number; overage_words: number; overage_usd: number } };
/** One row of GET /dashboard/v1/usage/daily. */
export type UsageDay = {
  date: string; requests: number; rewrite_words: number; detect_words: number; allowance_words: number;
  rewrite_p50_ms: number; rewrite_p95_ms: number; detect_p50_ms: number; detect_p95_ms: number;
  errors_422: number; errors_429: number; errors_4xx: number; errors_5xx: number;
};
export type WebhookDelivery = { id: string; url: string; event_type: string; status: "pending" | "delivered" | "failed"; attempts: number; last_status: number | null; last_error: string | null; created: number };
export type Deleted = { id: string; object: string; deleted: true };

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://127.0.0.1:8710").replace(/\/+$/, "");

// ---------------------------------------------------------------- errors

export class ApiClientError extends Error {
  status: number; type: string; code: string; request_id: string | null; param?: string; doc_url?: string;
  changed_facts?: ChangedFact[]; retryAfter?: number;
  constructor(init: { status: number; type?: string; code: string; message: string; request_id?: string | null; param?: string; doc_url?: string; changed_facts?: ChangedFact[]; retryAfter?: number }) {
    super(init.message);
    this.name = "ApiClientError";
    this.status = init.status; this.type = init.type ?? "api_error"; this.code = init.code; this.request_id = init.request_id ?? null;
    this.param = init.param; this.doc_url = init.doc_url; this.changed_facts = init.changed_facts; this.retryAfter = init.retryAfter;
  }
  /** Builds an error from a job's `error` object (async failures carry the same shape). */
  static fromJobError(err: NonNullable<Job["error"]>, status = 422) {
    return new ApiClientError({ status, type: err.type, code: err.code, message: err.message, request_id: err.request_id, param: err.param, doc_url: err.doc_url, changed_facts: err.changed_facts });
  }
}

export const isApiError = (e: unknown): e is ApiClientError => e instanceof ApiClientError;

/** Turns anything thrown into an ApiClientError so views can render one error shape. */
export function toApiError(e: unknown): ApiClientError {
  if (e instanceof ApiClientError) return e;
  if (e instanceof DOMException && e.name === "AbortError") return new ApiClientError({ status: 0, code: "aborted", message: "Request cancelled." });
  return new ApiClientError({ status: 0, code: "network_error", message: `Couldn't reach the API at ${API_BASE}. Is the engine running?` });
}

async function errorFrom(res: Response): Promise<ApiClientError> {
  const rid = res.headers.get("x-request-id");
  const retry = Number(res.headers.get("retry-after")) || undefined;
  let body: unknown = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  const err = (body as { error?: Record<string, unknown> } | null)?.error;
  if (err && typeof err.code === "string") {
    return new ApiClientError({
      status: res.status, type: String(err.type ?? "api_error"), code: err.code, message: String(err.message ?? res.statusText),
      request_id: (err.request_id as string) ?? rid, param: err.param as string | undefined, doc_url: err.doc_url as string | undefined,
      changed_facts: err.changed_facts as ChangedFact[] | undefined, retryAfter: retry,
    });
  }
  return new ApiClientError({ status: res.status, code: res.status >= 500 ? "internal_error" : "invalid_request", message: `HTTP ${res.status} ${res.statusText}`, request_id: rid, retryAfter: retry });
}

// ---------------------------------------------------------------- transport

type Query = Record<string, string | number | boolean | undefined | null>;
type Req = { method?: "GET" | "POST" | "PATCH" | "DELETE"; query?: Query; body?: unknown; env?: Env; signal?: AbortSignal; headers?: Record<string, string> };

const qs = (q?: Query) => {
  if (!q) return "";
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

async function send(url: string, token: string, r: Req): Promise<Response> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}`, ...(r.env ? { "x-env": r.env } : {}), ...r.headers };
  if (r.body !== undefined) headers["content-type"] = "application/json";
  try {
    return await fetch(url, { method: r.method ?? "GET", headers, body: r.body === undefined ? undefined : JSON.stringify(r.body), signal: r.signal, cache: "no-store" });
  } catch (e) {
    throw toApiError(e);
  }
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

// ---------------------------------------------------------------- server-sent events

type SseMessage = { event: string; data: string; id?: string };

/** Reads an SSE response body and yields messages. Comment lines (": ping") are skipped. */
async function* readSse(res: Response): AsyncGenerator<SseMessage> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += value.replace(/\r\n?/g, "\n");
      let cut: number;
      while ((cut = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const msg: SseMessage = { event: "message", data: "" };
        const data: string[] = [];
        for (const line of block.split("\n")) {
          if (!line || line.startsWith(":")) continue;
          const i = line.indexOf(":");
          const field = i < 0 ? line : line.slice(0, i);
          const val = i < 0 ? "" : line.slice(i + 1).replace(/^ /, "");
          if (field === "event") msg.event = val;
          else if (field === "data") data.push(val);
          else if (field === "id") msg.id = val;
        }
        if (!data.length) continue;
        msg.data = data.join("\n");
        yield msg;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export type StreamOpts = { onEvent?: (e: JobEvent) => void; signal?: AbortSignal; env?: Env };

/**
 * Follows a job's event stream and resolves with the finished job. EventSource can't send an Authorization
 * header, so this uses fetch + a stream reader. Reconnects with Last-Event-ID if the stream drops, then falls back
 * to polling.
 */
async function followJob(base: string, token: () => Promise<string>, jobId: string, opts: StreamOpts, getJob: () => Promise<Job>): Promise<Job> {
  let lastId: string | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (opts.signal?.aborted) throw toApiError(new DOMException("aborted", "AbortError"));
    let res: Response;
    try {
      res = await send(`${base}/jobs/${encodeURIComponent(jobId)}/events`, await token(), { env: opts.env, signal: opts.signal, headers: { accept: "text/event-stream", ...(lastId ? { "last-event-id": lastId } : {}) } });
      if (res.status === 429) { await res.body?.cancel(); await sleep(1500, opts.signal); continue; }
    } catch (e) {
      if (toApiError(e).code === "aborted") throw toApiError(e);
      continue;
    }
    if (!res.ok) throw await errorFrom(res);
    try {
      for await (const m of readSse(res)) {
        if (m.id) lastId = m.id;
        if (m.event === "job") return JSON.parse(m.data) as Job;
        try { opts.onEvent?.(JSON.parse(m.data) as JobEvent); } catch { /* ignore a malformed event */ }
      }
    } catch (e) {
      if (opts.signal?.aborted) throw toApiError(e);
    }
  }
  // Stream kept dropping: poll until the job finishes.
  for (;;) {
    const job = await getJob();
    if (job.status === "succeeded" || job.status === "failed") return job;
    await new Promise<void>((r, j) => {
      const t = setTimeout(r, 2000);
      opts.signal?.addEventListener("abort", () => { clearTimeout(t); j(toApiError(new DOMException("aborted", "AbortError"))); }, { once: true });
    });
  }
}

// ---------------------------------------------------------------- dashboard client

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((r, j) => {
  const t = setTimeout(r, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); j(toApiError(new DOMException("aborted", "AbortError"))); }, { once: true });
});

export type DashboardClient = ReturnType<typeof createDashboardClient>;

/**
 * `getToken` returns the Supabase access token (throws when signed out); `getEnv` returns the dashboard's current
 * mode. Every call can override the mode with `{ env }`.
 */
export function createDashboardClient(getToken: () => Promise<string>, getEnv: () => Env, onUnauthorized?: () => void) {
  const base = `${API_BASE}/dashboard/v1`;
  /** Dashboard GETs are not rate limited; writes are, so a write answered 429 (never processed) is retried briefly. */
  const call = async <T,>(path: string, r: Req = {}): Promise<T> => {
    const env = r.env ?? getEnv();
    for (let attempt = 0; ; attempt++) {
      const res = await send(base + path + qs(r.query), await getToken(), { ...r, env });
      if (res.status === 429 && (r.method ?? "GET") !== "GET" && attempt < 2) {
        await res.body?.cancel();
        await sleep(Math.min(10, Number(res.headers.get("retry-after")) || 2) * 1000, r.signal);
        continue;
      }
      if (res.status === 401) onUnauthorized?.();
      return json<T>(res);
    }
  };
  type O = { env?: Env; signal?: AbortSignal };

  const api = {
    // workspace
    workspace: (o: O = {}) => call<Workspace>("/workspace", o),
    updateWorkspace: (patch: WorkspaceUpdate, o: O = {}) => call<Workspace>("/workspace", { ...o, method: "PATCH", body: patch }),
    // billing (Stripe; enabled only when the server has a Stripe key). Plans: API plans, monthly or annual.
    billing: (o: O = {}) => call<BillingStatus>("/billing", o),
    checkout: (body: BillingCheckout, o: O = {}) => call<{ id: string; url: string }>("/billing/checkout", { ...o, method: "POST", body }),
    /** Pay as you go: opt in/out and the monthly spend cap. */
    setOverage: (overage: NonNullable<WorkspaceUpdate["overage"]>, o: O = {}) => call<Workspace>("/workspace", { ...o, method: "PATCH", body: { overage } }),
    billingPortal: (o: O = {}) => call<{ url: string }>("/billing/portal", { ...o, method: "POST" }),
    // keys
    keys: (o: O = {}) => call<List<ApiKey>>("/keys", o),
    createKey: (body: ApiKeyCreate, o: O = {}) => call<ApiKey>("/keys", { ...o, method: "POST", body }),
    revokeKey: (id: string, o: O = {}) => call<ApiKey>(`/keys/${encodeURIComponent(id)}`, { ...o, method: "DELETE" }),
    // logs
    requests: (q: { limit?: number; before?: string; status?: "ok" | "error"; endpoint?: string; key_id?: string; env?: Env } = {}, o: O = {}) =>
      call<List<RequestLog>>("/requests", { ...o, query: q }),
    request: (id: string, o: O = {}) => call<RequestLog>(`/requests/${encodeURIComponent(id)}`, o),
    // usage
    usage: (q: { start?: string; end?: string; group_by?: "day" | "endpoint" | "key"; key_id?: string } = {}, o: O = {}) => call<UsageList>("/usage", { ...o, query: q }),
    usageDaily: (q: { start?: string; end?: string } = {}, o: O = {}) => call<{ object: "list"; env: Env; data: UsageDay[] }>("/usage/daily", { ...o, query: q }),
    // jobs
    jobs: (q: { limit?: number } = {}, o: O = {}) => call<List<Job>>("/jobs", { ...o, query: q }),
    job: (id: string, o: O = {}) => call<Job>(`/jobs/${encodeURIComponent(id)}`, o),
    /** Streams `job.*` events to `onEvent` and resolves with the finished job. */
    streamJob: (id: string, opts: StreamOpts = {}) =>
      followJob(base, getToken, id, { ...opts, env: opts.env ?? getEnv() }, () => api.job(id, { env: opts.env, signal: opts.signal })),
    // playground
    rewrite: (body: RewriteInput, o: O = {}) => call<Job | Rewrite>("/rewrite", { ...o, method: "POST", body }),
    detect: (body: DetectInput, o: O = {}) => call<Detection | Job>("/detect", { ...o, method: "POST", body }),
    // voices
    voices: (o: O = {}) => call<List<Voice>>("/voices", o),
    voice: (id: string, o: O = {}) => call<Voice>(`/voices/${encodeURIComponent(id)}`, o),
    createVoice: (body: VoiceInput, o: O = {}) => call<Voice>("/voices", { ...o, method: "POST", body }),
    deleteVoice: (id: string, o: O = {}) => call<Deleted>(`/voices/${encodeURIComponent(id)}`, { ...o, method: "DELETE" }),
    // webhooks
    webhooks: (o: O = {}) => call<List<WebhookEndpoint>>("/webhooks", o),
    createWebhook: (body: WebhookEndpointCreate, o: O = {}) => call<WebhookEndpoint>("/webhooks", { ...o, method: "POST", body }),
    updateWebhook: (id: string, patch: WebhookEndpointUpdate, o: O = {}) => call<WebhookEndpoint>(`/webhooks/${encodeURIComponent(id)}`, { ...o, method: "PATCH", body: patch }),
    testWebhook: (id: string, o: O = {}) => call<{ id: string; object: "webhook_test"; queued: true }>(`/webhooks/${encodeURIComponent(id)}/test`, { ...o, method: "POST" }),
    rotateWebhookSecret: (o: O = {}) => call<{ webhook_secret: string }>("/webhook-secret/rotate", { ...o, method: "POST" }),
    deleteWebhook: (id: string, o: O = {}) => call<Deleted>(`/webhooks/${encodeURIComponent(id)}`, { ...o, method: "DELETE" }),
    webhookDeliveries: (o: O = {}) => call<List<WebhookDelivery>>("/webhook-deliveries", o),
  };
  return api;
}

// ---------------------------------------------------------------- web app client

export type AppClient = ReturnType<typeof createAppClient>;

/**
 * The web app's routes (`/app/v1`). Rewrite and Detect always answer with a job; `streamJob` follows its events and
 * resolves with the finished job, whose result is then deleted on the server (fetch it once, keep it in the page).
 * `getEnv` is "live" except in a development sandbox.
 */
export function createAppClient(getToken: () => Promise<string>, getEnv: () => Env = () => "live", onUnauthorized?: () => void) {
  const base = `${API_BASE}/app/v1`;
  const call = async <T,>(path: string, r: Req = {}): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      const res = await send(base + path + qs(r.query), await getToken(), { ...r, env: r.env ?? getEnv() });
      if (res.status === 429 && (r.method ?? "GET") !== "GET" && attempt < 2) {
        await res.body?.cancel();
        await sleep(Math.min(10, Number(res.headers.get("retry-after")) || 2) * 1000, r.signal);
        continue;
      }
      if (res.status === 401) onUnauthorized?.();
      return json<T>(res);
    }
  };
  type O = { signal?: AbortSignal };
  const api = {
    account: (o: O = {}) => call<AppAccount>("/account", o),
    /** Pay as you go for the web app: opt in/out and the monthly cap ($10, $20, $50, $100). */
    setOverage: (overage: AppAccountUpdate["overage"], o: O = {}) => call<AppAccount>("/account", { ...o, method: "PATCH", body: { overage } }),
    usage: (o: O = {}) => call<AppUsage>("/usage", o),
    activity: (q: { limit?: number; before?: string } = {}, o: O = {}) => call<List<AppActivity>>("/activity", { ...o, query: q }),
    rewrite: (body: RewriteInput, o: O = {}) => call<Job>("/rewrite", { ...o, method: "POST", body }),
    detect: (body: DetectInput, o: O = {}) => call<Job>("/detect", { ...o, method: "POST", body }),
    job: (id: string, o: O = {}) => call<Job>(`/jobs/${encodeURIComponent(id)}`, o),
    streamJob: (id: string, opts: Omit<StreamOpts, "env"> = {}) => followJob(base, getToken, id, { ...opts, env: getEnv() }, () => api.job(id, { signal: opts.signal })),
    voices: (o: O = {}) => call<List<Voice>>("/voices", o),
    createVoice: (body: VoiceInput, o: O = {}) => call<Voice>("/voices", { ...o, method: "POST", body }),
    deleteVoice: (id: string, o: O = {}) => call<Deleted>(`/voices/${encodeURIComponent(id)}`, { ...o, method: "DELETE" }),
    billing: (o: O = {}) => call<BillingStatus>("/billing", o),
    checkout: (body: BillingCheckout, o: O = {}) => call<{ id: string; url: string }>("/billing/checkout", { ...o, method: "POST", body }),
    billingPortal: (o: O = {}) => call<{ url: string }>("/billing/portal", { ...o, method: "POST" }),
  };
  return api;
}

// ---------------------------------------------------------------- public API (docs "Try it")

export type PublicResult = { status: number; ms: number; bytes: number; body: unknown; requestId: string | null };

/** Calls a public `/v1` route with an API key and returns the raw response (errors included) for display. */
export async function callPublic(key: string, method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<PublicResult> {
  const t0 = performance.now();
  const res = await send(`${API_BASE}/v1${path}`, key, { method: method as Req["method"], body, signal });
  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* keep text */ }
  return { status: res.status, ms: Math.round(performance.now() - t0), bytes: text.length, body: parsed, requestId: res.headers.get("x-request-id") };
}
