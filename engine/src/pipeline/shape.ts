/**
 * Result shaping shared by live rewrites (pipeline/rewrite.ts) and test keys (api/simulate.ts): everything the website
 * shows about a rewrite is built here from the pipeline's own outputs, so the API, the dashboard and the docs see the
 * same fields. Pure functions of their inputs (no clocks, no randomness); nothing here changes what the pipeline decides.
 */
import type { Detection, Rewrite, RewriteRequest, RewriteSummary } from "contract";
import type { FactCheck } from "../text/facts.ts";

type Span = { start: number; end: number };
type CheckView = Rewrite["fidelity"]["checks"][number];
type ChangedFactView = Rewrite["fidelity"]["changed_facts"][number];

/** kept / changed / missing for one protected fact. */
export const factStatus = (c: Pick<FactCheck, "ok" | "output">): "kept" | "changed" | "missing" => (c.ok ? "kept" : c.output === null ? "missing" : "changed");

/**
 * Fact checks run against the cleaned-up draft (after the deterministic sweep), so their source offsets point into that
 * text. Map each one back to the caller's own text: the occurrence of the same words nearest the original offset.
 * Dropped when the words are not in the caller's text verbatim (the sweep changed them), rather than pointing elsewhere.
 */
export function sourceSpanIn(text: string, fact: string, near: Span | undefined): Span | undefined {
  if (!near || !fact) return undefined;
  if (text.slice(near.start, near.end) === fact) return near;
  let best: number | null = null;
  for (let at = text.indexOf(fact); at >= 0; at = text.indexOf(fact, at + 1)) if (best === null || Math.abs(at - near.start) < Math.abs(best - near.start)) best = at;
  return best === null ? undefined : { start: best, end: best + fact.length };
}

/** One fact check as the API returns it; spans only with include=spans. */
export function checkView(c: FactCheck, source: string, includeSpans: boolean): CheckView {
  const sourceSpan = includeSpans ? sourceSpanIn(source, c.source, c.source_span) : undefined;
  return {
    type: c.type, source: c.source, output: c.output, ok: c.ok, status: factStatus(c),
    ...(sourceSpan ? { source_span: sourceSpan } : {}), ...(includeSpans && c.output_span ? { output_span: c.output_span } : {}),
  };
}

/** A failed deterministic check as a changed fact, with a plain-language reason. */
export function changedFromCheck(c: FactCheck): ChangedFactView {
  return {
    type: c.type, source: c.source, output: c.output, ...(c.output_span ? { position: c.output_span } : {}),
    explanation: c.output === null ? `"${c.source}" from your text is missing from the rewrite.` : `"${c.source}" in your text became "${c.output}" in the rewrite.`,
  };
}

/** A number in the rewrite that is not in the source. */
export function changedFromAdded(a: { text: string; start: number; end: number }): ChangedFactView {
  return { type: "number_unit", source: "", output: a.text, position: { start: a.start, end: a.end }, explanation: `"${a.text}" appears in the rewrite but not in your text.` };
}

/** Before or after scores: always the combined score, verdict, confidence and per-detector scores; the full detection with include=signals_detail. */
export function signalSummary(det: Detection, withDetail: boolean) {
  return {
    ai_likelihood: det.ai_likelihood, verdict: det.verdict, confidence: det.confidence, detectors: det.detectors,
    // A detection inside a rewrite is not billed on its own: the rewrite's usage covers it.
    ...(withDetail ? { detail: { ...det, usage: { words_billed: 0, allowance_words: 0 } } } : {}),
  };
}

/** The request as it ran, defaults filled in. */
export const settingsOf = (req: RewriteRequest) => ({
  platform: req.platform, strength: req.strength, fidelity: req.fidelity, voice_id: req.voice_id ?? null, preserve: req.preserve.length, include: [...req.include],
});

/** True when the caller asked for a diff (return_diff or include=diff). */
export const wantsDiff = (req: RewriteRequest) => req.return_diff || req.include.includes("diff");

/** The headline numbers, flat, computed from the detailed fields of a finished rewrite. */
export function summaryOf(r: Draft): RewriteSummary {
  return {
    ai_likelihood_before: r.signals.source.ai_likelihood,
    ai_likelihood_after: r.signals.output?.ai_likelihood ?? null,
    verdict_before: r.signals.source.verdict,
    verdict_after: r.signals.output?.verdict ?? null,
    fidelity_status: r.fidelity.status,
    facts_checked: r.fidelity.checks.length,
    facts_kept: r.fidelity.checks.filter((c) => c.ok).length,
    facts_changed: r.fidelity.changed_facts.length,
    voice_match: r.voice_match?.score ?? null,
    structure_status: r.structure?.status ?? null,
    words_in: r.usage.words_in, words_out: r.usage.words_out, words_billed: r.usage.words_billed,
    duration_ms: r.duration_ms,
  };
}

/** A rewrite result before its settings and summary are attached. */
export type Draft = Omit<Rewrite, "settings" | "summary"> & Partial<Pick<Rewrite, "settings" | "summary">>;

/**
 * Puts `settings` and `summary` right after the text in the response (agents read top-down), keeping every other field.
 * Call last, once usage and billing are final.
 */
export function withSummary(r: Draft, req: RewriteRequest): Rewrite {
  const { id, object, model, duration_ms, text, posts, ...rest } = r;
  delete (rest as Partial<Rewrite>).settings;
  delete (rest as Partial<Rewrite>).summary;
  const base = { id, object, model, duration_ms, text, ...(posts ? { posts } : {}) };
  return { ...base, settings: settingsOf(req), summary: summaryOf(r), ...rest } as Rewrite;
}
