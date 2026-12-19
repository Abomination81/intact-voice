"use client";
/**
 * How the web app shows a finished run. Everything is drawn from the exact objects /v1 returns (contract `Rewrite`
 * and `Detection`): scores, per-detector numbers, sentence signals with their plain-language reasons, fact checks,
 * voice match and the word diff. Nothing is computed or invented here beyond labels.
 */
import { motion } from "motion/react";
import { useState } from "react";
import { ArrowRight, Check, Download, Fingerprint, Gauge as GaugeIcon, ListTree, ScanSearch, ShieldAlert, ShieldCheck, Wand2, X } from "lucide-react";
import { STRUCTURE, type StructureId } from "contract";
import { Gauge } from "@/components/charts/Charts";
import type { ApiClientError, Detection, Rewrite } from "@/lib/client";
import { cn } from "@/lib/cn";
import { DetectorBars, DiffView, HeatLegend, Heatmap, SentenceDetail, verdictLabel, verdictTone, type Sentence } from "@/components/dashboard/PlaygroundViz";
import { Btn, Card, CardHeader, CopyButton, EASE, Pill, Segmented } from "@/components/dashboard/ui";
import { ScoreChip, fmtInt, scoreTone } from "./parts";

export const PLATFORM_LABEL: Record<string, string> = { linkedin: "LinkedIn", blog: "Blog", x: "X post", thread: "X thread", email: "Email", generic: "Generic" };
const CHECK_LABEL: Record<string, string> = { number_unit: "Number", date: "Date", name: "Name", link: "Link", quote: "Quote", preserve: "Kept as is", claim: "Claim" };
const DETECTOR_NOTE = "Three open detectors score the text; the gauge is their combined AI-likelihood. A signal, not proof of authorship, and other detectors may score differently.";

/** Saves text as a file in the browser (nothing is uploaded). */
export function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------------------------------------------------------------- rewrite */

