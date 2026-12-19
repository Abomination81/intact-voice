/**
 * Engine CLI for local runs without the API:
 *   node src/cli.ts detect  <file> [--platform blog]
 *   node src/cli.ts voice   <file> <file> [...]            -> prints the voice profile JSON
 *   node src/cli.ts rewrite <file> [--platform x] [--strength standard] [--fidelity strict] [--voice voice.json] [--out out.json]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { RewriteRequest, Rewrite, Detection } from "contract";
import { detect } from "./pipeline/detect.ts";
import { buildVoice, VOICE_BUDGET_USD } from "./pipeline/voice.ts";
import { rewrite } from "./pipeline/rewrite.ts";
import { newBudget } from "./luna.ts";
import { releaseAll } from "./workers/gate.ts";

const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  platform: { type: "string", default: "blog" }, strength: { type: "string", default: "standard" }, fidelity: { type: "string", default: "strict" },
  voice: { type: "string" }, out: { type: "string" }, include: { type: "string", default: "trace,spans,signals_detail,voice_match" },
} });
const [cmd, ...files] = positionals;
try {
  if (cmd === "detect") {
    const d = Detection.parse(await detect(readFileSync(files[0], "utf8"), { granularity: "sentence", explain: true, platform: values.platform }));
    console.log(JSON.stringify(d, null, 2));
  } else if (cmd === "voice") {
    const budget = newBudget(VOICE_BUDGET_USD);
    const v = await buildVoice(files.map((f) => readFileSync(f, "utf8").replace(/<!--[^]*?-->/g, "").trim()), budget);
    console.log(JSON.stringify({ ...v, luna_usd: budget.accountedUsd }, null, 2));
  } else if (cmd === "rewrite") {
    const req = RewriteRequest.parse({ text: readFileSync(files[0], "utf8"), platform: values.platform, strength: values.strength, fidelity: values.fidelity, return_diff: true, include: values.include!.split(",") });
    const voice = values.voice ? JSON.parse(readFileSync(values.voice, "utf8")) : null;
    const out = await rewrite(req, { voice: voice ? { id: "voice_local", ...voice } : null, onStage: (e) => { if (!e.done || e.done === e.total) process.stderr.write(`[${e.stage}]${e.total ? ` ${e.done}/${e.total}` : ""}\n`); } });
    Rewrite.parse(out.result);
    if (values.out) writeFileSync(values.out, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ text: out.result.text, fidelity: out.result.fidelity.status, changed: out.result.fidelity.changed_facts, signals: { source: out.result.signals.source.ai_likelihood, output: out.result.signals.output?.ai_likelihood }, detectors: out.result.signals.output?.detail?.detectors, voice_match: out.result.voice_match?.score, luna_usd: out.luna_usd, trace: out.result.trace?.map((t) => `${t.stage} ${t.ms}ms ${JSON.stringify(t.counts ?? {})} ${(t.notes ?? []).join("; ")}`) }, null, 2));
  } else {
    console.error("usage: cli.ts detect|voice|rewrite <file...>"); process.exitCode = 1;
  }
} finally {
  await releaseAll();
}
