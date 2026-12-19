/**
 * Named signals for Detect: the slopless checker's findings mapped to the contract's signal and structure ids,
 * plus two rules it lacks (rule of three, no reader action). Signals explain a score; they are not the score.
 */
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { SIGNALS, STRUCTURE, type SignalId, type StructureId } from "contract";
import { config, ROOT } from "./config.ts";

const BRIDGE = resolve(ROOT, "engine/vendor/slopless/bridge.py");

type Finding = { tier: number; id: string; level: "FIX" | "LOOK"; line: number; match: string; advice: string };
type SloplessReport = { words: number; sentences: number; findings: Finding[]; stats: Record<string, number> };

export function runSlopless(text: string, platform = "blog", source?: string): Promise<SloplessReport> {
  return new Promise((ok, fail) => {
    const child = execFile(config.detect.python, ["-I", "-B", BRIDGE], { timeout: 15_000, maxBuffer: 4 * 1024 * 1024, env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "en_US.UTF-8", PYTHONIOENCODING: "utf-8" } },
      (err, stdout) => { if (err) return fail(new Error("slopless check failed: " + err.message)); try { ok(JSON.parse(stdout)); } catch (e) { fail(e as Error); } });
    child.stdin!.end(JSON.stringify({ text, platform, source }));
  });
}

const FINDING_TO_SIGNAL: Record<string, SignalId> = {
  "hook-formula": "hook_formula", "negative-parallelism": "not_x_but_y", "corrective-framing": "not_x_but_y",
  "participial-rider": "trailing_ing_clause", "style-words": "vocabulary_tell", "hedge-cluster": "hedge_cluster",
  "uniform-rhythm": "uniform_rhythm", "em-dash": "formatting_tell", "emoji-bullets": "formatting_tell", "bold": "formatting_tell",
  "inline-header-bullets": "formatting_tell", "inflation": "inflation_frame", "chat-leftover": "stock_opener",
};
const FINDING_TO_STRUCTURE: Record<string, StructureId> = {
  roadmap: "announced_thesis", "restated-close": "restated_close", recap: "summary_section", "old-vs-new": "old_vs_new_frame",
};

export type SentenceSpan = { start: number; end: number; text: string };
export type Explained = { sentence: Map<number, { id: SignalId; match?: string }[]>; structure: { feature: StructureId; present: boolean; evidence?: string }[] };

