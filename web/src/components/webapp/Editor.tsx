"use client";
/**
 * The web app editor: paste a draft, rewrite it (or check it for AI signals), watch the real pipeline stages over the
 * job's event stream, then read the full breakdown. The result arrives once (the server deletes it on delivery) and
 * lives only in this page; leaving with an uncopied rewrite asks first.
 * Without a plan, the free try (contract APP_TRIAL) allows one rewrite of up to 300 words: a slim banner, a word counter
 * that turns into "Choose a plan" past the free words, and a calm upgrade panel once the free rewrite is back.
 */
import { peekTryDraft, takeTryDraft } from "@/lib/try-draft";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ClipboardPaste, Eraser, FileText, Fingerprint, LoaderCircle, LockKeyhole, ScanSearch, ShieldCheck, Sparkles, Square, Wand2 } from "lucide-react";
import { LIMITS, PLATFORMS, countWords } from "contract";
import { ApiClientError, toApiError, type Detection, type Job, type JobEvent, type Rewrite, type Voice } from "@/lib/client";
import { updateJobProgress, type StageRow } from "@/lib/job-progress";
import { cn } from "@/lib/cn";
import { trackEvent } from "@/lib/consent";
import { appPlans, price, usd } from "@/lib/plans";
import { useDash } from "@/components/dashboard/context";
import { Btn, Card, EASE, Kbd, Pill, Segmented, inputBase } from "@/components/dashboard/ui";
import { useApp } from "./context";
import { useAllowance } from "./allowance";
import { LimitModalHost, openLimitModal } from "./LimitModal";
import { AccountState, NoPlanBanner, UpgradePrompt, WEB_APP_DATA, fmtInt } from "./parts";
import { DetectBreakdown, DetectOutput, PLATFORM_LABEL, RewriteBreakdown, RewriteOutput, RunFailure } from "./results";
import { InfoTip, TipRows } from "./InfoTip";

type Mode = "rewrite" | "detect";
type Strength = "light" | "standard" | "deep";
type Platform = (typeof PLATFORMS)[number];
type Run =
  | { phase: "idle" }
  | { phase: "running"; mode: Mode; seq: number; job: Job | null; stages: StageRow[]; waiting: string | null; source: string }
  | { phase: "done"; mode: Mode; seq: number; source: string; rewrite?: Rewrite; detection?: Detection; platform: Platform; voiceName: string | null; trial?: boolean }
  | { phase: "error"; mode: Mode; error: ApiClientError };

/** Plain-language names for the pipeline stages the job reports (contract PIPELINE_STAGES). */
const STAGE_LABEL: Record<string, string> = {
  parse: "Reading your draft", facts: "Finding the facts to protect", sweep: "Cleaning up AI formatting habits",
  replan: "Re-planning the post from your facts", reshape: "Reshaping the wording", split: "Splitting into pieces",
  humanize: "Rewriting in your voice", filter: "Filtering the rewrites", score: "Scoring each rewrite with three detectors",
  select: "Choosing the best-reading rewrite", post: "Final polish", verify: "Checking every fact against your draft", detect: "Scoring the result",
};
const PLATFORM_ORDER: Platform[] = ["linkedin", "blog", "x", "thread", "email", "generic"];
/** What each platform preset does (matches the engine's presets; see docs/concepts/platforms). */
const PLATFORM_HELP: Record<Platform, string> = {
  linkedin: "Written as a LinkedIn post. Headings removed.",
  blog: "Written as a blog post. Headings kept on posts of 400+ words; shorter posts keep the title only.",
  x: "Written as an X post. Headings removed. Length isn't enforced, so start from a short draft.",
  thread: "Split into separate posts. Most reliable with Light strength; Standard and Deep may return one post.",
  email: "Written as an email body. No subject line or sign-off is added.",
  generic: "No platform style. Headings kept on 400+ words, like Blog.",
};
const INCLUDE = ["trace", "spans", "signals_detail", "voice_match"] as const;