/** The output card's body: text, copy/export, before/after gauges and the fact check. */
export function RewriteOutput({ r, platform, voiceName, onCopied, onUse, onCheck }: {
  r: Rewrite; platform: string; voiceName: string | null; onCopied: () => void; onUse: (t: string) => void; onCheck: (t: string) => void;
}) {
  const text = r.text ?? "";
  const checks = r.fidelity.checks;
  const ok = checks.filter((c) => c.ok).length;
  const after = r.signals.output?.ai_likelihood ?? null;
  const exportAs = (ext: "txt" | "md") => { download(`rewrite.${ext}`, r.posts && r.posts.length > 1 ? r.posts.join("\n\n---\n\n") : text, ext === "md" ? "text/markdown" : "text/plain"); onCopied(); };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[14.5px] font-semibold text-ink">Rewritten</p>
          <Pill tone="accent" className="tabular-nums">Used {fmtInt(r.usage.words_billed)} words</Pill>
          <Pill tone={r.fidelity.status === "pass" ? "human" : r.fidelity.status === "warn" ? "mixed" : "ai"} dot>{r.fidelity.status === "pass" ? "Facts intact" : r.fidelity.status === "warn" ? "Check facts" : "Facts changed"}</Pill>
        </div>
        <span className="flex items-center gap-1" onClickCapture={onCopied}><CopyButton value={r.posts && r.posts.length > 1 ? r.posts.join("\n\n") : text} label="Copy text" showLabel /></span>
      </div>
      <p className="px-5 pt-1 text-[12px] text-muted sm:px-6">{voiceName ?? "No voice"} · {PLATFORM_LABEL[platform] ?? platform} · {fmtInt(r.usage.words_in)} words in, {fmtInt(r.usage.words_out)} out</p>
      {r.posts && r.posts.length > 1 ? (
        <ol className="mx-5 mt-3 max-h-[380px] space-y-2 overflow-y-auto sm:mx-6">
          {r.posts.map((p, i) => (
            <li key={i} className="whitespace-pre-wrap rounded-2xl bg-bg-subtle/60 p-3.5 text-[14.5px] leading-[1.65] text-ink hairline"><span className="mr-2 font-mono text-[11.5px] text-muted">{i + 1}/{r.posts!.length}</span>{p}</li>
          ))}
        </ol>
      ) : (
        <div className="mx-5 mt-3 max-h-[380px] overflow-y-auto whitespace-pre-wrap rounded-2xl bg-bg-subtle/60 p-4 text-[15px] leading-[1.7] text-ink hairline sm:mx-6">{text}</div>
      )}
      <div className="mx-5 mt-2 flex flex-wrap gap-1.5 sm:mx-6">
        <Btn size="sm" variant="ghost" onClick={() => exportAs("txt")}><Download strokeWidth={1.75} />.txt</Btn>
        <Btn size="sm" variant="ghost" onClick={() => exportAs("md")}><Download strokeWidth={1.75} />.md</Btn>
        <Btn size="sm" variant="ghost" onClick={() => onUse(text)}>Use as new draft</Btn>
        <Btn size="sm" variant="ghost" onClick={() => onCheck(text)}><ScanSearch strokeWidth={1.75} />Check the rewrite again</Btn>
      </div>

      <div className="mx-5 mt-4 grid grid-cols-2 gap-3 sm:mx-6">
        {[{ label: "Your draft", v: r.signals.source.ai_likelihood }, { label: "Rewrite", v: after }].map((g, i) => (
          <div key={g.label} className="relative flex flex-col items-center rounded-2xl p-3 hairline">
            {g.v === null ? <div className="grid h-[80px] place-items-center text-[12px] text-muted">Not scored</div> : <Gauge value={g.v} size={130} label={g.label} />}
            {i === 1 && <span className="absolute left-0 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 rounded-full bg-white p-1 shadow-[var(--shadow-card)] hairline sm:block"><ArrowRight className="size-3.5 text-muted" strokeWidth={2} /></span>}
          </div>
        ))}
      </div>
      <p className="mx-5 mt-2 text-[11.5px] leading-relaxed text-muted sm:mx-6">{DETECTOR_NOTE}</p>

      <div className="mx-5 mb-5 mt-4 rounded-2xl hairline sm:mx-6">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="inline-flex items-center gap-2 text-[13.5px] font-medium text-ink"><ShieldCheck className="size-4 text-human" strokeWidth={1.75} />Fact check</p>
          <span className={cn("text-[12px] font-medium tabular-nums", ok === checks.length ? "text-[#0A7A50]" : "text-[#B03A0B]")}>{checks.length ? `${ok} of ${checks.length} unchanged` : "No facts to protect"}</span>
        </div>
        <ul className="max-h-[260px] divide-y divide-line/70 overflow-y-auto">
          {checks.map((c, i) => (
            <motion.li key={c.source + i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + Math.min(i, 12) * 0.04, duration: 0.3 }} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", c.ok ? "bg-human/12 text-[#0A7A50]" : "bg-ai/12 text-[#B03A0B]")}>{c.ok ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}</span>
              <span className="w-[72px] shrink-0 text-[11.5px] font-medium uppercase tracking-[0.05em] text-muted">{CHECK_LABEL[c.type] ?? c.type}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink-2" title={c.source}>{c.source}{!c.ok && <span className="text-[#B03A0B]"> → {c.output ?? "missing"}</span>}</span>
            </motion.li>
          ))}
        </ul>
        {!!r.fidelity.changed_facts.length && (
          <div className="border-t border-line px-4 py-3">
            <p className="text-[12.5px] font-medium text-[#92560A]">{r.fidelity.changed_facts.length} changed {r.fidelity.changed_facts.length === 1 ? "fact" : "facts"} (standard fidelity keeps the rewrite and flags them)</p>
            <ul className="mt-1.5 space-y-1">
              {r.fidelity.changed_facts.map((c, i) => <li key={i} className="text-[12.5px] text-ink-2"><span className="font-mono">{c.source}</span> → <span className="font-mono font-semibold text-[#B03A0B]">{c.output ?? "missing"}</span></li>)}
            </ul>
          </div>
        )}
        {!!r.fidelity.notes?.length && <ul className="space-y-1 border-t border-line px-4 py-3 text-[12px] text-muted">{r.fidelity.notes.map((n, i) => <li key={i}>· {n}</li>)}</ul>}
      </div>
    </div>
  );
}