function sentenceFor(text: string, sents: SentenceSpan[], f: Finding): number[] {
  const needle = f.match.replace(/…$/, "").replace(/^[“"]|[”"]$/g, "").trim();
  if (needle.length >= 4) {
    const at = text.indexOf(needle);
    if (at >= 0) { const i = sents.findIndex((s) => at >= s.start && at < s.end); if (i >= 0) return [i]; }
  }
  if (f.line > 0) {
    let pos = 0;
    const lines = text.split("\n");
    for (let i = 0; i < f.line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    const i = sents.findIndex((s) => s.start >= pos);
    if (i >= 0) return [i];
  }
  return [];
}

/**
 * Phrases the slopless checker misses that AI drafts overuse. Matched case-insensitively per sentence; the first hit
 * per signal per sentence is reported. Kept short on purpose: only phrases with a clear plain-English alternative.
 */
export const EXTRA_RULES: { id: SignalId; re: RegExp }[] = [
  { id: "vocabulary_tell", re: /\b(?:game[- ]chang(?:ing|er)|streamlin(?:e|es|ed|ing)|seamless(?:ly)?|revolutioni[sz](?:e|es|ed|ing)|cutting[- ]edge|unlock(?:s|ing)? the (?:power|potential)|elevate (?:your|the)|empower(?:s|ing)? (?:you|your|teams|businesses)|delv(?:e|es|ing) into|leverag(?:e|es|ing)|robust|holistic|synerg(?:y|ies)|best[- ]in[- ]class)\b/i },
  { id: "vocabulary_tell", re: /\b(?:(?:we're|we are) (?:thrilled|excited|delighted|proud) to (?:announce|introduce|share|unveil|launch))\b/i },
  { id: "inflation_frame", re: /\b(?:(?:matters?|important|crucial|essential) (?:now )?more than ever|plays? an? (?:pivotal|crucial|vital|key) role|in an ever[- ](?:changing|evolving)|it'?s no secret that)\b/i },
];

const TRIPLET = /\b([A-Za-z][\w'-]*(?:\s[\w'-]+){0,2}),\s([\w'-]+(?:\s[\w'-]+){0,2}),?\s(?:and|or)\s([\w'-]+(?:\s[\w'-]+){0,2})\b/g;
const READER_ACTION = /(?:^|[.!?]\s+|\n)(?:Try|Check|Start|Go|Sign|Reply|Join|Download|Book|Call|Email|Visit|Read|Watch|Use|Ask|Look|Search|Open|Pick|Buy|List|Send|Write|Grab|Head)\b|https?:\/\/|\b[\w-]+\.(?:com|org|net|io)\b|\?\s*$/m;

export async function explain(text: string, sents: SentenceSpan[], platform = "blog"): Promise<Explained> {
  const rep = await runSlopless(text, platform);
  const sentence = new Map<number, { id: SignalId; match?: string }[]>();
  const add = (i: number, id: SignalId, match?: string) => { const l = sentence.get(i) ?? []; if (!l.some((x) => x.id === id)) l.push({ id, match }); sentence.set(i, l); };
  const structure = new Map<StructureId, string | undefined>();
  for (const f of rep.findings) {
    const st = FINDING_TO_STRUCTURE[f.id];
    if (st) { structure.set(st, f.match); continue; }
    let sig = FINDING_TO_SIGNAL[f.id];
    if (!sig) continue;
    if (f.id === "inflation" && /in today|fast-paced|ever-evolving|landscape|realm/i.test(f.match)) sig = "stock_opener";
    if (sig === "uniform_rhythm") { sents.forEach((_, i) => add(i, sig!)); continue; }
    for (const i of sentenceFor(text, sents, f)) add(i, sig, f.match);
  }
  sents.forEach((s, i) => { if (TRIPLET.test(s.text)) add(i, "triplet_list"); TRIPLET.lastIndex = 0; });
  sents.forEach((s, i) => { for (const rule of EXTRA_RULES) { const m = rule.re.exec(s.text); if (m) add(i, rule.id, m[0]); } });
  const tail = text.slice(Math.floor(text.length * 0.5));
  if (!READER_ACTION.test(tail)) structure.set("no_reader_action", undefined);
  return {
    sentence,
    structure: (Object.keys(STRUCTURE) as StructureId[]).map((feature) => ({ feature, present: structure.has(feature), ...(structure.get(feature) ? { evidence: structure.get(feature) } : {}) })),
  };
}

export const signalInfo = (id: SignalId) => SIGNALS[id];

/**
 * CPU-only sentence spans (no detector worker): the same split readability.ts uses, with character offsets, so
 * explain() can place findings. Used by the public signals preview; Detect proper gets spans from the worker.
 */
export function sentenceSpans(text: string): SentenceSpan[] {
  const out: SentenceSpan[] = [];
  // A sentence ends at . ! or ? (plus closing quotes/brackets) followed by whitespace or the end, or at a line break,
  // so "example.com/reminders" and "$3.50" stay inside their sentence.
  const re = /[^\n]+?(?:[.!?]+["”’)\]]*(?=\s|$)|(?=\n)|$)/g;
  for (const m of text.matchAll(re)) {
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (!/[A-Za-z]/.test(t)) continue;
    const start = m.index! + lead;
    out.push({ start, end: start + t.length, text: t });
  }
  return out;
}

/** The public, unauthenticated signal preview behind POST /public/v1/signals: named signals per sentence, no scores. */
export async function previewSignals(text: string, platform = "blog") {
  const sents = sentenceSpans(text);
  const ex = await explain(text, sents, platform);
  return {
    object: "signal_preview" as const,
    sentences: sents.map((s, i) => ({ start: s.start, end: s.end, signals: (ex.sentence.get(i) ?? []).map((h) => ({ id: h.id, label: SIGNALS[h.id].label, why: SIGNALS[h.id].why, ...(h.match ? { match: h.match } : {}) })) })),
    structure: ex.structure.filter((f) => f.present).map((f) => ({ feature: f.feature, label: STRUCTURE[f.feature].label })),
  };
}
