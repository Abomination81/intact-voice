"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, CircleAlert, Copy, CornerDownLeft, Play, RotateCcw, Send, X } from "lucide-react";
import type { Endpoint, Field } from "@/lib/api";
import { brand } from "@/lib/brand";
import { API_BASE, callPublic } from "@/lib/client";
import { MethodPill, Kbd } from "./Blocks";
import { cn } from "@/lib/cn";

type Phase = "idle" | "loading" | "done";
type Result = { status: number; ms: number; bytes: number; body: unknown; requestId?: string | null };

/**
 * Kept in memory for this page load only (never localStorage), so the reader pastes their sk_test_ key once.
 * The last job and voice ids returned are remembered the same way to prefill the next request.
 */
const session = { key: "", job_id: "", voice_id: "" };
const parseQuery = (q?: string) => Object.fromEntries(new URLSearchParams(q ?? "").entries());
/** Try-it bodies start from the docs example, adjusted so they succeed against a fresh workspace. */
const TRY_BODY: Record<string, Record<string, unknown>> = {
  detect: { text: "In today's fast-paced world, side hustles are more than just extra cash. In this post, we'll explore why they matter, how to start one and what to avoid. Notably, the best side hustles leverage skills you already have. Ultimately, it's worth noting that consistency is the key to unlocking real results over the long term.", granularity: "sentence", explain: true },
  "voices-create": { name: "Docs test voice", samples: ["Paste a writing sample here (at least 1,200 words across all samples).", "Paste a second sample here."], platforms: ["blog"] },
};
const initialBody = (e: Endpoint) => {
  if (!e.example.body) return "";
  const b: Record<string, unknown> = { ...(TRY_BODY[e.slug] ?? e.example.body) };
  if (e.slug === "rewrite") { delete b.voice_id; if (session.voice_id) b.voice_id = session.voice_id; }
  return JSON.stringify(b, null, 2);
};
const STATUS_TEXT: Record<number, string> = { 200: "OK", 201: "Created", 202: "Accepted", 400: "Bad Request", 401: "Unauthorized", 402: "Payment Required", 403: "Forbidden", 404: "Not Found", 409: "Conflict", 413: "Too Large", 422: "Unprocessable", 429: "Too Many Requests", 500: "Server Error", 503: "Overloaded" };

/** Method + path bar with a copy button and the "Try it" playground (calls the test API with the reader's sk_test_ key). */
export function EndpointBar({ endpoint }: { endpoint: Endpoint }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const url = `${brand.apiBase}${endpoint.path}`;
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1400); };

  return (
    <>
      <div className="flex items-center gap-2 rounded-2xl border border-night-line bg-night-2/70 p-1.5 pl-2.5">
        <MethodPill method={endpoint.method} />
        <button onClick={copy} title="Copy URL" className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left font-mono text-[13.5px] transition-colors hover:bg-white/[.04]">
          <span className="min-w-0 truncate"><span className="text-night-muted">{brand.apiBase.replace(/^https:\/\//, "")}</span><span className="text-night-ink">{endpoint.path}</span></span>
          {copied ? <Check className="size-3.5 shrink-0 text-[#4ad08a]" /> : <Copy className="size-3.5 shrink-0 text-night-muted opacity-0 transition-opacity group-hover:opacity-100" />}
        </button>
        <button ref={trigger} onClick={() => setOpen(true)}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13.5px] font-medium text-white transition-all duration-300 hover:bg-[#2a80ff] active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Try it <Play className="size-3.5 fill-current" />
        </button>
      </div>
      <AnimatePresence>
        {open && <PlaygroundDialog endpoint={endpoint} onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); }} />}
      </AnimatePresence>
    </>
  );
}

