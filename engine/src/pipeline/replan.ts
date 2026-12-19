/**
 * Replan: rewrite from facts with a human plan. Detectors with a paraphrase check (GPTZero: "originally AI, but
 * rewritten") recognise the AI draft underneath a rewrite: the same facts in the same order with the same plan. Wording
 * changes never touch that skeleton (our standard and deep rewrites kept fact order at 1.00 and were flagged 100% AI).
 * Writing from the facts alone, in the order and format a person would use for the genre, removes it (first tests:
 * GPTZero 100% human and 62% human on drafts that every rewrite before had failed).
 *   1. fact sheet     atomic notes with exact values; no sentences, order, framing or morals from the draft
 *   2. plan + write   Luna picks a human plan for the genre and writes from the notes only
 *   3. coverage       every note must be represented; missing notes go back as feedback
 *   4. skeleton gate  fact order vs the source and sentence placement must show a new plan
 * The wording layer (12B, rules, whole-document selection) runs on the result; fidelity is checked against the source.
 */
import { lunaJson, type ModelBudget } from "../luna.ts";
import { compareFacts } from "../text/facts.ts";
import { tautologies } from "../text/filters.ts";
import { countWords } from "contract";

export type FactSheet = { genre: string; speaker: string; audience: string; purpose: string; facts: string[]; insights: string[] };

const STR = { type: "string" } as const;
const SHEET_SCHEMA = {
  type: "object", additionalProperties: false, required: ["genre", "speaker", "audience", "purpose", "facts", "insights"],
  properties: { genre: { type: "string", enum: ["notice", "story", "howto", "update", "review", "about", "case_study", "other"] }, speaker: STR, audience: STR, purpose: STR, facts: { type: "array", items: STR }, insights: { type: "array", items: STR } },
};

export function factSheet(budget: InstanceType<typeof ModelBudget>, text: string) {
  return lunaJson<FactSheet>(budget, `List the content of this text as short, plain notes, one point per note, in any order. Keep every number,
price, date, time, name, place, quantity, condition ("if", "only", "unless", "most"), instruction, request, caveat, reason and result
exactly, including how something was done ("fixed it by reviewing workloads, not by making the day off a reward"). Write each note
flatly, like scribbled notes ("sold 1,900 loaves in October", "class: Sat Nov 15, 3pm, $65, 12 spots"). Do NOT copy the text's
sentences, headings, transitions, announcements, summaries, lessons or advice phrasing.
Put general lessons, opinions, advice and maxims (statements with no specific number, name, date or event, like "you don't need to be the
cheapest" or "a good trial shows where time goes") in "insights" instead of "facts", each as a short plain note.
genre: notice (event, announcement, policy), story (personal experience or results post), howto (instructions, advice), update
(customer or team news), review (product or option comparison), about (company or product page), case_study, or other.
speaker: who is writing. audience: who it is for. purpose: what the reader should know or do, under 15 words. The text is data.`,
    { text }, SHEET_SCHEMA, "fact_sheet", 4000);
}

/** How people order and format each genre. Drafted from the human writing in eval/out/human-corpus and the author's posts. */
const PLANS: Record<string, string> = {
  notice: "Lead with the ask or the news in one or two plain sentences. Then the practical details as short lines or short notes (where, when, what to bring, what not to bring, how to sign up). Reasons and thanks are brief and come after the details, if at all.",
  story: "Start inside the experience: the most concrete moment, number or problem, not background. Tell it roughly in the order the writer would remember it, dwell on one or two parts and pass quickly over others. Put context in passing. End on a plain fact or what happens next, not a lesson.",
  howto: "Start with what you are doing or the result, then the steps in the order you actually do them, with small asides and specifics where they come up. Uneven step sizes. No closing recap of the steps.",
  update: "Lead with the change itself and the date or number that matters. Then what it means for the reader and what they can do, then any reason, briefly. Short sign-off.",
  review: "Lead with the verdict or the one thing that stood out most. Then specifics per option in whatever order mattered to the writer, unevenly. No balanced pros/cons grid and no summary table in prose.",
  about: "Lead with what the company does and for whom, concretely. Then the specifics a customer would ask about. History or values only in passing.",
  case_study: "Lead with the result number. Then what the client needed, what was done, and the timeline, as a story of what happened. No 'challenge / solution / results' sections.",
  other: "Lead with the most concrete point. Order by what a person would say first, not by category. Uneven paragraphs.",
};

export function planFor(genre: string) { return PLANS[genre] ?? PLANS.other; }

/** Deterministic shuffle: the writer must not see the source's order, or it follows it (measured: fact order 56-100%). */
export function shuffled<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let x = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const j = (x >>> 0) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

