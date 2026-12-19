/**
 * Client for workers/humanize: jialinyyzz/humanizer (Gemma-4-12B fine-tune, Apache-2.0) served by llama-server.
 * Prompt and sampling follow the model card exactly: raw completion, no chat template,
 * instr + "\n\n" + draft + sep, temperature 1.0, top-p 0.95, top-k 0, min-p 0, repeat penalty 1.0, stop on EOS only.
 */
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "../config.ts";
import { registerReleaser, withModel } from "./gate.ts";
import { workerPool } from "./pool.ts";
import { durable, currentJob } from "../jobs/durable.ts";

const pf = JSON.parse(readFileSync(config.humanize.promptFormat, "utf8")) as { instr: string; sep: string; fingerprint: string };
// The card's byte-exact check: sha256 of the prompt for the draft "X" must start with the published fingerprint.
const check = createHash("sha256").update(pf.instr + "\n\nX" + pf.sep).digest("hex").slice(0, 16);
if (check !== pf.fingerprint) throw new Error(`humanizer prompt fingerprint mismatch: ${check} != ${pf.fingerprint}`);

export const promptFor = (draft: string) => pf.instr + "\n\n" + draft.trim() + pf.sep;

let proc: ChildProcess | null = null;

async function healthy(): Promise<boolean> {
  try {
    const r = await fetch(config.humanize.url + "/health", { signal: AbortSignal.timeout(2000) });
    return r.ok && (await r.text()).includes('"ok"');
  } catch { return false; }
}

function ggufPath(): string {
  if (config.humanize.gguf) return config.humanize.gguf;
  // Resolve (and download once) the pinned file through huggingface_hub so the revision is enforced.
  return execFileSync(config.detect.python, ["-c",
    `from huggingface_hub import hf_hub_download; print(hf_hub_download(${JSON.stringify(config.humanize.repo)}, ${JSON.stringify(config.humanize.file)}, revision=${JSON.stringify(config.humanize.revision)}))`,
  ], { encoding: "utf8" }).trim();
}

/** Local spawn mode only (legacy pool with HUMANIZE_SPAWN=1): start llama-server on demand. */
// Never with GPU_PROVIDER=vast: the serverless gateway routes and waits for capacity.
const spawnsLocally = () => workerPool().legacy && config.gpuProvider !== "vast" && config.humanize.spawn;

let starting: Promise<void> | null = null;
function ensureUp(): Promise<void> {
  // Parallel completions share one start-up.
  starting ??= startUp().finally(() => { starting = null; });
  return starting;
}

async function startUp() {
  if (config.gpuProvider === "vast") return; // The serverless gateway routes and waits for capacity.
  if (await healthy()) return;
  if (!proc || proc.exitCode !== null) {
    const port = new URL(config.humanize.url).port;
    proc = spawn("llama-server", ["-m", ggufPath(), "-c", String(8192 * config.humanize.parallel), "-np", String(config.humanize.parallel), "-ngl", "99", "--port", port, "--host", "127.0.0.1"], { stdio: "ignore" });
  }
  for (let i = 0; i < 240; i++) { if (await healthy()) return; await new Promise((r) => setTimeout(r, 500)); }
  throw Object.assign(new Error("Humanize worker did not start"), { code: "overloaded" });
}

async function stop() {
  if (proc && proc.exitCode === null) {
    proc.kill("SIGTERM");
    await new Promise<void>((r) => { proc!.once("exit", () => r()); setTimeout(r, 15_000); });
  }
  proc = null;
  await new Promise((r) => setTimeout(r, 1500)); // let the OS reclaim the model's memory
}

registerReleaser("humanize", stop);

export type Completion = { text: string; truncated: boolean };

/**
 * One paid GPU completion = one durable step ("humanize.completion"). n identical requests for one draft get distinct
 * step keys from durable()'s occurrence counter, so a retried job replays each saved completion instead of paying again.
 */
async function completeOne(draft: string): Promise<Completion> {
  const words = draft.trim().split(/\s+/).length;
  const params = { n_predict: Math.round(words * 2.2) + 128, temperature: 1.0, top_p: 0.95, top_k: 0, min_p: 0, repeat_penalty: 1.0, cache_prompt: true };
  return durable("humanize.completion", { draft, params }, async (step) => {
    if (spawnsLocally()) await ensureUp();
    const body = await workerPool().call("humanize", { prompt: promptFor(draft), ...params }, step, { timeoutMs: 10 * 60_000, signal: currentJob()?.signal }) as { content?: unknown; stop_type?: string; stopped_limit?: boolean } | null;
    if (!body || typeof body.content !== "string") throw new Error("humanize worker returned no completion");
    return { text: body.content.trim(), truncated: body.stop_type === "limit" || body.stopped_limit === true };
  });
}

/** n rewrites of each draft. In local mode this holds the model slot for the whole batch. */
export async function rewriteMany(drafts: string[], n: number, onProgress?: (done: number, total: number) => void): Promise<Completion[][]> {
  return withModel("humanize", async () => {
    const total = drafts.length * n;
    let done = 0;
    // Every (draft, copy) call across ALL drafts shares one bounded queue of HUMANIZE_PARALLEL in flight, so a GPU with
    // several llama-server slots stays busy across pieces. Calls start in a fixed order (draft by draft), which keeps
    // durable-step occurrence keys, and therefore crash replay, deterministic. Results keep their original positions.
    const out: Completion[][] = drafts.map(() => new Array<Completion>(n));
    const calls = drafts.flatMap((d, di) => Array.from({ length: n }, (_, k) => ({ d, di, k })));
    const limit = Math.max(1, config.humanize.parallel);
    let next = 0;
    const lane = async () => {
      while (next < calls.length) {
        const { d, di, k } = calls[next++];
        out[di][k] = await completeOne(d).finally(() => onProgress?.(++done, total));
      }
    };
    await Promise.all(Array.from({ length: Math.min(limit, calls.length) }, lane));
    return out;
  });
}

export const humanizerInfo = { repo: config.humanize.repo, revision: config.humanize.revision, file: config.humanize.file, license: "Apache-2.0 (Gemma 4 base terms apply)" };