const SAMPLE_DRAFT = `In today's fast-paced world, getting paid on time matters more than ever. In this post, we'll explore how small teams can leverage automation to streamline their invoicing. It's important to note that invoices unpaid after 14 days are now escalated automatically. Our beta teams recovered $48,200 in late payments across 312 accounts in Q3. Moreover, the new reminders work seamlessly with QuickBooks and Xero. In conclusion, automation is the key to unlocking healthier cash flow. Learn more at https://example.com/reminders.`;

/** Per-browser editor defaults (Settings). Never text. */
export const DEFAULTS_KEY = "app.defaults";
export type EditorDefaults = { platform?: Platform; strength?: Strength; voice?: string; fidelity?: "strict" | "standard" };
export const readDefaults = (): EditorDefaults => { try { return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? "{}") as EditorDefaults; } catch { return {}; } };

export function Editor() {
  const { toast } = useDash();
  const { api, conn, sandbox, refreshAccount, setDirty } = useApp();
  const a = useAllowance();
  const id = useId();
  const reduce = useReducedMotion();
  const [defaults] = useState(readDefaults);
  // A draft pasted into the home page's "Try it on your own draft" box arrives here once, across sign-in.
  const [text, setText] = useState(() => (typeof window === "undefined" ? "" : peekTryDraft() ?? ""));
  useEffect(() => { takeTryDraft(); }, []);
  const [voiceId, setVoiceId] = useState(defaults.voice ?? "");
  const [platform, setPlatform] = useState<Platform>(defaults.platform ?? "linkedin");
  const [strength, setStrength] = useState<Strength>(defaults.strength ?? "standard");
  const [strict, setStrict] = useState((defaults.fidelity ?? "strict") === "strict");
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [run, setRun] = useState<Run>({ phase: "idle" });
  /** Wall clock for the progress timer, ticking only while a run is in flight (start = first tick). */
  const [clock, setClock] = useState<{ start: number; now: number } | null>(null);
  const seq = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const outRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<(m: Mode, t?: string) => void>(() => {});

  // Voices for the picker (ready ones only can be used).
  useEffect(() => {
    if (conn !== "ok") return;
    const ac = new AbortController();
    api.voices({ signal: ac.signal }).then((l) => setVoices(l.data), () => setVoices([]));
    return () => ac.abort();
  }, [api, conn]);
  useEffect(() => () => abort.current?.abort(), []);
  const running = run.phase === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setClock((c) => ({ start: c?.start ?? Date.now(), now: Date.now() })), 250);
    return () => clearInterval(t);
  }, [running]);

  const ready = (voices ?? []).filter((v) => v.status === "ready");
  const voice = ready.find((v) => v.id === voiceId) ?? null;
  const words = countWords(text);
  const cost = { rewrite: words, detect: Math.ceil(words * 0.2) };
  const tooShort = (m: Mode) => words < (m === "rewrite" ? LIMITS.rewrite_min_words : LIMITS.detect_min_words);
  const tooLong = words > LIMITS.max_words;
  // The free try: one rewrite of up to a.trialLeft words, no Check for AI (rewrites still show before/after scores).
  const trialMode = !sandbox && !!a?.onTrial;
  const overTrial = trialMode && words > (a?.trialLeft ?? 0);
  const usable = sandbox || (conn === "ok" && (!!a?.hasPlan || trialMode));
  const cantAfford = (m: Mode) => !sandbox && !!a && a.hasPlan && cost[m] > a.available;
  const deepLocked = !sandbox && !!a && !a.account.limits.deep;

  const onEvent = (e: JobEvent) => setRun((r) => {
    if (r.phase !== "running") return r;
    return updateJobProgress(r, e);
  });

  const start = async (mode: Mode, override?: string) => {
    const source = override ?? text;
    const n = countWords(source);
    if (running || !source.trim() || n > LIMITS.max_words || n < (mode === "rewrite" ? LIMITS.rewrite_min_words : LIMITS.detect_min_words)) return;
    if (!usable) return;
    if (trialMode && (mode === "detect" || n > (a?.trialLeft ?? 0))) return;
    if (cantAfford(mode) && !override) { openLimitModal(a?.enabled ? "payg" : "upgrade", cost[mode]); return; }
    if (override !== undefined) setText(override);
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    const n0 = ++seq.current;
    setClock(null);
    setDirty(false);
    setRun({ phase: "running", mode, seq: n0, job: null, stages: [], waiting: null, source });
    if (window.matchMedia("(max-width: 1023px)").matches) setTimeout(() => outRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
    const usedPlatform = platform, usedVoice = voice?.name ?? null, usedTrial = trialMode && mode === "rewrite";
    try {
      const job = mode === "rewrite"
        ? await api.rewrite({ text: source, platform, strength, fidelity: strict ? "strict" : "standard", return_diff: true, include: [...INCLUDE], ...(voice ? { voice_id: voice.id } : {}) }, { signal: ac.signal })
        : await api.detect({ text: source, granularity: "sentence", explain: true }, { signal: ac.signal });
      setRun((r) => (r.phase === "running" ? { ...r, job } : r));
      const final = await api.streamJob(job.id, { signal: ac.signal, onEvent });
      if (final.status === "succeeded" && final.result) {
        setRun({ phase: "done", mode, seq: n0, source, platform: usedPlatform, voiceName: usedVoice, trial: usedTrial,
          ...(mode === "rewrite" ? { rewrite: final.result as Rewrite } : { detection: final.result as Detection }) });
        if (mode === "rewrite") setDirty(true);
        // Funnel: the free try's one rewrite finished (usedTrial is never true in the sandbox). Nothing about the text is sent.
        if (usedTrial) trackEvent("trial_rewrite_done", { trial: true });
        toast(mode === "rewrite" ? "Rewrite ready" : "Check complete", { desc: mode === "rewrite" ? "Copy it before you leave: nothing is saved." : undefined });
      } else {
        setRun({ phase: "error", mode, error: final.error ? ApiClientError.fromJobError(final.error, final.error.code === "fidelity_failed" ? 422 : 0) : new ApiClientError({ status: 0, code: "internal_error", message: "The run failed. Nothing was charged." }) });
      }
    } catch (e) {
      const err = toApiError(e);
      // The free try's own refusals (over its words, email-link sign-in) say what to do; the plan modal doesn't fit them.
      if (err.code === "insufficient_words" && (usedTrial || !a?.hasPlan)) setRun({ phase: "error", mode, error: err });
      else if (err.code === "insufficient_words") { setRun({ phase: "idle" }); openLimitModal(a?.enabled ? "payg" : "upgrade", cost[mode]); }
      else if (err.code === "permission_denied" && err.param === "strength") { setRun({ phase: "idle" }); openLimitModal("upgrade"); toast("Deep strength needs Pro or above", { tone: "info" }); }
      else setRun({ phase: "error", mode, error: err });
    } finally {
      void refreshAccount();
    }
  };
  useEffect(() => { startRef.current = (m, t) => void start(m, t); });

  const stop = () => abort.current?.abort();
  const onKey = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void start(e.shiftKey ? "detect" : "rewrite"); }
  };
  const paste = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) setText(t); } catch { toast("Paste blocked", { desc: "Your browser blocked clipboard access. Use ⌘V in the box instead.", tone: "info" }); }
  };
  const clear = () => { setText(""); setRun({ phase: "idle" }); setDirty(false); };
  const footNote = !usable ? (conn === "offline" ? "Runs start working as soon as the service is live." : conn === "loading" ? "Loading your account…"
      : a && !a.hasPlan && a.trial?.status === "needs_oauth" ? <>Free try needs Google or Microsoft sign-in. <Link href="/app/settings" className="font-medium text-accent hover:underline">Add one</Link> or <Link href="/app/billing#plans" className="font-medium text-accent hover:underline">choose a plan</Link>.</>
      : a && !a.hasPlan ? <>Choose a web app plan to start. <Link href="/app/billing#plans" className="font-medium text-accent hover:underline">See plans</Link></> : "Your account didn't load.")
    : overTrial ? <>Your free try covers up to {fmtInt(a?.trialLeft ?? 0)} words. <Link href="/app/billing#plans" className="font-medium text-accent hover:underline">Choose a plan</Link> to rewrite longer drafts.</>
    : trialMode ? (tooShort("rewrite") ? <>Add at least {LIMITS.rewrite_min_words} words to rewrite. Your free try covers up to {fmtInt(a?.trialLeft ?? 0)}.</> : <>Your free rewrite · up to {fmtInt(a?.trialLeft ?? 0)} words. Check for AI comes with a plan.</>)
    : tooLong ? <span className="text-[#B03A0B]">Drafts can be up to {fmtInt(LIMITS.max_words)} words.</span>
    : tooShort("rewrite") ? <>Add at least {LIMITS.rewrite_min_words} words to rewrite ({LIMITS.detect_min_words} to check).</>
    : cantAfford("rewrite") && a ? <span className="text-[#92560A]">{a.capReached ? `Pay-as-you-go cap reached until ${a.resets}.` : a.paused ? `Fair-use pause until ${a.resets}.` : a.reached ? `This month's words are used until ${a.resets}.` : "Not enough words left for this draft."} <button type="button" onClick={() => openLimitModal(a.enabled ? "payg" : "upgrade", cost.rewrite)} className="font-medium underline">See options</button></span>
    : a?.reached && a.enabled ? <>Pay as you go · this rewrite ≈ {usd(Math.ceil(cost.rewrite / 1000) * a.rate)} · Check uses {fmtInt(cost.detect)} words</>
    : <>Rewrite uses {fmtInt(cost.rewrite)} words · Check for AI uses {fmtInt(cost.detect)}{sandbox ? " (sandbox: not billed)" : ""}</>;

  return (
    <>
      <RemainingBar />
      <TrialBar />

      <div className="mb-5 mt-6 flex flex-col gap-1 sm:mb-6">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">Editor</h1>
        <p className="max-w-[680px] text-[14.5px] leading-relaxed text-muted">Paste a draft, rewrite it so it reads like you wrote it, and check it for AI signals. Every number, name, date and link is checked against your original.</p>
      </div>

      <AccountState className="mb-5" />
      {!(run.phase === "done" && run.trial) && <NoPlanBanner className="mb-5" />}
      <UpgradePrompt className="mb-5" />

      <div className="grid items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 sm:px-6">
            <label htmlFor={`${id}-draft`} className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-ink"><FileText className="size-4 text-muted" strokeWidth={1.75} />Your draft</label>
            <div className="flex items-center gap-1">
              <Btn size="sm" variant="ghost" onClick={paste} disabled={running}><ClipboardPaste strokeWidth={1.75} /><span className="max-sm:sr-only">Paste</span></Btn>
              <Btn size="sm" variant="ghost" onClick={() => setText(SAMPLE_DRAFT)} disabled={running}><Sparkles strokeWidth={1.75} /><span className="max-sm:sr-only">Sample</span></Btn>
              <Btn size="sm" variant="ghost" onClick={clear} disabled={!text || running}><Eraser strokeWidth={1.75} /><span className="max-sm:sr-only">Clear</span></Btn>
            </div>
          </div>
          <div className="px-5 pt-3 sm:px-6">
            <textarea id={`${id}-draft`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} disabled={running}
              placeholder="Paste a blog post, LinkedIn post, email or newsletter draft…" spellCheck
              className={cn(inputBase, "block min-h-[300px] w-full resize-y bg-bg-subtle/40 px-4 py-3.5 text-[15px] leading-[1.7] disabled:opacity-70 sm:min-h-[380px]")} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted tabular-nums">
              {trialMode ? (overTrial ? <Link href="/app/billing#plans" className="font-medium text-accent hover:underline">Choose a plan ›</Link>
                : <span>{fmtInt(words)} of {fmtInt(a?.trialLeft ?? 0)} free words</span>)
                : <span>{fmtInt(words)} words · {fmtInt(text.length)} characters</span>}
              <span className="hidden items-center gap-1 sm:inline-flex"><Kbd>⌘</Kbd><Kbd>↵</Kbd> rewrite · <Kbd>⇧</Kbd><Kbd>⌘</Kbd><Kbd>↵</Kbd> check</span>
            </div>
          </div>

          <div className="mt-4 space-y-4 border-t border-line px-5 py-4 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-voice`} className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2"><Fingerprint className="size-3.5 text-muted" strokeWidth={1.75} />Voice</label>
                <select id={`${id}-voice`} value={voice ? voiceId : ""} onChange={(e) => setVoiceId(e.target.value)} disabled={running} className={cn(inputBase, "h-10 w-full cursor-pointer bg-white px-3 text-[14px]")}>
                  <option value="">No voice (keep the draft&apos;s habits)</option>
                  {ready.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <p className="mt-1.5 text-[11.5px] text-muted">
                  {a ? <>{a.account.limits.voices_used} of {a.account.limits.voices >= 1e6 ? "unlimited" : a.account.limits.voices} voices · </> : null}
                  <Link href="/app/voices" className="text-accent hover:underline">{ready.length ? "Manage" : "Create a voice"}</Link>
                </p>
              </div>
              <div>
                <span className="mb-1.5 flex items-center gap-1 text-[12.5px] font-medium text-ink-2">Strength
                  <InfoTip label="strength">
                    How much the draft is reworked. Your facts stay the same at every strength.
                    <TipRows rows={[
                      ["Light", "Changes the wording only. Structure, sentence order and paragraphs stay."],
                      ["Standard", "Rebuilds the piece from its facts with a new plan: new structure, new sentences. Moves AI-detector scores the most."],
                      ["Deep", "Like Standard, with more rewrite attempts per section, keeping the best. For heavy AI drafts. Pro plan and above."],
                    ]} />
                  </InfoTip>
                </span>
                <Segmented label="Rewrite strength" value={strength} className="w-full [&>button]:flex-1"
                  onChange={(v) => { if (v === "deep" && deepLocked) { openLimitModal("upgrade"); toast("Deep strength is on Pro, Ultra and Unlimited", { tone: "info" }); return; } setStrength(v); }}
                  options={[{ value: "light", label: "Light" }, { value: "standard", label: "Standard" }, { value: "deep", label: <>Deep {deepLocked && <span className="rounded-full bg-violet/12 px-1.5 text-[10px] font-semibold text-violet">Pro</span>}</> }]} />
                <p className="mt-1.5 text-[11.5px] text-muted">{strength === "light" ? "Edits wording only." : strength === "standard" ? "Rewrites from your facts with a new plan." : "More rewrites per piece, for heavy AI drafts."}</p>
              </div>
            </div>
            <div>
              <span className="mb-1.5 flex items-center gap-1 text-[12.5px] font-medium text-ink-2">Platform
                <InfoTip label="platform">
                  Where you&apos;ll post it. The rewrite is shaped for that kind of post and follows its formatting rules.
                  <TipRows rows={PLATFORM_ORDER.map((p) => [PLATFORM_LABEL[p], PLATFORM_HELP[p]])} />
                  <span className="mt-2 block text-muted">Every platform also removes bold text, emoji bullets, dashes inside sentences, and lines that only announce, recap or ask readers to comment. Hashtags are never added.</span>
                </InfoTip>
              </span>
              <div role="radiogroup" aria-label="Platform preset" className="flex flex-wrap gap-1.5">
                {PLATFORM_ORDER.map((p) => {
                  const on = platform === p;
                  return (
                    <button key={p} type="button" role="radio" aria-checked={on} onClick={() => setPlatform(p)} disabled={running} title={PLATFORM_HELP[p]}
                      className={cn("relative h-8 rounded-full px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent", on ? "text-white" : "bg-white text-ink-2 hairline hover:bg-bg-subtle hover:text-ink")}>
                      {on && <motion.span layoutId={`${id}-chip`} transition={{ type: "spring", stiffness: 520, damping: 38 }} className="absolute inset-0 rounded-full bg-ink" />}
                      <span className="relative">{PLATFORM_LABEL[p]}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">{PLATFORM_HELP[platform]}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 hairline">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[13.5px] font-medium text-ink">Strict fact check
                  <InfoTip label="the fact check">
                    Every rewrite is checked against your draft.
                    <TipRows rows={[
                      ["Checked by code", "Numbers, dates, units and links must match exactly."],
                      ["Checked by AI review", "Names, quotes and claims are compared for changed meaning."],
                      ["Strict", "If any fact would change, the rewrite stops, you see what changed, and nothing is charged. The default."],
                      ["Standard", "You still get the rewrite, with warnings marking each changed fact, so you can fix it yourself."],
                    ]} />
                  </InfoTip>
                </p>
                <p className="text-[12px] text-muted">{strict ? "If any fact would change, stop and charge nothing." : "Keep the rewrite and flag any changed fact."}</p>
              </div>
              <Segmented size="sm" label="Fidelity" value={strict ? "strict" : "standard"} onChange={(v) => setStrict(v === "strict")} options={[{ value: "strict", label: "Strict" }, { value: "standard", label: "Standard" }]} />
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-b-[20px] border-t border-line bg-bg-subtle/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-[12px] leading-snug text-muted tabular-nums">{footNote}</p>
            <div className="flex gap-2">
              {running ? (
                <Btn onClick={stop} className="flex-1 sm:flex-none"><Square className="!size-3.5 fill-current" />Stop</Btn>
              ) : (
                <>
                  <Btn onClick={() => void start("detect")} disabled={!usable || trialMode || tooShort("detect") || tooLong} title={trialMode ? "Check for AI comes with a plan" : undefined} className={cn("flex-1 sm:flex-none", cantAfford("detect") && "opacity-60")}><ScanSearch strokeWidth={1.75} />Check for AI</Btn>
                  <Btn variant="accent" onClick={() => void start("rewrite")} disabled={!usable || overTrial || tooShort("rewrite") || tooLong} className={cn("flex-1 sm:flex-none", cantAfford("rewrite") && "opacity-60")}><Wand2 strokeWidth={1.75} />Rewrite</Btn>
                </>
              )}
            </div>
          </div>
        </Card>

        <div ref={outRef} className="scroll-mt-32">
          <Card className="min-h-[300px]">
            <AnimatePresence mode="wait" initial={false}>
              {run.phase === "running" ? (
                <motion.div key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Progress run={run} elapsed={clock ? (clock.now - clock.start) / 1000 : 0} />
                </motion.div>
              ) : run.phase === "done" ? (
                <motion.div key={`res-${run.seq}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
                  {run.rewrite ? <RewriteOutput r={run.rewrite} platform={run.platform} voiceName={run.voiceName} onCopied={() => setDirty(false)}
                    onUse={(t) => { setText(t); setRun({ phase: "idle" }); setDirty(false); }} onCheck={(t) => startRef.current("detect", t)} />
                    : run.detection ? <DetectOutput d={run.detection} onRewrite={() => startRef.current("rewrite", run.source)} /> : null}
                </motion.div>
              ) : run.phase === "error" ? (
                <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <RunFailure error={run.error} onRetry={() => void start(run.mode)} />
                </motion.div>
              ) : (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <EmptyOutput />
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
          <p className="mt-3 flex items-start gap-2 px-1 text-[12px] leading-relaxed text-muted">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span>{WEB_APP_DATA}</span>
          </p>
        </div>
      </div>

      {run.phase === "done" && run.trial && run.rewrite && <TrialUpgrade />}

      <AnimatePresence>
        {run.phase === "done" && run.rewrite && (
          <motion.div key={`rb-${run.seq}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <RewriteBreakdown r={run.rewrite} source={run.source} />
          </motion.div>
        )}
        {run.phase === "done" && run.detection && (
          <motion.div key={`db-${run.seq}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <DetectBreakdown d={run.detection} source={run.source} />
          </motion.div>
        )}
      </AnimatePresence>

      <LimitModalHost />

      <p className="mt-6 text-center text-[11.5px] leading-relaxed text-muted">
        AI-likelihood scores are signals, not proof of authorship, and other detectors may score differently. Use is subject to the <Link href="/legal/acceptable-use" className="text-accent hover:underline">Acceptable Use Policy</Link>.
      </p>
    </>
  );
}

function RemainingBar() {
  const a = useAllowance();
  if (!a || !a.hasPlan) return null;
  const over = a.overWords > 0;
  return (
    <div className="sticky top-14 z-20 -mx-4 border-b border-line/70 bg-[#fbfbfd]/85 px-4 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-3 text-[12.5px]">
        <span className="shrink-0 font-medium text-ink tabular-nums">
          {a.unlimited ? <>Unlimited <span className="font-normal text-muted">· {fmtInt(a.used)} used</span></>
            : over ? <>{fmtInt(a.overWords)} <span className="font-normal text-muted">over · {usd(a.accrued)}{a.enabled ? ` of ${usd(a.cap, false)}` : ""}</span></>
            : <><motion.span key={a.left} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}>{fmtInt(a.left)}</motion.span> <span className="font-normal text-muted">words left</span></>}
        </span>
        <div className="h-1.5 min-w-[60px] flex-1 overflow-hidden rounded-full bg-black/[.07]" role="meter" aria-label="Words used this month" aria-valuemin={0} aria-valuemax={a.unlimited ? undefined : a.total} aria-valuenow={a.used}>
          <motion.div className="h-full rounded-full" initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, a.ratio * 100)}%`, backgroundColor: a.capReached || (a.ratio >= 1 && !a.enabled && !a.unlimited) ? "var(--ai)" : a.ratio >= 1 ? "var(--mixed)" : a.ratio > 0.9 ? "var(--ai)" : a.ratio > 0.8 ? "var(--mixed)" : "var(--accent)" }}
            transition={{ duration: 0.9, ease: EASE }} />
        </div>
        <span className="hidden shrink-0 text-muted tabular-nums sm:inline">{fmtInt(a.used)}{a.unlimited ? "" : ` / ${fmtInt(a.total)}`} · resets {a.resets}</span>
        <Link href="/app/usage" className="shrink-0 font-medium text-accent hover:text-accent-ink">Usage</Link>
      </div>
    </div>
  );
}

/** The free try's slim banner, in place of the words-left bar (which needs a plan). */
function TrialBar() {
  const a = useAllowance();
  const { sandbox } = useApp();
  if (!a?.onTrial || sandbox) return null;
  return (
    <div className="sticky top-14 z-20 -mx-4 border-b border-line/70 bg-[#fbfbfd]/85 px-4 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex items-center justify-between gap-3 text-[12.5px]">
        <span className="font-medium text-ink">Your first {fmtInt(a.trial?.words ?? a.trialLeft)} words are free.</span>
        <Link href="/app/billing#plans" className="shrink-0 font-medium text-accent hover:text-accent-ink">See plans ›</Link>
      </div>
    </div>
  );
}

/** After the free rewrite: a calm next step. Prices from plans.ts; Pro is the recommended plan. */
function TrialUpgrade() {
  const basic = appPlans[0];
  const pro = appPlans.find((p) => p.highlight === "recommended");
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
      <Card className="mt-4 flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink">Keep writing like this. Plans from {usd(price(basic, "annual"))} a month.</p>
          {pro && <p className="mt-1 text-[13px] leading-relaxed text-muted">{pro.name} is the one we recommend: {fmtInt(pro.words ?? 0)} words a month, Deep mode and {pro.kpis.find((k) => k.label === "Voices")?.value ?? ""} voice profiles, {usd(price(pro, "annual"))}/mo billed yearly.</p>}
        </div>
        <Link href="/app/billing#plans" className="shrink-0 text-[14px] font-medium text-accent hover:text-accent-ink">Choose a plan ›</Link>
      </Card>
    </motion.div>
  );
}

function Progress({ run, elapsed }: { run: Extract<Run, { phase: "running" }>; elapsed: number }) {
  const est = run.job?.estimated_seconds ?? null;
  // Time-based, from the job's own estimate; it never claims to be done before the job says so.
  const pct = est ? Math.min(0.95, elapsed / est) : null;
  const last = run.stages.at(-1);
  return (
    <div className="px-5 py-6 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14.5px] font-semibold text-ink">{run.waiting ? "Waiting for a worker" : run.mode === "rewrite" ? "Rewriting" : "Checking for AI signals"}</p>
        <Pill tone="accent" className="tabular-nums"><LoaderCircle className="size-3 animate-spin" />{elapsed.toFixed(0)}s{est && run.stages.length > 0 && !run.waiting ? ` of ~${est}s` : ""}</Pill>
      </div>
      <ol className="mt-5 space-y-2.5" aria-live="polite">
        <StageLine label={run.job ? "Draft received" : "Sending your draft"} state={run.job ? "done" : "active"} />
        {run.waiting && <StageLine label={run.waiting} state="active" />}
        {run.stages.map((s) => (
          <StageLine key={s.id} label={STAGE_LABEL[s.id] ?? s.id} state={s === last ? "active" : "done"}
            extra={s.total ? `${s.done ?? 0}/${s.total}` : s.note && s.note !== "test key: simulated" ? s.note : undefined} />
        ))}
        {run.job && !run.stages.length && !run.waiting && <StageLine label={run.mode === "rewrite" ? "Starting" : "Scoring sentences"} state="active" />}
      </ol>
      <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-black/[.06]">
        {pct === null ? <motion.div className="h-full w-1/3 rounded-full bg-ink" animate={{ x: ["-100%", "300%"] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
          : <motion.div className="h-full rounded-full bg-ink" animate={{ width: `${Math.max(4, pct * 100)}%` }} transition={{ duration: 0.4, ease: "linear" }} />}
      </div>
      <p className="mt-5 text-[12px] leading-relaxed text-muted">{run.mode === "rewrite" ? "The first run can take several minutes while a worker starts. Once ready, rewrites usually take under two minutes; longer drafts and Deep take longer. Keep this tab open while it works." : "Checks take a few seconds per 1,000 words once a worker is ready."} Nothing is charged for a run that fails.</p>
    </div>
  );
}

function StageLine({ label, state, extra }: { label: string; state: "active" | "done"; extra?: string }) {
  return (
    <motion.li initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }} className="flex items-center gap-3">
      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold transition-colors", state === "done" ? "bg-human text-white" : "bg-accent text-white")}>
        {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : <LoaderCircle className="size-3.5 animate-spin" strokeWidth={2.5} />}
      </span>
      <span className={cn("min-w-0 flex-1 text-[13.5px]", state === "active" ? "font-medium text-ink" : "text-ink-2")}>{label}</span>
      {extra && <span className="max-w-[45%] truncate font-mono text-[11.5px] tabular-nums text-muted" title={extra}>{extra}</span>}
    </motion.li>
  );
}

function EmptyOutput() {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center">
      <div className="relative">
        <span className="grid size-14 place-items-center rounded-2xl bg-accent-soft hairline"><Wand2 className="size-6 text-accent" strokeWidth={1.75} /></span>
        <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-human text-white shadow"><ShieldCheck className="size-3.5" strokeWidth={2} /></span>
      </div>
      <p className="mt-4 text-[15px] font-medium text-ink">Your rewrite appears here</p>
      <p className="mt-1 max-w-[360px] text-[13px] leading-relaxed text-muted">You&apos;ll get the rewritten text, before-and-after AI-likelihood scores from three detectors, every fact we checked, and the sentences that still read as AI, with reasons.</p>
    </div>
  );
}
