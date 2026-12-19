"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Code2, CornerDownLeft, FlaskConical, Fingerprint, Gauge as GaugeIcon, LoaderCircle, Play, Radio, RotateCcw, ScanSearch, ShieldAlert, ShieldCheck, Sparkles, Square, Timer, Wand2 } from "lucide-react";
import { LIMITS, PLATFORMS, STRUCTURE, countWords, type StructureId } from "contract";
import { Gauge } from "@/components/charts/Charts";
import { getEndpoint, samples } from "@/lib/api";
import { ApiClientError, toApiError, type Detection, type Env, type Job, type JobEvent, type Rewrite } from "@/lib/client";
import { cn } from "@/lib/cn";
import { CodeBlock } from "./CodeBlock";
import { useDash, useQuery } from "./context";
import { fmt } from "./data";
import { DetectorBars, DiffView, HeatLegend, Heatmap, MarkedText, OkIcon, SentenceDetail, StageTimeline, verdictLabel, verdictTone, type Mark, type Sentence, type StageState } from "./PlaygroundViz";
import { Btn, Card, CardHeader, CopyButton, EASE, ErrorNote, Field, Modal, PageHeader, Pill, Segmented, Switch, inputCls } from "./ui";

const SAMPLE = `In today's fast-paced world, content teams face more pressure than ever. It's important to note that most blog posts fail before anyone writes a word, because the writer receives only a topic. Moreover, our data shows that teams who brief writers properly publish 3x more often.

To leverage this, escalate any draft older than 14 days and keep the $499 budget per post. In conclusion, a better brief is the key to unlocking quality. Read the guide at https://example.com/briefs.`;

const STAGES = ["sweep", "replan", "reshape", "split", "humanize", "filter", "score", "select", "post", "verify", "detect"] as const;
const PLATFORM_LABEL: Record<string, string> = { blog: "Blog", x: "X", thread: "Thread", linkedin: "LinkedIn", email: "Email", generic: "Generic" };

type Mode = "rewrite" | "detect";
type Run =
  | { phase: "idle" }
  | { phase: "running" | "done" | "error"; mode: Mode; env: Env; source: string; started: number; ended?: number; job?: Job; jobStatus?: string; stages: Record<string, StageState>;
      rewrite?: Rewrite; detection?: Detection; error?: ApiClientError; calibrated?: boolean };

