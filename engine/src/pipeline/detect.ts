import { randomBytes } from "node:crypto";
import { countWords, confidenceFor, creditsFor, verdictFor, SIGNALS, type Detection, type SignalId } from "contract";
import { score, combined, sentenceLikelihood, sigmoid, type ScoreResult } from "../workers/detect.ts";
import { explain } from "../signals.ts";

export const DETECT_MODEL = "detect-2026-10";
export const newId = (prefix: string) => prefix + "_" + randomBytes(9).toString("base64url");

const logit = (p: number) => { const q = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return Math.log(q / (1 - q)); };

/**
 * Writer calibration: a writer whose own samples already read "AI-ish" to the detectors gets the excess removed,
 * so a plain writer can stay plain. Writers whose baseline is below 0.15 are not shifted.
 */
export function calibrate(p: number, baseline: number): number {
  const shift = Math.max(0, logit(baseline) - logit(0.15));
  return sigmoid(logit(p) - shift);
}

/**
 * What a detector sees after the text is published: Markdown heading and emphasis markers are not visible on a page,
 * and "## Title" lines alone push classifier scores toward AI. Markers become spaces so character offsets still match the input.
 */
export function rendered(text: string): string {
  return text
    .replace(/^(\s{0,3}#{1,6})(?=\s)/gm, (m) => " ".repeat(m.length))
    .replace(/(\*\*|__)(?=\S)([^*_\n]+?)(?<=\S)\1/g, (_m, mk: string, inner: string) => " ".repeat(mk.length) + inner + " ".repeat(mk.length));
}

export type DetectOptions = { granularity?: "document" | "sentence"; explain?: boolean; platform?: string; calibration?: { voice_id: string; baseline: number } | null };

/** Build a Detection from an existing worker result (lets the rewrite pipeline score source and output in one call). */
export async function buildDetection(text: string, res: ScoreResult, opts: DetectOptions = {}): Promise<Detection> {
  const words = countWords(text);
  const p = combined(res.doc);
  const detectors = Object.fromEntries(Object.entries(res.doc).map(([k, v]) => [k, Number(v!.p_ai.toFixed(4))]));
  const det: Detection = {
    id: newId("dt"), object: "detection", model: DETECT_MODEL,
    verdict: verdictFor(p), ai_likelihood: Number(p.toFixed(4)), confidence: confidenceFor(words), words, detectors,
    usage: { words_billed: words, allowance_words: creditsFor("detect", words) },
  };
  if (opts.calibration) {
    const c = calibrate(p, opts.calibration.baseline);
    det.calibrated = { voice_id: opts.calibration.voice_id, ai_likelihood: Number(c.toFixed(4)), baseline: opts.calibration.baseline, verdict: verdictFor(c) };
  }
  if (opts.granularity !== "document" && res.sentences) {
    const sents = res.sentences;
    const ex = opts.explain !== false ? await explain(text, sents, opts.platform) : null;
    det.sentences = sents.map((s, i) => {
      const pl = sentenceLikelihood(s.scores);
      const hits = ex?.sentence.get(i) ?? [];
      return {
        text: s.text, start: s.start, end: s.end, ai_likelihood: Number(pl.toFixed(4)),
        ...(opts.calibration ? { calibrated_likelihood: Number(calibrate(pl, opts.calibration.baseline).toFixed(4)) } : {}),
        signals: hits.map((h) => h.id),
        ...(opts.explain !== false ? { explanations: hits.map((h) => ({ id: h.id, label: SIGNALS[h.id as SignalId].label, why: SIGNALS[h.id as SignalId].why, ...(h.match ? { match: h.match } : {}) })) } : {}),
      };
    });
    if (ex) det.structure = ex.structure;
  } else if (opts.explain !== false) {
    const ex = await explain(text, [], opts.platform);
    det.structure = ex.structure;
  }
  return det;
}

export async function detect(text: string, opts: DetectOptions = {}): Promise<Detection> {
  const [res] = await score([rendered(text)], { sentences: opts.granularity !== "document" });
  return buildDetection(text, res, opts);
}