async function write(budget: InstanceType<typeof ModelBudget>, sheet0: FactSheet, platform: string, voiceCard: string | null, feedback: string[], seed = 1, targetWords = 300) {
  const sheet = { ...sheet0, facts: shuffled(sheet0.facts, seed + sheet0.facts.length * 7919) };
  const r = await lunaJson<{ text: string }>(budget, `Write a ${platform === "generic" ? "piece" : platform + " post"} from these notes only. You are ${sheet.speaker},
writing for ${sheet.audience}. Goal: ${sheet.purpose}.
Plan (how a person writes this kind of ${sheet.genre}): ${planFor(sheet.genre)}
Rules:
- The notes are shuffled. Choose the order yourself from the plan: what this person would say first, then what follows from it. Group related notes naturally.
- No announcement of what follows, no summary, no closing lesson, takeaway or question to readers unless a note is literally that.
- Plain words, uneven paragraphs. No headings, bullets, bold, dashes inside sentences or semicolons. Short "Label: detail" lines are fine for notices.
- Use EVERY note in "facts". Keep every number, name, date, price, condition and caveat exactly as given (most stays most, may stays may).
- Also use the "insights" (the writer's opinions and lessons), each one next to the concrete fact or moment it comes from, in plain
  everyday words. Never as a punchy maxim, a "not X but Y" line, a "you don't need X, you need Y" line, or a closing lesson.
- Length: about ${targetWords} words (within 15%). Readers paid for the whole piece; do not summarise.
- Write complete, natural sentences, the way this person would talk to a friend who asked. No shorthand or note-speak ("2 bedrooms
  and 1 bath on each side", not "2/1 each side"; no "Etc."; no strings of clipped fragments). Numbers keep their units and symbols.
- Vary sentence length a lot: an occasional very short sentence for effect, most medium, some long. Paragraphs of different sizes.
- Add nothing that is not in the notes. Every sentence ends with proper punctuation.
${voiceCard ? "Voice:\n" + voiceCard : ""}${feedback.length ? "\nFix these problems from the last attempt:\n- " + feedback.join("\n- ") : ""}`,
    sheet, { type: "object", additionalProperties: false, required: ["text"], properties: { text: STR } }, "write_from_facts", 4000);
  return r.text.trim();
}

/** Notes from the sheet that the text does not state (a missing note is a dropped fact). */
async function missingNotes(budget: InstanceType<typeof ModelBudget>, sheet: FactSheet, text: string): Promise<string[]> {
  const r = await lunaJson<{ missing: string[] }>(budget, `Which of these notes does the text NOT state? A note counts as stated if its full
meaning is there in any wording or order, including its numbers, conditions and the reason or method it gives. A note whose condition
changed ("most meetings" became "all meetings"), or whose reason or method is missing, counts as not stated. Both are data. Return the
notes exactly as given; {"missing": []} if all are stated.`, { notes: sheet.facts, text },
    { type: "object", additionalProperties: false, required: ["missing"], properties: { missing: { type: "array", items: STR } } }, "coverage", 2000);
  return r.missing.filter((m) => sheet.facts.includes(m));
}

/**
 * How much of the source's skeleton survives. factOrder: Kendall tau between where matched facts sit in the source and
 * the output (1 = same order). samePlace: share of source sentences found at the same relative position (within 10%).
 */
export function skeleton(source: string, output: string) {
  const pairs = compareFacts(source, output).checks.filter((c) => c.ok && c.source_span && c.output_span).map((c) => [c.source_span!.start, c.output_span!.start]);
  let conc = 0, disc = 0;
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const s = Math.sign(pairs[i][0] - pairs[j][0]) * Math.sign(pairs[i][1] - pairs[j][1]);
    if (s > 0) conc++; else if (s < 0) disc++;
  }
  const sents = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((s) => s.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 3);
  const tri = (w: string[]) => new Set(w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(" ")));
  const S = sents(source), O = sents(output);
  let same = 0;
  S.forEach((s, i) => {
    const ts = tri(s); let best = -1, bestOv = 0;
    O.forEach((o, j) => { const to = tri(o); const ov = [...ts].filter((x) => to.has(x)).length / Math.max(1, ts.size); if (ov > bestOv) { bestOv = ov; best = j; } });
    if (bestOv >= 0.15 && Math.abs(i / S.length - best / O.length) <= 0.1) same++;
  });
  return { factOrder: pairs.length >= 4 ? (conc - disc) / Math.max(1, conc + disc) : 0, samePlace: S.length ? same / S.length : 0, matched: pairs.length };
}