export function Playground() {
  const { api, toast } = useDash();
  const [mode, setMode] = useState<Mode>("rewrite");
  const [env, setEnv] = useState<Env>("test");
  const [text, setText] = useState(SAMPLE);
  const [voiceId, setVoiceId] = useState("");
  const [calibrateTo, setCalibrateTo] = useState("");
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]>("blog");
  const [strength, setStrength] = useState<"light" | "standard" | "deep">("standard");
  const [strict, setStrict] = useState(true);
  const [run, setRun] = useState<Run>({ phase: "idle" });
  const [codeOpen, setCodeOpen] = useState(false);
  const [lang, setLang] = useState(0);
  const [now, setNow] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const runRef = useRef<() => void>(() => {});

  const voices = useQuery(`pg:voices:${env}`, (signal) => api.voices({ env, signal }));
  const ready = (voices.data?.data ?? []).filter((v) => v.status === "ready");
  const voiceOk = !voiceId || ready.some((v) => v.id === voiceId);
  const calOk = !calibrateTo || ready.some((v) => v.id === calibrateTo);
  const words = countWords(text);
  const minWords = mode === "rewrite" ? LIMITS.rewrite_min_words : LIMITS.detect_min_words;
  const tooShort = words < minWords, tooLong = words > LIMITS.max_words;
  const running = run.phase === "running";

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => () => abort.current?.abort(), []);

  const patch = (f: (r: Extract<Run, { phase: "running" | "done" | "error" }>) => Partial<Extract<Run, { phase: "running" | "done" | "error" }>>) =>
    setRun((r) => (r.phase === "idle" ? r : { ...r, ...f(r) }));

  const onEvent = (e: JobEvent) => patch((r) => {
    const stages = { ...r.stages };
    if (e.type === "job.stage" && e.stage) {
      for (const [k, v] of Object.entries(stages)) if (v.status === "active" && k !== e.stage) stages[k] = { ...v, status: "done" };
      const d = e.data as { done?: number; total?: number; note?: string } | undefined;
      stages[e.stage] = { status: "active", done: d?.done || undefined, total: d?.total || undefined, note: d?.note };
    }
    return { stages, jobStatus: e.type.replace("job.", "") };
  });

  const start = async () => {
    if (running || tooShort || tooLong || !text.trim()) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    const source = text;
    const t0 = Date.now();
    setNow(t0);
    setRun({ phase: "running", mode, env, source, started: t0, stages: {}, jobStatus: "submitting", calibrated: mode === "detect" && !!calibrateTo });
    try {
      if (mode === "detect") {
        const res = await api.detect({ text: source, granularity: "sentence", explain: true, ...(calibrateTo ? { calibrate_to: calibrateTo } : {}) }, { env, signal: ac.signal });
        if ((res as Job).object === "job") throw new ApiClientError({ status: 202, code: "internal_error", message: "Detect returned a job; expected a synchronous result." });
        setRun((r) => (r.phase === "idle" ? r : { ...r, phase: "done", ended: Date.now(), detection: res as Detection, jobStatus: "succeeded" }));
        return;
      }
      const res = await api.rewrite({
        text: source, platform, strength, fidelity: strict ? "strict" : "standard", return_diff: true, async: true,
        include: ["trace", "spans", "signals_detail", "voice_match"], ...(voiceId ? { voice_id: voiceId } : {}),
      }, { env, signal: ac.signal });
      const job = res as Job;
      patch(() => ({ job, jobStatus: job.status }));
      const final = await api.streamJob(job.id, { env, signal: ac.signal, onEvent });
      const trace = (final.result as Rewrite | undefined)?.trace ?? [];
      patch((r) => {
        const stages: Record<string, StageState> = {};
        for (const s of STAGES) {
          const t = trace.find((x) => x.stage === s);
          const prev = r.stages[s];
          stages[s] = t ? { status: "done", ms: t.ms, note: t.notes?.join("; ") ?? prev?.note, done: prev?.done, total: prev?.total }
            : prev ? { ...prev, status: prev.status === "active" || prev.status === "done" ? "done" : prev.status } : { status: final.status === "failed" ? "pending" : "skipped" };
        }
        return final.status === "succeeded"
          ? { phase: "done", ended: Date.now(), job: final, rewrite: final.result as Rewrite, stages, jobStatus: "succeeded" }
          : { phase: "error", ended: Date.now(), job: final, stages, jobStatus: "failed", error: final.error ? ApiClientError.fromJobError(final.error, final.error.code === "fidelity_failed" ? 422 : 0) : new ApiClientError({ status: 0, code: "internal_error", message: "The job failed." }) };
      });
    } catch (e) {
      const err = toApiError(e);
      if (err.code === "aborted") { patch(() => ({ phase: "error", ended: Date.now(), error: new ApiClientError({ status: 0, code: "aborted", message: "Stopped. The job may still finish on the server; it will show in Logs." }) })); return; }
      patch(() => ({ phase: "error", ended: Date.now(), error: err, jobStatus: "failed" }));
    }
  };
  const stop = () => abort.current?.abort();
  useEffect(() => { runRef.current = () => void start(); });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runRef.current(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const ep = getEndpoint(mode)!;
  const shown = text.length > 90 ? text.slice(0, 88).trim() + "…" : text;
  const body = mode === "rewrite"
    ? { text: shown, ...(voiceId ? { voice_id: voiceId } : {}), platform, strength, fidelity: strict ? "strict" : "standard", return_diff: true, include: ["trace", "spans", "signals_detail", "voice_match"] }
    : { text: shown, granularity: "sentence", explain: true, ...(calibrateTo ? { calibrate_to: calibrateTo } : {}) };
  const code = samples({ ...ep, example: { ...ep.example, body } });
  const elapsed = run.phase === "idle" ? 0 : (run.ended ?? now) - run.started;

  return (
    <>
      <PageHeader title="Playground" desc="Run Rewrite and Detect against the real API with your workspace. Test mode is deterministic, never billed and loads no models."
        actions={<>
          <Btn onClick={() => setCodeOpen(true)}><Code2 strokeWidth={1.75} />View code</Btn>
          <Btn variant="accent" onClick={running ? stop : () => void start()} disabled={!running && (tooShort || tooLong)}>
            {running ? <><Square className="!size-3.5 fill-current" />Stop</> : <><Play strokeWidth={1.75} className="fill-current" />Run {mode}</>}
            <span className="ml-1 hidden items-center gap-0.5 sm:inline-flex" aria-hidden>{["⌘", <CornerDownLeft key="e" className="!size-3" />].map((k, i) => <span key={i} className="grid h-[18px] min-w-[18px] place-items-center rounded-[5px] bg-white/15 px-1 text-[11px] text-white/90">{k}</span>)}</span>
          </Btn>
        </>} />

      <div className={cn("mb-4 flex flex-col gap-3 rounded-[20px] p-3 pl-4 sm:flex-row sm:items-center", env === "test" ? "bg-[#fff8eb] ring-1 ring-inset ring-mixed/25" : "bg-[#eefaf3] ring-1 ring-inset ring-human/25")}>
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl", env === "test" ? "bg-white text-[#9a6200]" : "bg-white text-human")}>{env === "test" ? <FlaskConical className="size-4" strokeWidth={1.75} /> : <Radio className="size-4" strokeWidth={1.75} />}</span>
          <div className="min-w-0">
            <p className={cn("text-[13.5px] font-semibold", env === "test" ? "text-[#7a4f00]" : "text-[#0b7a3c]")}>{env === "test" ? "Test mode" : "Live mode"}</p>
            <p className={cn("text-[12.5px]", env === "test" ? "text-[#7a4f00]/85" : "text-[#0b7a3c]/85")}>{env === "test" ? "Deterministic results from the real validation and fact checks. Never billed, no model time." : "Runs the full model pipeline and uses your plan’s words. When the models are busy, jobs wait for capacity and fail with capacity_unavailable (not billed) if none comes within 120 minutes."}</p>
          </div>
        </div>
        <Segmented label="Playground mode" value={env} onChange={(v) => { setEnv(v); setVoiceId(""); setCalibrateTo(""); }}
          options={[{ value: "test", label: <><span className="size-1.5 rounded-full bg-mixed" />Test</> }, { value: "live", label: <><span className="size-1.5 rounded-full bg-human" />Live</> }]} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3 sm:px-6">
            <Segmented size="sm" label="Endpoint" value={mode} onChange={(m) => setMode(m)}
              options={[{ value: "rewrite", label: <><Wand2 className="size-3.5" strokeWidth={1.75} />/rewrite</> }, { value: "detect", label: <><ScanSearch className="size-3.5" strokeWidth={1.75} />/detect</> }]} />
            <div className="flex items-center gap-1">
              <span className={cn("text-[12px] tabular-nums", tooShort || tooLong ? "text-[#c2381b]" : "text-muted")}>{fmt.int(words)} words{tooShort ? ` · min ${minWords}` : tooLong ? ` · max ${fmt.int(LIMITS.max_words)}` : ""}</span>
              <button type="button" onClick={() => setText(SAMPLE)} className="ml-2 inline-flex h-7 items-center gap-1 rounded-full px-2 text-[12px] font-medium text-muted hover:bg-black/[.05] hover:text-ink"><RotateCcw className="size-3.5" />Sample</button>
            </div>
          </div>
          <label htmlFor="pg-text" className="sr-only">Source text</label>
          <textarea id="pg-text" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
            className="min-h-[260px] w-full flex-1 resize-y bg-transparent px-5 py-4 text-[14.5px] leading-[1.7] text-ink outline-none sm:px-6" />
          <div className="grid gap-4 border-t border-line bg-bg-subtle/50 p-5 sm:grid-cols-2 sm:p-6">
            {mode === "rewrite" ? (
              <>
                <Field label="Voice" htmlFor="pg-voice" hint={!voiceOk ? "That voice isn't ready in this mode." : ready.length ? undefined : <>No ready {env} voices. <Link href="/dashboard/voices?new=1" className="text-accent hover:underline">Create one</Link>.</>}>
                  <select id="pg-voice" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={cn(inputCls, "cursor-pointer")}>
                    <option value="">House voice (neutral)</option>
                    {ready.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.id}</option>)}
                  </select>
                </Field>
                <Field label="Strength">
                  <Segmented label="Strength" value={strength} onChange={setStrength} options={["light", "standard", "deep"] as const} className="w-full [&>button]:flex-1" />
                </Field>
                <div className="sm:col-span-2">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Platform</span>
                  <Segmented label="Platform" value={platform} onChange={setPlatform} options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))} className="w-full [&>button]:flex-1" />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 hairline sm:col-span-2">
                  <div>
                    <p className="text-[13.5px] font-medium text-ink">Strict fidelity</p>
                    <p className="text-[12px] text-muted">Fail the job (422, not billed) if a number, date or link changes, or the model review finds a changed name, quote or claim</p>
                  </div>
                  <Switch label="Strict fidelity" tone="human" checked={strict} onChange={setStrict} />
                </div>
              </>
            ) : (
              <>
                <Field label="Calibrate to a voice" htmlFor="pg-cal" hint={ready.length ? "Scores are reported relative to the writer's own baseline." : <>No ready {env} voices. <Link href="/dashboard/voices?new=1" className="text-accent hover:underline">Create one</Link>.</>}>
                  <select id="pg-cal" value={calibrateTo} onChange={(e) => setCalibrateTo(e.target.value)} className={cn(inputCls, "cursor-pointer")}>
                    <option value="">No calibration</option>
                    {ready.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.id}</option>)}
                  </select>
                </Field>
                <div className="rounded-2xl bg-white px-4 py-3 text-[12.5px] leading-relaxed text-muted hairline">
                  Sentence-level scores with explanations. Detect needs at least {LIMITS.detect_min_words} words; confidence rises with length.
                </div>
              </>
            )}
            {!calOk && mode === "detect" && <p className="text-[12px] text-[#c2381b] sm:col-span-2">That voice isn&apos;t ready in this mode.</p>}
          </div>
        </Card>

        <RunPanel run={run} elapsed={elapsed} onStart={() => void start()} onSwitchToTest={() => { setEnv("test"); toast("Switched the Playground to test mode", { tone: "info" }); }} />
      </div>

      <AnimatePresence>
        {run.phase !== "idle" && run.mode === "rewrite" && run.rewrite && (
          <motion.div key={`rw-${run.started}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <RewriteResult r={run.rewrite} source={run.source} />
          </motion.div>
        )}
        {run.phase !== "idle" && run.mode === "detect" && run.detection && (
          <motion.div key={`dt-${run.started}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <DetectResult d={run.detection} source={run.source} />
          </motion.div>
        )}
      </AnimatePresence>

      <Modal open={codeOpen} onClose={() => setCodeOpen(false)} size="lg" title="Equivalent request" desc={`Same options as the Playground, against the public API. Use a ${env === "test" ? "sk_test_" : "sk_live_"} key.`}>
        <Segmented label="Language" value={String(lang)} onChange={(v) => setLang(Number(v))} options={code.map((c, i) => ({ value: String(i), label: c.label }))} className="mb-3" />
        <CodeBlock code={code[lang].code} title={code[lang].label} maxH="max-h-[52vh]" />
        {mode === "rewrite" && <p className="mt-3 text-[12.5px] text-muted">Rewrites are async: the response is a job. Stream <code className="font-mono">GET /v1/jobs/&#123;id&#125;/events</code> (Server-Sent Events) or poll <code className="font-mono">GET /v1/jobs/&#123;id&#125;</code> for the result.</p>}
      </Modal>
    </>
  );
}

