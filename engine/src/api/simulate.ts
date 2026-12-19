/**
 * Test-key responses (sk_test_). Same validation, same fact checks and the same response shapes as live keys,
 * deterministic for a given input, never billed and no model time spent:
 *   rewrite  the deterministic sweep plus mechanical clean-up (no Luna, no 12B); fidelity is really checked
 *   detect   scores derived from a hash of the text plus the real named-signal rules
 *   voices   real measured traits; the style card is assembled from the traits instead of written by Luna
 * Every simulated object carries a model name ending in "-test" so it can never be mistaken for live output.
 */
import { createHash } from "node:crypto";
import { countWords, confidenceFor, verdictFor, SIGNALS, type Detection, type Rewrite, type RewriteRequest, type DetectRequest, type SignalId, type TraceStage } from "contract";
import { sweep } from "../text/sweep.ts";
import { stripFraming, headingPolicy } from "../text/framing.ts";
import { tidy, mechanical } from "../text/post.ts";
import { compareFacts } from "../text/facts.ts";
import { wordDiff } from "../text/diff.ts";
import { explain } from "../signals.ts";
import { traitsOf, voiceMatch } from "../pipeline/voice.ts";
import { DETECT_MODEL, calibrate } from "../pipeline/detect.ts";
import { REWRITE_MODEL } from "../pipeline/rewrite.ts";
import { checkView, changedFromCheck, signalSummary, wantsDiff, withSummary } from "../pipeline/shape.ts";

/** Deterministic number in [0, 1) from text and a salt. */
export function unit(text: string, salt = ""): number {
  return createHash("sha256").update(salt + "\0" + text).digest().readUInt32BE(0) / 2 ** 32;
}

