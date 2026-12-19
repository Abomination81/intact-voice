/** Client for workers/detect. In local mode the engine starts the worker itself if it isn't running. */
import { spawn, type ChildProcess } from "node:child_process";
import { config, ROOT } from "../config.ts";
import { registerReleaser, withModel } from "./gate.ts";
import { workerPool } from "./pool.ts";
import { durable, currentJob } from "../jobs/durable.ts";

export const DETECTORS = ["meld", "vanguard", "desklib"] as const;
export type DetectorName = (typeof DETECTORS)[number];

export type DocScore = { p_ai: number; flagged?: boolean; family?: string; task?: string; score?: number };
export type SentenceScore = { start: number; end: number; text: string; scores: Partial<Record<DetectorName, number>> };
export type ScoreResult = { doc: Partial<Record<DetectorName, DocScore>>; sentences: SentenceScore[] | null };

let proc: ChildProcess | null = null;

async function healthy(): Promise<boolean> {
  try { return (await fetch(config.detect.url + "/health", { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; }
}

/** Local spawn mode only (legacy pool with DETECT_SPAWN=1): start the detect worker on demand. */
// Never with GPU_PROVIDER=vast: the serverless gateway routes and waits for capacity.
const spawnsLocally = () => workerPool().legacy && config.gpuProvider !== "vast" && config.detect.spawn;

async function ensureUp() {
  if (config.gpuProvider === "vast") return; // The serverless gateway routes and waits for capacity.
  if (await healthy()) return;
  if (!proc || proc.exitCode !== null) {
    proc = spawn(config.detect.python, [config.detect.script], {
      cwd: ROOT, stdio: ["ignore", "ignore", "inherit"],
      env: { ...process.env, DETECT_RESIDENT: config.mode === "gpu" ? "1" : "0", DETECT_PORT: new URL(config.detect.url).port },
    });
    proc.unref();
  }
  for (let i = 0; i < 120; i++) { if (await healthy()) return; await new Promise((r) => setTimeout(r, 500)); }
  throw Object.assign(new Error("Detect worker did not start"), { code: "overloaded" });
}

registerReleaser("detect", async () => {
  if (await healthy()) await fetch(config.detect.url + "/unload", { method: "POST", body: "{}", signal: AbortSignal.timeout(5000) }).catch(() => {});
});

/** One detect score batch = one durable step ("detect.score"): a retried job replays the saved scores. */
export async function score(texts: string[], opts: { detectors?: readonly DetectorName[]; sentences?: boolean } = {}): Promise<ScoreResult[]> {
  const input = { texts, detectors: [...(opts.detectors ?? DETECTORS)], sentences: !!opts.sentences };
  return withModel("detect", () => durable("detect.score", input, async (step) => {
    if (spawnsLocally()) await ensureUp();
    const body = await workerPool().call("detect", input, step, { timeoutMs: 15 * 60_000, signal: currentJob()?.signal }) as { results?: ScoreResult[]; error?: string } | null;
    if (!body?.results) throw new Error("Detect worker error: " + (body?.error ?? "no results"));
    return body.results;
  }));
}

const logit = (p: number) => { const q = Math.min(Math.max(p, 1e-6), 1 - 1e-6); return Math.log(q / (1 - q)); };
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** Worst-case logit across detectors: lower is more human. Used to pick between candidates. */
export function worstLogit(doc: ScoreResult["doc"]): number {
  return Math.max(...DETECTORS.filter((d) => doc[d]).map((d) => logit(doc[d]!.p_ai)));
}

/** Document AI likelihood shown to users: mean of the three detectors' probabilities. */
export function combined(doc: ScoreResult["doc"]): number {
  const ps = DETECTORS.filter((d) => doc[d]).map((d) => doc[d]!.p_ai);
  return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
}

/** Per-sentence likelihood: MELD's token scores carry most weight; classifiers are window-level. */
export function sentenceLikelihood(s: SentenceScore["scores"]): number {
  const parts: [number, number][] = [];
  if (s.meld !== undefined) parts.push([s.meld, 0.6]);
  if (s.vanguard !== undefined) parts.push([s.vanguard, 0.25]);
  if (s.desklib !== undefined) parts.push([s.desklib, 0.15]);
  const w = parts.reduce((a, [, b]) => a + b, 0);
  return w ? parts.reduce((a, [p, b]) => a + p * b, 0) / w : 0;
}