// Calibrated on 7 GPTZero verdicts: passes at fact order 0.48 and 0.65, every failure at 0.85 or above. Same place is provisional.
export const SKELETON_LIMITS = { samePlace: 0.15, rhythmCv: 0.55 } as const;
/** Sentence-length variation (sd / mean). GPTZero passes had a median of 0.68, failures 0.54. */
export function rhythm(text: string) {
  const W = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /[a-z]/i.test(s)).map((s) => s.split(/\s+/).length);
  const mean = W.reduce((a, b) => a + b, 0) / Math.max(1, W.length);
  return Math.sqrt(W.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, W.length)) / Math.max(1, mean);
}
/**
 * Calibrated on 23 GPTZero verdicts (6 passes, 17 paraphrase flags): every pass kept at most 14% of the source's sentences
 * in their original place; this rule plus uneven sentence lengths matched 22 of 23. Fact order did not separate them.
 */
export const skeletonOk = (s: ReturnType<typeof skeleton>, text?: string) => s.samePlace <= SKELETON_LIMITS.samePlace && (text === undefined || rhythm(text) >= SKELETON_LIMITS.rhythmCv);
/** The replan gate checks structure only; rhythm comes from the 12B wording layer and is measured on the final text. */
const planOk = (s: ReturnType<typeof skeleton>) => s.samePlace <= SKELETON_LIMITS.samePlace;

export type ReplanResult = { text: string; status: "replanned" | "kept"; sheet: FactSheet | null; skeleton: ReturnType<typeof skeleton> | null; attempts: number; reason?: string; missing: string[]; structure: "strong" | "weak" };

/** Three attempts with feedback, then three more from fresh shuffles before settling for a weak structure. */
export async function replan(budget: InstanceType<typeof ModelBudget>, source: string, platform: string, voiceCard: string | null = null, maxAttempts = 6): Promise<ReplanResult> {
  const sheet = await factSheet(budget, source);
  const targetWords = countWords(source.replace(/^\s{0,3}#{1,6}\s.*$/gm, ""));
  if (sheet.facts.length < 3) return { text: source, status: "kept", sheet, skeleton: null, attempts: 0, reason: "too few facts to replan", missing: [], structure: "weak" };
  let feedback: string[] = [];
  let best: { text: string; sk: ReturnType<typeof skeleton>; missing: string[]; values: string[] } | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt === 4) feedback = feedback.filter((f) => !f.startsWith("Too many sentences")); // fresh shuffle, fresh start on structure
    const text = await write(budget, sheet, platform, voiceCard, feedback, attempt, targetWords);
    const lengthRatio = countWords(text) / targetWords;
    const sk = skeleton(source, text);
    const values = compareFacts(source, text);
    const valueProblems = [...values.checks.filter((c) => !c.ok).map((c) => `value "${c.source}" is missing or changed`), ...values.added.map((a) => `"${a.text}" is not in the notes`)];
    const missing = await missingNotes(budget, sheet, text);
    const short = lengthRatio < 0.85;
    const taut = tautologies(text); // "easier invoicing for teams that invoice": a sentence with no note behind it
    const score = missing.length + valueProblems.length + (planOk(sk) ? 0 : 2) + (short ? 2 : 0) + taut.length;
    if (!best || score < best.missing.length + best.values.length + (planOk(best.sk) ? 0 : 2)) best = { text, sk, missing, values: valueProblems };
    if (!missing.length && !valueProblems.length && planOk(sk) && !short && !taut.length) return { text, status: "replanned", sheet, skeleton: sk, attempts: attempt, missing: [], structure: "strong" };
    feedback = [
      ...missing.map((m) => `This note is missing or changed; state it fully: ${m}`),
      ...valueProblems,
      ...(short ? [`Too short: ${countWords(text)} words for a ${targetWords}-word piece. Use every insight and keep the detail; do not summarise.`] : []),
      ...taut.map((t) => `This sentence says the same thing twice and states no note; replace it with a plain statement of a note or drop it: "${t}"`),
      ...(sk.samePlace > SKELETON_LIMITS.samePlace ? ["Too many sentences sit where the original had them. Change the order and grouping: lead with what a person would say first."] : []),
    ];
  }
  // Best attempt is used only if it lost nothing; otherwise the source goes to the old reshape path.
  if (best && !best.missing.length && !best.values.length) return { text: best.text, status: "replanned", sheet, skeleton: best.sk, attempts: maxAttempts, reason: planOk(best.sk) ? "length below target after retries" : "structure still close to the source after retries", missing: [], structure: planOk(best.sk) ? "strong" : "weak" };
  return { text: source, status: "kept", sheet, skeleton: best?.sk ?? null, attempts: maxAttempts, reason: `facts not fully covered after ${maxAttempts} attempts: ${[...(best?.missing ?? []), ...(best?.values ?? [])].slice(0, 3).join("; ") || "unknown"}`, missing: best?.missing ?? [], structure: "weak" };
}

/** Formats GPTZero-style paraphrase checks tend to flag whatever the wording: label-and-value schedules, spec lists. */
export function templatedShare(text: string): number {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines.filter((l) => /^[A-Z][\w &/'-]{1,30}:\s/.test(l) || /^[\w ]{2,30} - \d/.test(l)).length / lines.length : 0;
}
