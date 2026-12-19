/** Temporary, opt-in rewrite diagnostics. Private files survive failed jobs; no request text goes to stdout. */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID, createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { resolve, isAbsolute, join } from "node:path";

const context = new AsyncLocalStorage<RewriteDiagnostics>();
const MAX_BYTES = 8 * 1024 * 1024;
const safeError = (error: unknown, depth = 0): Record<string, unknown> => {
  const e = error as { name?: string; message?: string; kind?: string; status?: number; code?: unknown; diagnosticReason?: string; cause?: unknown; stack?: string } | null;
  const http = /^Provider returned HTTP ([1-5]\d\d); no automatic retry\.$/.exec(e?.message ?? "");
  const providerFailures: Record<string, string> = {
    "Provider request cancelled or timed out; no automatic retry.": "timeout_or_cancelled",
    "Provider network request failed; no automatic retry.": "network",
    "Provider returned invalid JSON.": "invalid_json",
    "Luna response incomplete": "incomplete_response",
    "Model returned invalid structured output.": "invalid_structured_output",
    "Model returned no usable final answer.": "missing_final_answer",
    "Model response was incomplete or refused; candidate was not accepted.": "incomplete_response",
  };
  return { name: e?.name ?? "Error", code: typeof e?.code === "string" ? e.code : null,
    http_status: e?.status && e.status >= 100 && e.status <= 599 ? e.status : http ? Number(http[1]) : null,
    provider_failure: e?.kind && /^[a-z_]{1,40}$/.test(e.kind) ? e.kind : providerFailures[e?.message ?? ""] ?? null,
    reason: ["writing_not_publishable", "excessive_fragments", "signals_not_improved"].includes(e?.diagnosticReason ?? "") ? e!.diagnosticReason : null,
    // Error messages can contain provider bodies or credentials. Keep the call sites, never arbitrary messages.
    stack: e?.stack?.split("\n").slice(1, 12).filter(line => /^\s+at /.test(line)),
    ...(e?.cause && depth < 3 ? { cause: safeError(e.cause, depth + 1) } : {}) };
};

/** Defense in depth: call bodies normally have no credentials, but never retain one accidentally added later. */
export function redactDiagnostics(value: unknown): unknown {
  const secrets = Object.entries(process.env).filter(([key, val]) => /secret|password|api_?key|access_?token|database_url/i.test(key) && val && val.length >= 8).map(([, val]) => val!);
  const scrub = (v: unknown): unknown => {
    if (typeof v === "string") {
      for (const secret of secrets) v = (v as string).split(secret).join("[REDACTED]");
      return (v as string).replace(/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+|\bsk-[A-Za-z0-9_-]{12,}|Bearer\s+[^\s"']+/g, "[REDACTED]");
    }
    if (Array.isArray(v)) return v.map(scrub);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([key, x]) =>
      [key, /authorization|password|secret|api_?key|access_?token|cookie|headers|provider_?ref/i.test(key) ? "[REDACTED]" : scrub(x)]));
    return v;
  };
  return scrub(value);
}

export class RewriteDiagnostics {
  readonly id = randomUUID();
  readonly text: boolean;
  readonly path: string;
  private bytes = 0;
  private sequence = 0;
  private failed = false;
  stage = "start";

  constructor(directory: string, includeText = false, retentionHours = 24) {
    if (!isAbsolute(directory)) throw new Error("REWRITE_DIAGNOSTICS_DIR must be an absolute private directory");
    this.text = includeText;
    const dir = resolve(directory);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const hours = Number.isFinite(retentionHours) ? Math.max(1, Math.min(168, retentionHours)) : 24;
    const cutoff = Date.now() - hours * 3600_000;
    for (const name of readdirSync(dir)) {
      if (!/^rewrite-[a-f0-9-]+\.jsonl$/.test(name)) continue;
      const file = join(dir, name);
      try { if (statSync(file).mtimeMs < cutoff) unlinkSync(file); } catch { /* another process may have pruned it */ }
    }
    this.path = join(dir, `rewrite-${this.id}.jsonl`);
  }

  record(event: string, data: Record<string, unknown> = {}, terminal = false) {
    if (this.failed) return;
    // Reserve room for the terminal failure even when a large document exhausts the capture limit.
    if (this.bytes >= MAX_BYTES - 16_384 && !terminal) return;
    let line: string;
    try { line = JSON.stringify(redactDiagnostics({ time: new Date().toISOString(), run_id: this.id, sequence: this.sequence++, stage: this.stage, event, ...data })) + "\n"; }
    catch { return; } // Diagnostics must never turn an otherwise successful provider call into a job failure.
    if (this.bytes + Buffer.byteLength(line) > MAX_BYTES && !terminal) {
      this.record("capture.limit", { limit_bytes: MAX_BYTES }, true); this.bytes = MAX_BYTES; return;
    }
    try { appendFileSync(this.path, line, { encoding: "utf8", mode: 0o600 }); this.bytes += Buffer.byteLength(line); }
    catch { this.failed = true; console.warn(JSON.stringify({ event: "rewrite.diagnostics_unavailable", run_id: this.id })); }
  }

  snapshot(label: string, value: unknown) {
    let json: string;
    try { json = JSON.stringify(value ?? null); }
    catch { this.record("capture.serialization_failed", { label }); return; }
    this.record("snapshot", { label, bytes: Buffer.byteLength(json), sha256: createHash("sha256").update(json).digest("hex"),
      ...(this.text ? { value } : {}) });
  }

  failure(error: unknown) { this.record("failed", { error: safeError(error) }, true); }
}

export const diagnostics = () => context.getStore();

export async function withRewriteDiagnostics<T>(metadata: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  const directory = process.env.REWRITE_DIAGNOSTICS_DIR;
  if (!directory || context.getStore()) return fn();
  let log: RewriteDiagnostics;
  try { log = new RewriteDiagnostics(directory, process.env.REWRITE_DIAGNOSTICS_TEXT === "1", Number(process.env.REWRITE_DIAGNOSTICS_HOURS ?? 24)); }
  catch { console.warn(JSON.stringify({ event: "rewrite.diagnostics_unavailable" })); return fn(); }
  return context.run(log, async () => {
    log.record("started", metadata);
    try { const out = await fn(); log.record("completed", {}, true); return out; }
    catch (error) { log.failure(error); throw error; }
  });
}

/** Captures model inputs/results (never headers, environment or provider refs), including replayed calls. */
export async function diagnosticCall<T>(kind: string, input: unknown, fn: () => Promise<T>): Promise<T> {
  const log = diagnostics();
  if (!log) return fn();
  const callId = randomUUID(), started = Date.now();
  log.record("call.started", { call_id: callId, kind });
  log.snapshot(`${callId}.input`, input);
  try {
    const result = await fn();
    log.snapshot(`${callId}.output`, result);
    log.record("call.completed", { call_id: callId, kind, ms: Date.now() - started });
    return result;
  } catch (error) {
    log.record("call.failed", { call_id: callId, kind, ms: Date.now() - started, error: safeError(error) });
    throw error;
  }
}
