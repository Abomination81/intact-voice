/**
 * Human reference for the detectors. `calibration/human.json` holds each detector's score distribution over 312 real
 * human texts (news, Wikipedia, blog posts; built by eval/build-calibration.py). Real writing is not scored 0: 15% of
 * it has at least one detector at 0.5 or above, and 41% has one above 0.15. So the pipeline does not chase 0. Each
 * detector gets a target at the human 90th percentile (kept between 0.10 and 0.35), and candidates are compared by
 * how far the worst detector sits from its own target.
 */
import { readFileSync } from "node:fs";
import type { DetectorName, ScoreResult } from "./workers/detect.ts";

type Cal = { generated: string; pooled_n: number; joint: Record<string, number>; detectors: Record<string, { quantiles: number[]; p90: number; fpr_at: Record<string, number> }> };
export const calibration: Cal = JSON.parse(readFileSync(new URL("./calibration/human.json", import.meta.url), "utf8"));

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const logit = (p: number) => { const q = clamp(p, 1e-6, 1 - 1e-6); return Math.log(q / (1 - q)); };
const DETS: DetectorName[] = ["meld", "vanguard", "desklib"];

/** Per-detector targets: the score 90% of human text stays under, never tighter than 0.10 or looser than 0.35. */
export const DETECTOR_TARGETS = Object.fromEntries(DETS.map((d) => [d, Number(clamp(calibration.detectors[d].p90, 0.1, 0.35).toFixed(3))])) as Record<DetectorName, number>;

/** Share of human texts (0-100) that score at or below p on this detector. */
export function humanPercentile(det: DetectorName, p: number): number {
  const q = calibration.detectors[det].quantiles;
  let i = 0;
  while (i < q.length - 1 && q[i + 1] <= p) i++;
  if (i >= q.length - 1) return 100;
  const span = q[i + 1] - q[i];
  return Math.round((i + (span > 0 ? clamp((p - q[i]) / span, 0, 1) : 0)) * 10) / 10;
}

/** Worst detector relative to its own target, in logits. At or below 0 means every detector is within its target. */
export function worstRelative(doc: ScoreResult["doc"]): number {
  return Math.max(...DETS.filter((d) => doc[d]).map((d) => logit(doc[d]!.p_ai) - logit(DETECTOR_TARGETS[d])));
}

export const overTarget = (doc: ScoreResult["doc"]) => DETS.filter((d) => doc[d] && doc[d]!.p_ai > DETECTOR_TARGETS[d]);
export const worstP = (doc: ScoreResult["doc"]) => Math.max(...DETS.filter((d) => doc[d]).map((d) => doc[d]!.p_ai));