const SENT_END = /(?<=[.!?])["')\]]*\s+(?=["'(\[]?[A-Z0-9$])/g;
/** Same sentence spans as the detect worker (line breaks also end a sentence). */
export function sentenceSpans(text: string) {
  const spans: { start: number; end: number; text: string }[] = [];
  for (const line of text.matchAll(/[^\n]+/g)) {
    const seg = line[0];
    const cuts = [0, ...[...seg.matchAll(SENT_END)].map((m) => m.index! + m[0].length), seg.length];
    for (let i = 0; i < cuts.length - 1; i++) {
      const piece = seg.slice(cuts[i], cuts[i + 1]);
      const lead = piece.length - piece.trimStart().length;
      const body = piece.trim();
      if (body && /[A-Za-z0-9]/.test(body)) { const s = line.index! + cuts[i] + lead; spans.push({ start: s, end: s + body.length, text: body }); }
    }
  }
  return spans;
}

export async function simulatedDetection(text: string, req: Pick<DetectRequest, "granularity" | "explain"> & { calibration?: { voice_id: string; baseline: number } | null; platform?: string }, bias = 0): Promise<Detection> {
  const words = countWords(text);
  const sents = sentenceSpans(text);
  const ex = await explain(text, sents, req.platform ?? "blog");
  const hits = [...ex.sentence.values()].reduce((a, h) => a + h.length, 0) + ex.structure.filter((s) => s.present).length;
  // More named signals -> higher score; the hash only adds stable jitter.
  const p = Math.min(0.98, Math.max(0.02, 0.15 + Math.min(0.7, hits * 0.09) + (unit(text, "doc") - 0.5) * 0.12 + bias));
  const det: Detection = {
    id: "dt_test_" + createHash("sha256").update(text).digest("hex").slice(0, 12), object: "detection", model: DETECT_MODEL + "-test",
    verdict: verdictFor(p), ai_likelihood: Number(p.toFixed(4)), confidence: confidenceFor(words), words,
    detectors: { meld: Number(Math.min(0.99, p * (0.9 + unit(text, "m") * 0.2)).toFixed(4)), vanguard: Number(Math.min(0.99, p * (0.9 + unit(text, "v") * 0.2)).toFixed(4)), desklib: Number(Math.min(0.99, p * (0.9 + unit(text, "d") * 0.2)).toFixed(4)) },
    usage: { words_billed: 0, allowance_words: 0 },
  };
  if (req.calibration) {
    const c = calibrate(p, req.calibration.baseline);
    det.calibrated = { voice_id: req.calibration.voice_id, ai_likelihood: Number(c.toFixed(4)), baseline: req.calibration.baseline, verdict: verdictFor(c) };
  }
  if (req.granularity !== "document") {
    det.sentences = sents.map((s, i) => {
      const h = ex.sentence.get(i) ?? [];
      const sp = Math.min(0.99, Math.max(0.01, p + h.length * 0.12 + (unit(s.text, "s") - 0.5) * 0.3));
      return {
        text: s.text, start: s.start, end: s.end, ai_likelihood: Number(sp.toFixed(4)),
        ...(req.calibration ? { calibrated_likelihood: Number(calibrate(sp, req.calibration.baseline).toFixed(4)) } : {}),
        signals: h.map((x) => x.id),
        ...(req.explain !== false ? { explanations: h.map((x) => ({ id: x.id, label: SIGNALS[x.id as SignalId].label, why: SIGNALS[x.id as SignalId].why, ...(x.match ? { match: x.match } : {}) })) } : {}),
      };
    });
  }
  if (req.explain !== false) det.structure = ex.structure;
  return det;
}

export async function simulatedRewrite(req: RewriteRequest, voiceTraits?: ReturnType<typeof traitsOf> | null): Promise<{ result: Rewrite; failed: boolean }> {
  const t0 = Date.now();
  const source = req.text.replace(/\r\n/g, "\n").trim();
  const sw = sweep(source);
  // Same deterministic steps as live keys: headings policy and fact-free roadmap / recap / engagement / label removal.
  const heads = headingPolicy(sw.text, req.platform);
  const framed = stripFraming(heads.text);
  const final = mechanical(tidy(framed.text)).text;
  const facts = compareFacts(framed.text, final, { preserve: req.preserve });
  const failed = !facts.ok && req.fidelity === "strict";
  const status = facts.ok ? "pass" : failed ? "fail" : "warn";
  const wantDetail = req.include.includes("signals_detail");
  const src = await simulatedDetection(source, { granularity: wantDetail ? "sentence" : "document", explain: wantDetail, platform: req.platform });
  const out = failed ? null : await simulatedDetection(final, { granularity: wantDetail ? "sentence" : "document", explain: wantDetail, platform: req.platform }, -0.55);
  const spans = req.include.includes("spans");
  const trace: TraceStage[] = [
    { stage: "sweep", ms: 1, counts: { bold: sw.report.bold, dashes: sw.report.dashes, semicolons: sw.report.semicolons, emoji: sw.report.emoji, word_swaps: sw.report.swaps.length } },
    { stage: "sweep", ms: 1, counts: { headings_dropped: heads.dropped, framing_removed: framed.removed.length }, notes: framed.removed.map((x) => `${x.kind}: ${x.text.slice(0, 80)}`) },
    { stage: "reshape", ms: 0, notes: ["test key: skipped"] },
    { stage: "humanize", ms: 0, notes: ["test key: skipped"] },
    { stage: "post", ms: 1 },
    { stage: "verify", ms: 1, counts: { checks: facts.checks.length, failed: facts.checks.filter((c) => !c.ok).length } },
    { stage: "detect", ms: 0, notes: ["test key: simulated scores"] },
  ];
  const result: Rewrite = withSummary({
    id: "rw_test_" + createHash("sha256").update(JSON.stringify(req)).digest("hex").slice(0, 12), object: "rewrite", model: REWRITE_MODEL + "-test",
    duration_ms: Date.now() - t0,
    text: failed ? null : final,
    ...(req.platform === "thread" && !failed ? { posts: final.split(/\n\s*---\s*\n/).map((s) => s.trim()).filter(Boolean) } : {}),
    fidelity: {
      status,
      checks: facts.checks.map((c) => checkView(c, source, spans)),
      changed_facts: facts.ok ? [] : facts.checks.filter((c) => !c.ok).map(changedFromCheck),
      review: { status: "skipped", material_changes: 0, minor_differences: 0, repaired: false },
    },
    signals: {
      source: signalSummary(src, wantDetail),
      output: out ? signalSummary(out, wantDetail) : null,
    },
    usage: { words_in: countWords(source), words_out: failed ? 0 : countWords(final), words_billed: 0 },
    ...(wantsDiff(req) && !failed ? { diff: wordDiff(source, final) } : {}),
    ...(voiceTraits && !failed ? { voice_match: voiceMatch(voiceTraits, final) } : {}),
    ...(req.include.includes("trace") ? { trace } : {}),
    ...(!failed ? { structure: { status: "not_replanned" as const, same_place: 1, note: "Test keys keep the draft's plan (no replan), so paraphrase checks would likely flag this." } } : {}),
  }, req);
  return { result, failed };
}

export function simulatedVoice(samples: string[]) {
  const traits = traitsOf(samples);
  const firstSentences = samples.map((s) => sentenceSpans(s)[0]?.text).filter((x): x is string => !!x && x.length < 160).slice(0, 6);
  const style_card = {
    summary: `Test profile. Sentences average ${traits.sentence_length_mean} words; reading grade about ${traits.reading_grade}; ${traits.uses_em_dash ? "uses" : "avoids"} dashes; opens with ${traits.opens_with}.`,
    exemplars: firstSentences, habits: [], avoid: [],
  };
  const base = 0.03 + unit(samples.join("\n"), "voice") * 0.1;
  return { traits, style_card, baseline: { ai_likelihood_mean: Number(base.toFixed(4)), detectors: { meld: Number(base.toFixed(4)), vanguard: Number((base * 0.8).toFixed(4)), desklib: Number((base * 0.5).toFixed(4)) } } };
}