function RunPanel({ run, elapsed, onStart, onSwitchToTest }: { run: Run; elapsed: number; onStart: () => void; onSwitchToTest: () => void }) {
  const r = run.phase === "idle" ? null : run;
  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3 sm:px-6">
        <p className="text-[13.5px] font-medium text-ink">{r ? (r.mode === "rewrite" ? "Rewrite job" : "Detection") : "Output"}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={(r?.phase ?? "idle") + (r?.jobStatus ?? "")} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="flex items-center gap-2">
            {r && <Pill tone={r.env === "test" ? "mixed" : "human"} className="uppercase">{r.env}</Pill>}
            {!r && <Pill>Ready</Pill>}
            {r?.phase === "running" && <Pill tone="accent"><LoaderCircle className="size-3 animate-spin" />{r.jobStatus ?? "running"} · {(elapsed / 1000).toFixed(1)}s</Pill>}
            {r?.phase === "done" && <Pill tone="human" dot>{r.mode === "rewrite" ? "succeeded" : "200 OK"} · {(elapsed / 1000).toFixed(2)}s</Pill>}
            {r?.phase === "error" && <Pill tone={r.error?.code === "fidelity_failed" ? "mixed" : "ai"}>{r.error?.status ? `${r.error.status} · ` : ""}{r.error?.code}</Pill>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative min-h-[240px] flex-1 space-y-4 px-5 py-4 sm:px-6">
        {!r && (
          <div className="grid h-full min-h-[220px] place-items-center text-center">
            <div>
              <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent"><Sparkles className="size-5" strokeWidth={1.75} /></span>
              <p className="mt-3 text-[14px] font-medium text-ink">Run to watch the job move through the pipeline</p>
              <p className="mt-1 text-[12.5px] text-muted">Every number, unit, name and link is checked against your source.</p>
              <Btn variant="primary" className="mt-4" onClick={onStart}>Run<ArrowRight strokeWidth={1.75} /></Btn>
            </div>
          </div>
        )}
        {r?.job && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1 font-mono text-ink-2">{r.job.id}<CopyButton value={r.job.id} label="Copy job ID" size="xs" /></span>
            {r.job.estimated_seconds && <span>est. {r.job.estimated_seconds}s</span>}
            <Link href={`/dashboard/logs?id=req_${r.job.id.slice(4)}`} className="text-accent hover:underline">Open in Logs</Link>
          </div>
        )}
        {r?.mode === "rewrite" && (
          <>
            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {["queued", "running", r.phase === "error" ? "failed" : "succeeded"].map((s, i) => {
                const order = ["submitting", "queued", "running", "stage", "succeeded", "failed"];
                const cur = order.indexOf(r.jobStatus ?? "submitting");
                const reached = s === "failed" ? r.phase === "error" : cur >= order.indexOf(s) || (s === "running" && cur >= 3);
                return <span key={s} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono", reached ? (s === "failed" ? "bg-ai/10 text-[#c2381b]" : "bg-human/10 text-[#0b7a3c]") : "bg-bg-subtle text-muted")}>{i > 0 && <span className="opacity-50">→</span>}job.{s}</span>;
              })}
            </div>
            <StageTimeline stages={r.stages} order={STAGES} />
            {r.phase === "done" && r.env === "test" && <p className="text-[11.5px] text-muted">Test mode runs the real sweep, clean-up and fact checks; the model stages are simulated and scores are deterministic.</p>}
          </>
        )}
        {r?.mode === "detect" && r.phase === "running" && <p className="flex items-center gap-2 text-[13px] text-muted"><LoaderCircle className="size-4 animate-spin" />Scoring {r.calibrated ? "against the voice baseline" : "sentence by sentence"}…</p>}
        {r?.phase === "error" && r.error && <RunError error={r.error} env={r.env} onSwitchToTest={onSwitchToTest} />}
        {r?.phase === "done" && r.mode === "rewrite" && r.rewrite && (
          <div className="rounded-2xl bg-bg-subtle/70 p-3.5">
            <p className="text-[12px] font-medium text-muted">Output preview</p>
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">{r.rewrite.text}</p>
            <p className="mt-2 text-[12px] text-muted tabular-nums">{r.rewrite.usage.words_in} words in · {r.rewrite.usage.words_out} out · <span className="text-ink-2">{r.rewrite.usage.words_billed} billed</span> · model <span className="font-mono">{r.rewrite.model}</span></p>
          </div>
        )}
        {r?.phase === "done" && r.mode === "detect" && r.detection && (
          <div className="flex flex-wrap items-center gap-4">
            <Gauge value={r.detection.calibrated?.ai_likelihood ?? r.detection.ai_likelihood} size={150} label={r.detection.calibrated ? "Calibrated" : "AI likelihood"} />
            <div className="space-y-1.5 text-[13px]">
              <p><Pill tone={verdictTone(r.detection.calibrated?.verdict ?? r.detection.verdict)} dot>{verdictLabel(r.detection.calibrated?.verdict ?? r.detection.verdict)}</Pill></p>
              <p className="text-muted">Confidence <b className="font-medium text-ink">{r.detection.confidence}</b> · {fmt.int(r.detection.words)} words</p>
              <p className="text-muted">Model <span className="font-mono text-ink-2">{r.detection.model}</span></p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function RunError({ error, env, onSwitchToTest }: { error: ApiClientError; env: Env; onSwitchToTest: () => void }) {
  if (error.code === "fidelity_failed") {
    return (
      <div className="rounded-2xl bg-[#fff8eb] p-4 ring-1 ring-inset ring-mixed/25">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-[#7a4f00]"><ShieldAlert className="size-4" strokeWidth={2} />Failed closed: a protected fact changed</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#7a4f00]">{error.message}</p>
        {!!error.changed_facts?.length && (
          <ul className="mt-3 space-y-1.5">
            {error.changed_facts.map((c, i) => (
              <li key={i} className="flex items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2 text-[13px]">
                <span className="w-[92px] shrink-0 font-mono text-[11.5px] text-muted">{c.type}</span>
                <span className="font-mono">{c.source}</span><span className="text-muted">→</span><span className="font-mono font-semibold text-[#c2381b]">{c.output ?? "missing"}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 font-mono text-[11.5px] text-[#7a4f00]/70">{error.request_id}</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <ErrorNote error={error} title={error.code === "overloaded" ? "The models are busy" : error.code === "aborted" ? "Stopped" : undefined} />
      {env === "live" && (error.code === "overloaded" || error.code === "internal_error") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg-subtle p-3.5 text-[12.5px] text-ink-2">
          <span>Live mode needs the rewrite and detect models. Nothing was billed. Retry with backoff, or try the same request in test mode.</span>
          <Btn size="sm" variant="primary" onClick={onSwitchToTest}><FlaskConical strokeWidth={1.75} />Use test mode</Btn>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- rewrite result */

function RewriteResult({ r, source }: { r: Rewrite; source: string }) {
  const [view, setView] = useState<"facts" | "heat" | "diff">("facts");
  const [hover, setHover] = useState<number | null>(null);
  const [sel, setSel] = useState<{ side: "source" | "output"; i: number } | null>(null);
  const output = r.text ?? "";
  const checks = r.fidelity.checks;
  const factMarks = (side: "source" | "output"): Mark[] => checks.flatMap((c, i) => {
    const span = side === "source" ? c.source_span : c.output_span;
    if (!span) return [];
    return [{
      id: `${side}${i}`, start: span.start, end: span.end, title: `${c.type}: ${c.source} → ${c.output ?? "missing"}`, onHover: (on: boolean) => setHover(on ? i : null),
      className: cn("px-[2px] ring-1 ring-inset", c.ok ? "bg-[#e7f7ee] ring-human/30" : "bg-[#fff1d6] ring-mixed/50", hover === i && "shadow-[0_0_0_2px_var(--accent)]"),
    }];
  });
  const srcSent = (r.signals.source.detail?.sentences ?? []) as Sentence[];
  const outSent = (r.signals.output?.detail?.sentences ?? []) as Sentence[];
  const selected = sel ? (sel.side === "source" ? srcSent : outSent)[sel.i] : null;
  const trace = r.trace ?? [];
  const maxMs = Math.max(1, ...trace.map((t) => t.ms));

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader title="Before and after" desc={view === "facts" ? "Protected facts found in the source and where they landed in the output. Hover a chip to pair it." : view === "heat" ? "Sentence-level AI-likelihood from Detect. Click a sentence for its signals." : "Word-level diff from return_diff."}
          action={<Segmented size="sm" label="View" value={view} onChange={(v) => { setView(v); setSel(null); }} options={[{ value: "facts", label: "Facts" }, { value: "heat", label: "Heatmap" }, { value: "diff", label: "Diff" }]} />} />
        <div className="px-5 pb-5 pt-4 sm:px-6">
          {view === "diff" ? (
            r.diff?.length ? <DiffView ops={r.diff} /> : <p className="text-[13px] text-muted">No diff in this response.</p>
          ) : (
            <>
              {view === "heat" && <HeatLegend />}
              <div className="mt-3 grid gap-5 lg:grid-cols-2">
                <div className="min-w-0">
                  <p className="mb-1.5 flex items-center justify-between text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted"><span>Source</span><span className="tabular-nums normal-case tracking-normal">{Math.round(r.signals.source.ai_likelihood * 100)}% AI</span></p>
                  <div className="rounded-2xl bg-bg-subtle/50 p-4 hairline">
                    {view === "facts" ? <MarkedText text={source} marks={factMarks("source")} />
                      : srcSent.length ? <Heatmap text={source} sentences={srcSent} selected={sel?.side === "source" ? sel.i : null} onSelect={(i) => setSel(i === null ? null : { side: "source", i })} />
                        : <p className="text-[13px] text-muted">No sentence detail (signals_detail not returned).</p>}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="mb-1.5 flex items-center justify-between text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted"><span>Output</span><span className="tabular-nums normal-case tracking-normal">{r.signals.output ? `${Math.round(r.signals.output.ai_likelihood * 100)}% AI` : "—"}</span></p>
                  <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-accent/20">
                    {view === "facts" ? <MarkedText text={output} marks={factMarks("output")} />
                      : outSent.length ? <Heatmap text={output} sentences={outSent} selected={sel?.side === "output" ? sel.i : null} onSelect={(i) => setSel(i === null ? null : { side: "output", i })} />
                        : <p className="text-[13px] text-muted">No sentence detail for the output.</p>}
                  </div>
                  {r.posts && r.posts.length > 1 && <p className="mt-2 text-[12px] text-muted">{r.posts.length} posts in the thread.</p>}
                </div>
              </div>
              {selected && <div className="mt-4"><SentenceDetail s={selected} onClose={() => setSel(null)} /></div>}
            </>
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader icon={GaugeIcon} title="Detector scores" desc="Source → output, per detector" />
          <div className="px-5 pb-5 pt-4 sm:px-6">
            <div className="mb-4 flex items-end justify-center gap-1">
              <Gauge value={r.signals.source.ai_likelihood} size={118} label="Source" />
              <ArrowRight className="mb-8 size-4 shrink-0 text-muted" strokeWidth={1.75} />
              {r.signals.output ? <Gauge value={r.signals.output.ai_likelihood} size={118} label="Output" /> : <div className="grid h-[73px] w-[118px] place-items-center text-[12px] text-muted">Not returned</div>}
            </div>
            <DetectorBars before={r.signals.source.detail?.detectors ?? {}} after={r.signals.output?.detail?.detectors ?? null} />
            <p className="mt-3 text-[11px] text-muted">AI-likelihood is a signal, not proof of authorship.</p>
          </div>
        </Card>

        <Card>
          <CardHeader icon={ShieldCheck} title="Fidelity" desc={`${checks.filter((c) => c.ok).length}/${checks.length} checks passed`}
            action={<Pill tone={r.fidelity.status === "pass" ? "human" : r.fidelity.status === "warn" ? "mixed" : "ai"} dot>{r.fidelity.status}</Pill>} />
          {r.structure && (
            <div className="mx-5 mt-3 flex items-start gap-2 rounded-xl bg-bg-subtle/70 px-3 py-2 text-[12.5px] sm:mx-6" title="Paraphrase detectors look for the draft's original plan under the new wording.">
              <Pill tone={r.structure.status === "strong" ? "human" : r.structure.status === "weak" ? "mixed" : "ai"} dot>structure: {r.structure.status.replace("_", " ")}</Pill>
              <span className="text-muted">{r.structure.note ?? `Rebuilt from the facts; ${Math.round(r.structure.same_place * 100)}% of sentences kept their original place.`}</span>
            </div>
          )}
          <div className="px-5 pb-5 pt-3 sm:px-6">
            <ul className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
              {checks.map((c, i) => (
                <li key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={cn("flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-[13px] transition-colors", hover === i && "bg-accent-soft/60")}>
                  <OkIcon ok={c.ok} />
                  <span className="w-[86px] shrink-0 font-mono text-[11px] text-muted">{c.type}</span>
                  <span className="min-w-0 truncate font-mono text-[12.5px] text-ink-2">{c.source}{!c.ok && <span className="text-[#c2381b]"> → {c.output ?? "missing"}</span>}</span>
                </li>
              ))}
              {!checks.length && <li className="text-[12.5px] text-muted">No numbers, dates, names or links found to protect.</li>}
            </ul>
            {!!r.fidelity.changed_facts.length && <p className="mt-3 text-[12.5px] text-[#9a6200]">{r.fidelity.changed_facts.length} changed {r.fidelity.changed_facts.length === 1 ? "fact" : "facts"} (standard fidelity returns them as warnings).</p>}
            {!!r.fidelity.notes?.length && <ul className="mt-3 space-y-1 text-[12.5px] text-muted">{r.fidelity.notes.map((n, i) => <li key={i}>· {n}</li>)}</ul>}
            {r.fidelity.claims_reviewed !== undefined && <p className="mt-2 text-[11.5px] text-muted">{r.fidelity.claims_reviewed} claims reviewed</p>}
          </div>
        </Card>

        <Card>
          <CardHeader icon={Fingerprint} title="Voice match" desc={r.voice_match ? "Output measured against the voice's traits" : "Pick a voice to compare the output with a writer"}
            action={r.voice_match && <span className="font-display text-[22px] font-semibold tabular-nums text-ink">{Math.round(r.voice_match.score * 100)}%</span>} />
          <div className="px-5 pb-5 pt-3 sm:px-6">
            {r.voice_match ? (
              <ul className="space-y-1.5">
                {r.voice_match.traits.map((t) => (
                  <li key={t.trait} className="grid grid-cols-[20px_1fr_auto] items-center gap-2 text-[12.5px]">
                    <OkIcon ok={t.ok} />
                    <span className="truncate text-ink-2">{t.trait.replace(/_/g, " ")}</span>
                    <span className="font-mono text-[11.5px] tabular-nums text-muted">{String(t.target)} → <b className={cn("font-semibold", t.ok ? "text-ink" : "text-[#c2381b]")}>{String(t.output)}</b></span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[12.5px] text-muted">No voice was used, so there are no traits to match. The house voice keeps your text&apos;s own habits.</p>}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader icon={Timer} title="Trace" desc={`Time per pipeline stage · total ${fmt.ms(r.duration_ms)} · model ${r.model}`} />
        <div className="px-5 pb-5 pt-4 sm:px-6">
          {trace.length ? (
            <ul className="space-y-2.5">
              {trace.map((t, i) => (
                <li key={t.stage + i} className="grid gap-x-3 gap-y-1 text-[12.5px] sm:grid-cols-[90px_1fr_70px]">
                  <span className="font-mono text-ink">{t.stage}</span>
                  <div className="min-w-0">
                    <div className="h-2 overflow-hidden rounded-full bg-black/[.05]"><motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${Math.max(1.5, (t.ms / maxMs) * 100)}%` }} transition={{ duration: 0.7, delay: i * 0.05, ease: EASE }} /></div>
                    {(t.counts || t.notes) && (
                      <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11.5px] text-muted">
                        {Object.entries(t.counts ?? {}).map(([k, v]) => <span key={k} className="font-mono">{k.replace(/_/g, " ")}: <b className="font-medium text-ink-2">{v}</b></span>)}
                        {t.notes?.map((n, j) => <span key={j}>{n}</span>)}
                      </p>
                    )}
                  </div>
                  <span className="text-right font-mono tabular-nums text-muted">{fmt.ms(t.ms)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted">No trace returned.</p>}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-bg-subtle/70 p-3 text-center">
            {[["Words in", r.usage.words_in], ["Words out", r.usage.words_out], ["Billed", r.usage.words_billed]].map(([k, v]) => (
              <div key={k}><p className="text-[11px] text-muted">{k}</p><p className="text-[15px] font-semibold tabular-nums text-ink">{fmt.int(v as number)}</p></div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- detect result */

function DetectResult({ d, source }: { d: Detection; source: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const [useCal, setUseCal] = useState(!!d.calibrated);
  const sentences = (d.sentences ?? []) as Sentence[];
  const flagged = sentences.filter((s) => s.signals.length).length;
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Sentence heatmap" desc={`${sentences.length} sentences · ${flagged} with named signals. Hover for the reason, click for details.`}
          action={d.calibrated && <label className="inline-flex items-center gap-2 text-[12.5px] text-muted">Calibrated<Switch size="sm" label="Show calibrated scores" checked={useCal} onChange={setUseCal} /></label>} />
        <div className="px-5 pb-5 pt-3 sm:px-6">
          <HeatLegend />
          <div className="mt-3 rounded-2xl bg-bg-subtle/50 p-4 hairline">
            {sentences.length ? <Heatmap text={source} sentences={sentences} selected={sel} onSelect={setSel} calibrated={useCal} /> : <p className="text-[13px] text-muted">No sentence scores (granularity was document).</p>}
          </div>
          {sel !== null && sentences[sel] && <div className="mt-4"><SentenceDetail s={sentences[sel]} onClose={() => setSel(null)} /></div>}
        </div>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader icon={GaugeIcon} title="Scores" desc={`Confidence ${d.confidence} · ${fmt.int(d.words)} words scanned · ${fmt.int(d.usage.allowance_words ?? Math.ceil(d.words / 5))} allowance words used`} />
          <div className="px-5 pb-5 pt-3 sm:px-6">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-bg-subtle/70 p-3">
              <div><p className="text-[11.5px] text-muted">Raw</p><p className="font-display text-[22px] font-semibold tabular-nums">{fmt.pct(d.ai_likelihood, 0)}</p></div>
              <Pill tone={verdictTone(d.verdict)} dot>{verdictLabel(d.verdict)}</Pill>
            </div>
            {d.calibrated && (
              <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-[#f6f3ff] p-3 ring-1 ring-inset ring-violet/15">
                <div>
                  <p className="text-[11.5px] text-[#5b3fd6]">Calibrated to <span className="font-mono">{d.calibrated.voice_id}</span></p>
                  <p className="font-display text-[22px] font-semibold tabular-nums">{fmt.pct(d.calibrated.ai_likelihood, 0)}</p>
                  <p className="text-[11.5px] text-muted">writer baseline {fmt.pct(d.calibrated.baseline, 1)}</p>
                </div>
                <Pill tone={verdictTone(d.calibrated.verdict)} dot>{verdictLabel(d.calibrated.verdict)}</Pill>
              </div>
            )}
            <div className="mt-4"><DetectorBars before={d.detectors ?? {}} /></div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Structure" desc="Document-level patterns" />
          <ul className="px-5 pb-5 pt-3 sm:px-6">
            {(d.structure ?? []).map((s) => {
              const info = STRUCTURE[s.feature as StructureId];
              return (
                <li key={s.feature} className="flex items-start gap-2.5 border-t border-line/60 py-2 first:border-t-0">
                  <span className={cn("mt-1 size-2 shrink-0 rounded-full", s.present ? "bg-ai" : "bg-black/15")} />
                  <div className="min-w-0 text-[12.5px]">
                    <p className={cn("font-medium", s.present ? "text-ink" : "text-muted")}>{info?.label ?? s.feature}{s.present && <span className="ml-1.5 text-[11px] font-normal text-[#c2381b]">present</span>}</p>
                    {s.present && <p className="text-muted">{info?.why}</p>}
                    {s.evidence && <p className="mt-0.5 italic text-ink-2">“{s.evidence}”</p>}
                  </div>
                </li>
              );
            })}
            {!d.structure?.length && <li className="text-[12.5px] text-muted">No structure features returned.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