function PlaygroundDialog({ endpoint: e, onClose }: { endpoint: Endpoint; onClose: () => void }) {
  const reduce = useReducedMotion();
  const dialog = useRef<HTMLDivElement>(null);
  const [token, setTokenState] = useState(session.key);
  const setToken = (v: string) => { session.key = v.trim(); setTokenState(v); };
  const [pathVals, setPathVals] = useState<Record<string, string>>(() => Object.fromEntries((e.pathParams ?? []).map((p) => [p.name, (session as Record<string, string>)[p.name] ?? ""])));
  const [queryVals, setQueryVals] = useState<Record<string, string>>(() => {
    const ex = parseQuery(e.example.query);
    return Object.fromEntries((e.query ?? []).map((q) => [q.name, ex[q.name] ?? ""]));
  });
  const [body, setBody] = useState(() => initialBody(e));
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const ac = useRef<AbortController | null>(null);
  const keyError = !token.trim() ? null : /^sk_live_/.test(token.trim()) ? "Use a test key here: live keys bill real credits." : !/^sk_test_[A-Za-z0-9_-]{20,}$/.test(token.trim()) ? "That doesn't look like an sk_test_ key." : null;

  const jsonError = useMemo(() => {
    if (!e.body) return null;
    try { JSON.parse(body); return null; } catch (err) { return (err as Error).message; }
  }, [body, e.body]);

  const relPath = useMemo(() => {
    let p = e.path;
    for (const [k, v] of Object.entries(pathVals)) p = p.replace(`{${k}}`, v ? encodeURIComponent(v) : `{${k}}`);
    const qs = new URLSearchParams(Object.entries(queryVals).filter(([, v]) => v)).toString();
    return `${p}${qs ? `?${qs}` : ""}`;
  }, [e.path, pathVals, queryVals]);
  const fullUrl = `${API_BASE}/v1${relPath}`;

  const send = useCallback(async () => {
    if (jsonError || phase === "loading") return;
    const missing = missingRequired(e, pathVals, queryVals, body);
    const local = (code: string, message: string, param?: string) => {
      const b = { error: { type: "invalid_request_error", code, message, ...(param ? { param } : {}), request_id: "(not sent)" } };
      setResult({ status: 0, ms: 0, bytes: JSON.stringify(b).length, body: b }); setPhase("done");
    };
    if (!token.trim()) return local("invalid_api_key", "Paste an sk_test_ key from Dashboard → API keys to send this request.");
    if (keyError) return local("invalid_api_key", keyError);
    if (missing) return local("invalid_request", `Missing required parameter: ${missing}.`, missing);
    setPhase("loading");
    ac.current?.abort();
    const ctrl = new AbortController();
    ac.current = ctrl;
    try {
      const res = await callPublic(token.trim(), e.method, relPath, e.body ? JSON.parse(body) : undefined, ctrl.signal);
      const out = res.body as { id?: string; object?: string } | null;
      if (out?.object === "job" && out.id) session.job_id = out.id;
      if (out?.object === "voice" && out.id) session.voice_id = out.id;
      setResult(res);
    } catch (err) {
      if ((err as { code?: string }).code === "aborted") return;
      const b = { error: { type: "api_error", code: "network_error", message: (err as Error).message } };
      setResult({ status: 0, ms: 0, bytes: JSON.stringify(b).length, body: b });
    }
    setPhase("done");
  }, [jsonError, phase, e, pathVals, queryVals, body, token, keyError, relPath]);

  useEffect(() => () => ac.current?.abort(), []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  const onKeyDown = (ev: React.KeyboardEvent) => {
    if (ev.key === "Escape") { ev.preventDefault(); onClose(); return; }
    if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); void send(); return; }
    if (ev.key === "Tab" && dialog.current) {
      const els = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex='-1'])")];
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  };

  return (
    <motion.div className="fixed inset-0 z-[80] flex items-stretch justify-center sm:items-center sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }}>
      <div className="absolute inset-0 bg-black/65 backdrop-blur-[6px]" onClick={onClose} aria-hidden />
      <motion.div ref={dialog} role="dialog" aria-modal="true" aria-label={`Try ${e.method} ${e.path}`} onKeyDown={onKeyDown}
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="relative flex h-[100dvh] w-full max-w-[1120px] flex-col overflow-hidden bg-night-2 shadow-[0_40px_140px_-20px_rgba(0,0,0,.9)] sm:h-[min(780px,calc(100dvh-32px))] sm:rounded-3xl sm:border sm:border-white/10">

        {/* Request line */}
        <div className="flex shrink-0 items-center gap-2 border-b border-night-line p-3 sm:gap-3 sm:p-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-night/70 px-2.5 py-2 ring-1 ring-inset ring-white/[.06]">
            <MethodPill method={e.method} />
            <span className="min-w-0 truncate font-mono text-[13px] text-night-ink/90">{fullUrl}</span>
          </div>
          <button onClick={() => void send()} disabled={!!jsonError || phase === "loading"}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-[14px] font-medium text-white transition-all duration-300 hover:bg-[#2a80ff] active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50">
            {phase === "loading" ? <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Send className="size-3.5" />}
            <span className="hidden sm:inline">Send</span>
          </button>
          <button onClick={onClose} aria-label="Close playground" className="grid size-10 shrink-0 place-items-center rounded-xl text-night-muted transition-colors hover:bg-white/[.06] hover:text-night-ink">
            <X className="size-[18px]" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:overflow-hidden">
          {/* Request editor */}
          <div className="min-h-0 space-y-7 p-4 sm:p-6 md:overflow-y-auto">
            <FieldGroup title="Authorization">
              <label className="block">
                <span className="mb-1.5 flex items-center justify-between text-[13px] text-night-ink">Bearer token <span className="text-[12px] text-night-muted">header</span></span>
                <input data-autofocus type="password" value={token} onChange={(ev) => setToken(ev.target.value)} placeholder="sk_test_…" spellCheck={false} autoComplete="off"
                  className={cn(inputCls, keyError && "ring-ai/50")} />
              </label>
              {keyError && <p className="mt-2 text-[12px] text-[#ff8a70]">{keyError}</p>}
              <p className="mt-2 text-[12px] text-night-muted">Sends a real request to the test API with your <code className="font-mono">sk_test_</code> key. The key stays in this tab&apos;s memory only and is cleared when you reload. Test keys never bill. Create one in <a href="/dashboard/keys?new=1" className="text-[#5b9dff] hover:underline">Dashboard → API keys</a>.</p>
            </FieldGroup>

            {!!e.pathParams?.length && (
              <FieldGroup title="Path parameters">
                {e.pathParams.map((f) => <ParamInput key={f.name} f={f} value={pathVals[f.name]} onChange={(v) => setPathVals((s) => ({ ...s, [f.name]: v }))} />)}
              </FieldGroup>
            )}

            {!!e.query?.length && (
              <FieldGroup title="Query parameters">
                {e.query.map((f) => <ParamInput key={f.name} f={f} value={queryVals[f.name]} onChange={(v) => setQueryVals((s) => ({ ...s, [f.name]: v }))} />)}
              </FieldGroup>
            )}

            {e.body && (
              <FieldGroup title="Body" right={
                <button onClick={() => setBody(initialBody(e))} className="inline-flex items-center gap-1 text-[12px] text-night-muted hover:text-night-ink"><RotateCcw className="size-3" />Reset</button>
              }>
                <div className={cn("overflow-hidden rounded-xl bg-[#0d1117] ring-1 ring-inset transition-shadow", jsonError ? "ring-ai/50" : "ring-white/10 focus-within:ring-accent/60")}>
                  <div className="flex items-center justify-between border-b border-white/[.06] px-3 py-1.5 text-[11.5px] text-night-muted">
                    <span>application/json</span>
                    {jsonError
                      ? <span className="inline-flex items-center gap-1 text-[#ff8a70]"><CircleAlert className="size-3" />Invalid JSON</span>
                      : <span className="inline-flex items-center gap-1 text-[#4ad08a]"><Check className="size-3" />Valid</span>}
                  </div>
                  <textarea value={body} onChange={(ev) => setBody(ev.target.value)} spellCheck={false} aria-label="Request body (JSON)"
                    rows={Math.min(18, Math.max(8, body.split("\n").length + 1))}
                    className="block w-full resize-y bg-transparent p-3 font-mono text-[12.5px] leading-[1.65] text-night-ink/90 outline-none" />
                </div>
                {jsonError && <p className="mt-2 font-mono text-[11.5px] text-[#ff8a70]">{jsonError}</p>}
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {e.body.map((f) => (
                    <li key={f.name} className="rounded-md bg-white/[.04] px-1.5 py-0.5 font-mono text-[11px] text-night-muted ring-1 ring-inset ring-white/[.06]">
                      {f.name}{f.required && <span className="text-[#ff8a70]">*</span>}
                    </li>
                  ))}
                </ul>
              </FieldGroup>
            )}
          </div>

          {/* Response */}
          <div className="flex min-h-[320px] flex-col border-t border-night-line bg-[#0d1117] md:min-h-0 md:border-t-0 md:border-l">
            <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-white/[.06] px-4 text-[12.5px]">
              <span className="font-medium text-night-ink">Response</span>
              <AnimatePresence mode="wait" initial={false}>
                {phase === "done" && result ? (
                  <motion.span key="meta" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-night-muted">
                    <span className={cn("rounded-md px-1.5 py-0.5 font-mono text-[11.5px] font-semibold ring-1 ring-inset",
                      result.status > 0 && result.status < 300 ? "bg-human/15 text-[#4ad08a] ring-human/25" : "bg-mixed/15 text-mixed ring-mixed/25")}>
                      {result.status ? `${result.status} ${STATUS_TEXT[result.status] ?? ""}` : "Not sent"}
                    </span>
                    <span>{result.ms} ms</span><span aria-hidden>·</span><span>{(result.bytes / 1024).toFixed(1)} KB</span>
                  </motion.span>
                ) : phase === "loading" ? (
                  <motion.span key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-night-muted">
                    <span className="size-1.5 animate-pulse rounded-full bg-[#5b9dff]" />Sending…
                  </motion.span>
                ) : <motion.span key="idle" className="text-night-muted/70">Live response</motion.span>}
              </AnimatePresence>
            </div>
            <div className="relative min-h-0 flex-1 overflow-auto" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                {phase === "idle" && (
                  <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid h-full min-h-[260px] place-items-center p-8 text-center">
                    <div>
                      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-white/[.04] ring-1 ring-inset ring-white/10"><Play className="size-5 text-night-muted" /></span>
                      <p className="text-[14px] text-night-ink">Send the request to see a response</p>
                      <p className="mt-2 flex items-center justify-center gap-1 text-[12.5px] text-night-muted"><Kbd>⌘</Kbd><Kbd><CornerDownLeft className="size-3" /></Kbd> to send</p>
                    </div>
                  </motion.div>
                )}
                {phase === "loading" && (
                  <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3 p-5" aria-label="Loading response">
                    {[38, 64, 82, 56, 90, 44, 72, 60, 30].map((w, i) => (
                      <div key={i} className="h-3 animate-pulse rounded-full bg-white/[.08]"
                        style={{ width: `${w}%`, marginLeft: i > 0 && i < 8 ? 16 : 0, animationDelay: `${i * 0.08}s` }} />
                    ))}
                  </motion.div>
                )}
                {phase === "done" && result && (
                  <motion.pre key={`done-${result.ms}`} initial={reduce ? false : { opacity: 0, y: 6, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="p-5 font-mono text-[12.5px] leading-[1.7] text-[#e6edf3]">
                    <JsonView value={result.body} />
                    {result.requestId && <span className="mt-4 block text-[11.5px] text-night-muted">X-Request-Id: {result.requestId}</span>}
                    {(result.body as { object?: string } | null)?.object === "job" && <span className="mt-1 block text-[11.5px] text-night-muted">Fetch the result with GET /jobs/&#123;job_id&#125;; this job id is prefilled there.</span>}
                  </motion.pre>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

const inputCls = "h-10 w-full rounded-xl bg-night/70 px-3 font-mono text-[13px] text-night-ink ring-1 ring-inset ring-white/10 outline-none transition-shadow placeholder:text-night-muted/60 focus:ring-accent/60";

function FieldGroup({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 flex w-full items-center justify-between text-[12px] font-semibold tracking-wide text-night-muted uppercase">
        {title}{right}
      </legend>
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}

function ParamInput({ f, value, onChange }: { f: Field; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-2 text-[13px]">
        <code className="font-mono text-night-ink">{f.name}</code>
        <span className="font-mono text-[11px] text-night-muted">{f.type}</span>
        {f.required && <span className="text-[11px] text-[#ff8a70]">required</span>}
      </span>
      {f.enum ? (
        <select value={value} onChange={(ev) => onChange(ev.target.value)} className={cn(inputCls, "appearance-none")}>
          {!f.required && <option value="">—</option>}
          {f.enum.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input value={value} onChange={(ev) => onChange(ev.target.value)} placeholder={f.type === "date" ? "YYYY-MM-DD" : f.desc.split(".")[0]} spellCheck={false} className={inputCls} />
      )}
    </label>
  );
}

function missingRequired(e: Endpoint, path: Record<string, string>, query: Record<string, string>, body: string): string | null {
  for (const f of e.pathParams ?? []) if (f.required && !path[f.name]) return f.name;
  for (const f of e.query ?? []) if (f.required && !query[f.name]) return f.name;
  if (e.body) {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    for (const f of e.body) {
      const v = parsed?.[f.name];
      if (f.required && (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length))) return f.name;
    }
  }
  return null;
}

/** Minimal JSON syntax colouring matching github-dark-default (used by the server code panels). */
function JsonView({ value }: { value: unknown }) {
  const src = JSON.stringify(value, null, 2);
  const re = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  const out: React.ReactNode[] = [];
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push(src.slice(last, m.index));
    if (m[1]) out.push(<span key={k++} style={{ color: m[2] ? "#7ee787" : "#a5d6ff" }}>{m[1]}</span>, m[2] ?? "");
    else out.push(<span key={k++} style={{ color: "#79c0ff" }}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(src.slice(last));
  return <>{out}</>;
}
