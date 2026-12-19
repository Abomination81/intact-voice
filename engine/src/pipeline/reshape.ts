/**
 * Luna reshape with locked values. Numbers, links, quotations, dates and preserve strings become tokens the model
 * must place exactly once; code restores the exact source bytes. A material-change review then decides whether the
 * reshaped draft is kept; on any material change, or broken tokens after one correction, the swept draft is used.
 */
import { automaticSpans } from "../lib/fact-preservation.mjs";
import { lunaJson, reviewMaterial, confirmMaterial, repairEdits, applyEdits, type ModelBudget, type ReviewIssue } from "../luna.ts";
import { extractFacts, compareFacts } from "../text/facts.ts";

type Span = { start: number; end: number; text: string };

export function lockValues(text: string, preserve: string[] = []) {
  const spans: Span[] = (automaticSpans(text) as Span[]).map((s) => ({ start: s.start, end: s.end, text: s.text }));
  for (const p of preserve) for (let at = text.indexOf(p); at >= 0; at = text.indexOf(p, at + p.length)) spans.push({ start: at, end: at + p.length, text: p });
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: Span[] = [];
  for (const s of spans) {
    const prev = merged.at(-1);
    if (prev && s.start < prev.end) { prev.end = Math.max(prev.end, s.end); prev.text = text.slice(prev.start, prev.end); } else merged.push({ ...s });
  }
  const tokens = merged.map((s, i) => ({ token: `[[V${i + 1}]]`, text: s.text }));
  let masked = "", at = 0;
  merged.forEach((s, i) => { masked += text.slice(at, s.start) + tokens[i].token; at = s.end; });
  masked += text.slice(at);
  return { masked, tokens };
}

export function unlock(content: string, tokens: { token: string; text: string }[]): { text: string | null; problems: string[] } {
  const problems: string[] = [];
  const known = new Set(tokens.map((t) => t.token));
  for (const t of content.match(/\[\[V\d+\]\]/g) ?? []) if (!known.has(t)) problems.push(`unknown token ${t}`);
  for (const t of tokens) {
    const n = content.split(t.token).length - 1;
    if (n !== 1) problems.push(`${t.token} (${t.text}) appears ${n} times; it must appear exactly once`);
  }
  if (problems.length) return { text: null, problems };
  return { text: content.replace(/\[\[V\d+\]\]/g, (t) => tokens.find((x) => x.token === t)!.text), problems };
}

const LOCK_RULES = `Locked values: the draft contains tokens like [[V1]] that stand for exact numbers, links, quotations and dates
(the "values" map shows what each stands for). Use EVERY token exactly once, unchanged, where its fact belongs. Never type the value
itself instead of the token, never duplicate or invent a token. Return only {"content": "..."} with the full reshaped text.`;

export type ReshapeResult = { text: string; status: "reshaped" | "kept"; reason?: string; minor: ReviewIssue[] };

export async function reshape(budget: InstanceType<typeof ModelBudget>, text: string, instructions: string, preserve: string[] = []): Promise<ReshapeResult> {
  const { masked, tokens } = lockValues(text, preserve);
  const schema = { type: "object", additionalProperties: false, required: ["content"], properties: { content: { type: "string" } } };
  let feedback: string[] = [];
  let restored: string | null = null;
  for (let attempt = 0; attempt < 2 && restored === null; attempt++) {
    const out = await lunaJson<{ content: string }>(budget, instructions + "\n\n" + LOCK_RULES,
      { draft: masked, values: Object.fromEntries(tokens.map((t) => [t.token, t.text])), ...(feedback.length ? { fix_these_token_problems: feedback } : {}) },
      schema, "reshape", 8000);
    const u = unlock(out.content, tokens);
    restored = u.text; feedback = u.problems;
  }
  if (restored === null) return { text, status: "kept", reason: "token placement failed: " + feedback.slice(0, 3).join("; "), minor: [] };
  const review = await reviewMaterial(budget, text, restored, "This candidate intentionally removed announcements of what the piece covers, summary or recap sections and closings that restate earlier points. A fact is dropped only if it appears NOWHERE in the candidate; a repeated fact that survives elsewhere is not dropped. Generic recap sentences that assert nothing checkable are not facts.");
  const flagged = review.issues.filter((i) => i.severity === "material" && !allowedRemoval(text, restored, i));
  const material = await confirmMaterial(budget, text, restored, flagged);
  let values = compareFacts(text, restored, { preserve });
  let final = restored;
  if (material.length || !values.ok) {
    // Repair the few confirmed problems with find/replace edits instead of throwing away the whole reshape
    // (which is where announcements, recaps and AI framing get removed).
    const problems = [...values.checks.filter((c) => !c.ok).map((c) => `value "${c.source}" is missing or changed`), ...values.added.map((a) => `"${a.text}" is not in the source`),
      ...material.map((m) => `${m.kind}: source "${m.source_text}" vs reshaped "${m.candidate_text}" (${m.explanation})`)];
    const { edits } = await repairEdits(budget, text, restored, problems).catch(() => ({ edits: [] }));
    const fixed = applyEdits(restored, edits);
    if (!fixed.applied) return { text, status: "kept", reason: "material change: " + problems.slice(0, 3).join("; "), minor: [] };
    final = fixed.text;
    values = compareFacts(text, final, { preserve });
    const still = await confirmMaterial(budget, text, final, material).catch(() => material);
    if (!values.ok || still.length) return { text, status: "kept", reason: "material change after repair: " + [...still.map((m) => `${m.kind} (${m.source_text.slice(0, 60)})`), ...(values.ok ? [] : ["values"])].join("; "), minor: [] };
  }
  return { text: final.trim(), status: "reshaped", minor: review.issues.filter((i) => !material.includes(i)).map((i) => ({ ...i, severity: "minor" as const })) };
}

/**
 * The reviewer reads "dropped" strictly, including generic framing the reshape is told to remove. A flagged drop is
 * allowed when the source sentence holds no checkable value (number, date, link) and either the reviewer itself found
 * the paraphrase in the candidate, or the sentence sits in the opening or closing paragraph where announcements and
 * recaps live. Changed values, reversed claims and invented facts are never downgraded.
 */
export function allowedRemoval(source: string, candidate: string, issue: ReviewIssue): boolean {
  if (!/dropp|omit|missing|remov/i.test(issue.kind + " " + issue.explanation)) return false;
  const st = issue.source_text.trim();
  if (!st || extractFacts(st).some((f) => f.type !== "name")) return false;
  if (issue.candidate_text.trim() && candidate.includes(issue.candidate_text.trim().slice(0, 40))) return true;
  const paras = source.split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith("#"));
  const at = paras.findIndex((x) => x.includes(st.slice(0, 40)));
  return at === 0 || at === paras.length - 1;
}