/** Full-width breakdown under the editor: sentence highlights with reasons, detectors, changes and voice match. */
export function RewriteBreakdown({ r, source }: { r: Rewrite; source: string }) {
  const [side, setSide] = useState<"output" | "source">("output");
  const [view, setView] = useState<"highlights" | "changes">("highlights");
  const [sel, setSel] = useState<number | null>(null);
  const output = r.text ?? "";
  const sentences = ((side === "output" ? r.signals.output?.detail?.sentences : r.signals.source.detail?.sentences) ?? []) as Sentence[];
  const text = side === "output" ? output : source;
  const flagged = sentences.filter((s) => s.ai_likelihood >= 0.65).length;
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
      <Card className="lg:col-span-2">
        <CardHeader icon={ListTree} title={view === "highlights" ? "Sentence by sentence" : "What changed"}
          desc={view === "highlights" ? (sentences.length ? `${sentences.length} sentences · ${flagged} still read as AI. Click a sentence for the reasons.` : "No sentence scores in this result.") : "Removed words struck through, added words in green."}
          action={<Segmented size="sm" label="View" value={view} onChange={(v) => { setView(v); setSel(null); }} options={[{ value: "highlights", label: "Highlights" }, { value: "changes", label: "Changes" }]} />} />
        <div className="px-5 pb-5 pt-3 sm:px-6">
          {view === "changes" ? (
            r.diff?.length ? <div className="max-h-[520px] overflow-y-auto rounded-2xl bg-bg-subtle/50 p-4 hairline"><DiffView ops={r.diff} /></div> : <p className="text-[13px] text-muted">No change list in this result.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Segmented size="sm" label="Text" value={side} onChange={(v) => { setSide(v); setSel(null); }} options={[{ value: "output", label: "Rewrite" }, { value: "source", label: "Your draft" }]} />
                <HeatLegend />
              </div>
              <div className="max-h-[520px] overflow-y-auto rounded-2xl bg-bg-subtle/50 p-4 hairline">
                {sentences.length ? <Heatmap text={text} sentences={sentences} selected={sel} onSelect={setSel} /> : <p className="whitespace-pre-wrap text-[14.5px] leading-[1.8] text-ink">{text}</p>}
              </div>
              {sel !== null && sentences[sel] && <div className="mt-3"><SentenceDetail s={sentences[sel]} onClose={() => setSel(null)} /></div>}
            </>
          )}
        </div>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader icon={GaugeIcon} title="Each detector" desc="Your draft → the rewrite" />
          <div className="px-5 pb-5 pt-3 sm:px-6">
            <DetectorBars before={r.signals.source.detail?.detectors ?? {}} after={r.signals.output?.detail?.detectors ?? null} />
            {r.structure && (
              <p className="mt-4 rounded-xl bg-bg-subtle/70 px-3 py-2 text-[12px] leading-relaxed text-muted">
                <span className={cn("font-medium", r.structure.status === "strong" ? "text-[#0A7A50]" : "text-[#92560A]")}>{r.structure.status === "strong" ? "Rebuilt from your facts." : r.structure.status === "weak" ? "Partly rebuilt." : "Wording-level rewrite."}</span>{" "}
                {r.structure.note ?? `${Math.round(r.structure.same_place * 100)}% of sentences kept their original place.`}
              </p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Fingerprint} title="Voice match" desc={r.voice_match ? "The rewrite measured against your voice" : "Pick a voice to compare the rewrite with your writing"}
            action={r.voice_match && <span className="font-display text-[22px] font-semibold tabular-nums text-ink">{Math.round(r.voice_match.score * 100)}%</span>} />
          <div className="px-5 pb-5 pt-3 sm:px-6">
            {r.voice_match ? (
              <ul className="space-y-1.5">
                {r.voice_match.traits.map((t) => (
                  <li key={t.trait} className="grid grid-cols-[18px_1fr_auto] items-center gap-2 text-[12.5px]">
                    <span className={cn("grid size-[18px] place-items-center rounded-full text-white", t.ok ? "bg-human" : "bg-mixed")}>{t.ok ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}</span>
                    <span className="truncate text-ink-2">{t.trait.replace(/_/g, " ")}</span>
                    <span className="font-mono text-[11.5px] tabular-nums text-muted">{String(t.target)} → <b className={cn("font-semibold", t.ok ? "text-ink" : "text-[#B03A0B]")}>{String(t.output)}</b></span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[12.5px] leading-relaxed text-muted">No voice was used, so the rewrite keeps your draft&apos;s own habits.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- detect */

export function DetectOutput({ d, onRewrite }: { d: Detection; onRewrite: () => void }) {
  const present = (d.structure ?? []).filter((s) => s.present);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[14.5px] font-semibold text-ink">AI check</p>
          <Pill tone="violet" className="tabular-nums">Used {fmtInt(d.usage.allowance_words ?? Math.ceil(d.usage.words_billed * 0.2))} words</Pill>
        </div>
        <span className="text-[11.5px] text-muted">{fmtInt(d.words)} words scanned · 1 word per 5</span>
      </div>
      <div className="flex flex-col items-center gap-4 px-5 pt-4 sm:flex-row sm:px-6">
        <div className="w-[180px] shrink-0"><Gauge value={d.ai_likelihood} size={180} label={verdictLabel(d.verdict)} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={verdictTone(d.verdict)} dot>{verdictLabel(d.verdict)}</Pill>
            <span className="text-[12px] text-muted">Confidence {d.confidence}</span>
          </div>
          <p className="mt-3 text-[13px] font-medium text-ink">Why it scored this way</p>
          <ul className="mt-2 space-y-1.5">
            {(present.length ? present : [null]).map((s, i) => (
              <li key={s?.feature ?? i} className="flex items-start gap-2 text-[12.5px] text-ink-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-violet" />
                {s ? <span><b className="font-medium text-ink">{STRUCTURE[s.feature as StructureId]?.label ?? s.feature}.</b> {STRUCTURE[s.feature as StructureId]?.why}{s.evidence ? <> “{s.evidence}”</> : null}</span> : "No document-level AI patterns found; the score comes from the sentences."}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-5 mt-4 sm:mx-6"><DetectorBars before={d.detectors ?? {}} /></div>
      <p className="mx-5 mt-2 text-[11.5px] leading-relaxed text-muted sm:mx-6">{DETECTOR_NOTE}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-6">
        <Btn size="sm" variant="accent" onClick={onRewrite}><Wand2 strokeWidth={1.75} />Rewrite this draft</Btn>
      </div>
    </div>
  );
}

export function DetectBreakdown({ d, source }: { d: Detection; source: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const sentences = (d.sentences ?? []) as Sentence[];
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
      <Card>
        <CardHeader icon={ListTree} title="Highlights" desc={sentences.length ? "Each sentence coloured by AI-likelihood. Click one for its signals." : "No sentence scores in this result."} action={<HeatLegend />} />
        <div className="px-5 pb-5 pt-3 sm:px-6">
          <div className="max-h-[560px] overflow-y-auto rounded-2xl bg-bg-subtle/50 p-4 hairline">
            {sentences.length ? <Heatmap text={source} sentences={sentences} selected={sel} onSelect={setSel} /> : <p className="whitespace-pre-wrap text-[14.5px] leading-[1.8] text-ink">{source}</p>}
          </div>
          {sel !== null && sentences[sel] && <div className="mt-3"><SentenceDetail s={sentences[sel]} onClose={() => setSel(null)} /></div>}
        </div>
      </Card>
      <Card>
        <CardHeader title="Sentence by sentence" desc="Highest first, with plain-language reasons" />
        <ul className="max-h-[620px] space-y-1.5 overflow-y-auto px-3 pb-4 pt-2 sm:px-4">
          {[...sentences].map((s, i) => ({ s, i })).sort((a, b) => b.s.ai_likelihood - a.s.ai_likelihood).map(({ s, i }, k) => (
            <motion.li key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + Math.min(k, 12) * 0.04, ease: EASE }} className="rounded-xl px-2.5 py-2 transition-colors hover:bg-bg-subtle/70">
              <button type="button" onClick={() => setSel(i)} className="flex w-full items-start gap-2.5 text-left">
                <ScoreChip value={s.ai_likelihood} className="mt-0.5 shrink-0" />
                <span className="min-w-0">
                  <span className={cn("block text-[13px] leading-relaxed", s.ai_likelihood >= 0.65 ? "text-ink" : "text-ink-2")}><span className={cn("rounded px-0.5", s.ai_likelihood >= 0.65 && scoreTone(s.ai_likelihood))}>{s.text}</span></span>
                  {!!s.explanations?.length && <span className="mt-1 block space-y-0.5">{s.explanations.map((x, j) => <span key={x.id + j} className="block text-[11.5px] text-muted"><b className="font-medium text-ink-2">{x.label}:</b> {x.why}</span>)}</span>}
                </span>
              </button>
            </motion.li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- failures */

/** A run that ended without a result: what happened in plain words; nothing was charged. */
export function RunFailure({ error, onRetry }: { error: ApiClientError; onRetry?: () => void }) {
  if (error.code === "fidelity_failed") {
    return (
      <div className="m-5 rounded-2xl bg-[#fff8eb] p-4 ring-1 ring-inset ring-mixed/25 sm:m-6">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-[#7a4f00]"><ShieldAlert className="size-4" strokeWidth={2} />Stopped: a fact would have changed</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#7a4f00]">Strict fact checking is on, so the rewrite was not returned and no words were used. Try again, try Standard fidelity to see the rewrite with the change flagged, or add the fact to your draft exactly as it should read.</p>
        {!!error.changed_facts?.length && (
          <ul className="mt-3 space-y-1.5">
            {error.changed_facts.map((c, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl bg-white/70 px-3 py-2 text-[13px]">
                <span className="w-[72px] shrink-0 text-[11.5px] font-medium uppercase tracking-[0.05em] text-muted">{CHECK_LABEL[c.type] ?? c.type}</span>
                <span className="font-mono">{c.source}</span><span className="text-muted">→</span><span className="font-mono font-semibold text-[#c2381b]">{c.output ?? "missing"}</span>
              </li>
            ))}
          </ul>
        )}
        {onRetry && <Btn size="sm" variant="primary" className="mt-3" onClick={onRetry}>Try again</Btn>}
      </div>
    );
  }
  const message = error.code === "quality_failed" ? "We couldn't produce a readable rewrite with better AI signals. No words were used, and your draft is still here. You can try again."
    : error.code === "capacity_unavailable" ? "The rewriting service was too busy to finish in time. Nothing was charged and your text was deleted. Please try again."
    : error.code === "result_expired" ? "The result was already delivered or expired, and we don't keep a copy. Run it again to get a new one."
    : error.code === "network_error" ? "Couldn't reach the service. If it isn't live yet, runs start working as soon as it launches."
    : error.code === "aborted" ? "Stopped. If the run had started, it may still finish on the server, but the result can only be collected by this page; nothing was saved."
    : error.message;
  return (
    <div className="m-5 rounded-2xl bg-[#fff4f0] p-4 text-[13px] ring-1 ring-inset ring-ai/20 sm:m-6" role="alert">
      <p className="font-medium text-[#8f2a12]">{error.code === "quality_failed" ? "Couldn't improve this draft" : error.code === "capacity_unavailable" ? "Couldn't finish" : error.code === "aborted" ? "Stopped" : "Something went wrong"}</p>
      <p className="mt-0.5 leading-relaxed text-[#8f2a12]/90">{message}</p>
      {error.request_id && <p className="mt-1.5 font-mono text-[11.5px] text-[#8f2a12]/70">{error.code} · {error.request_id}</p>}
      {onRetry && <Btn size="sm" className="mt-3" onClick={onRetry}>Try again</Btn>}
    </div>
  );
}
