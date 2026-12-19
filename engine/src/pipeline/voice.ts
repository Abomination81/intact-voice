/**
 * Voice profiles: measure a writer's habits from 2-50 samples (LIMITS.voice_max_samples, at most LIMITS.max_words in
 * total), get a Luna style card (style only, never facts), and score the samples with the detectors to set the writer's
 * baseline. traitsOf() is also used on rewrite candidates, so selection can prefer the one closest to the writer.
 *
 * Sizes at the limit (50 samples, 25,000 words): traits are plain string work. The style card is one Luna call whose
 * prompt is kept under STYLE_CARD_MAX_BYTES by trimming every sample by the same share (whole sentences), so a long
 * set can't exceed the short-context model or the voice budget. Baseline scoring is sent in batches of at most
 * DETECT_BATCH_MAX_TEXTS texts and DETECT_BATCH_MAX_BYTES bytes (the GPU payload allows 1-64 texts in 1 MB); a normal
 * 50-sample set is one batch, so it is one durable "detect.score" step, as before.
 */
import { countWords, type VoiceTraits } from "contract";
import { readingGrade, sentencesOf } from "../text/readability.ts";
import { score, combined, DETECTORS } from "../workers/detect.ts";
import { styleCard, type StyleCard, type ModelBudget } from "../luna.ts";

const STOP = new Set(("a about above after again all also am an and any are as at be because been before being but by can could did do does " +
  "doing down for from had has have having he her here him his how i if in into is it its just me more most my no not now of off on once only or " +
  "other our out over own same she should so some such than that the their them then there these they this those through to too under until up " +
  "very was we were what when where which while who why will with would you your yours get got one really thing things much many make made even " +
  "still well way want need know like just going go").split(" "));

const r1 = (n: number) => Math.round(n * 10) / 10;
const per100 = (n: number, words: number) => r1((n / Math.max(1, words)) * 100);
const mode = (xs: string[]) => { const m = new Map<string, number>(); xs.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "statement"; };

function openKind(s: string): string {
  if (/\?\s*$/.test(s)) return "a question";
  if (/\d/.test(s)) return "a number or fact";
  if (/^\s*(?:I|I'm|I've|We|My|Our)\b/.test(s)) return "a first-person statement";
  if (/^\s*(?:Try|Stop|Start|Don't|Do|Go|Look|Use|Get|Make|Pick)\b/.test(s)) return "an instruction";
  return "a claim";
}

function endKind(s: string): string {
  if (/\?\s*$/.test(s)) return "question";
  if (/\b(?:but|unless|except|only way|careful|warning)\b/i.test(s)) return "caveat";
  if (/\b(?:now|this year|so far|still|today|next)\b/i.test(s) || /^\s*(?:I|We|My)\b/.test(s)) return "status_update";
  if (/\b(?:you|your)\b/i.test(s) || /^\s*(?:Try|Go|Start|Check|Sign|Reply)\b/.test(s)) return "call_to_action";
  return "statement";
}

export function traitsOf(samples: string[]): VoiceTraits {
  const all = samples.join("\n\n");
  const words = countWords(all);
  const sents = samples.flatMap((s) => sentencesOf(s));
  const lens = sents.map((s) => s.split(/\s+/).filter(Boolean).length);
  const mean = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lens.length));
  const buckets: [string, (n: number) => boolean][] = [["1-5", (n) => n <= 5], ["6-10", (n) => n <= 10], ["11-15", (n) => n <= 15], ["16-20", (n) => n <= 20], ["21-30", (n) => n <= 30], ["31+", () => true]];
  const hist = buckets.map(([b]) => ({ bucket: b, share: 0 }));
  for (const n of lens) hist[buckets.findIndex(([, f]) => f(n))].share++;
  hist.forEach((h) => (h.share = r1((h.share / Math.max(1, lens.length)) * 100) / 100));
  const paras = samples.flatMap((s) => s.split(/\n\s*\n/)).filter((p) => p.trim());
  const count = (re: RegExp) => (all.match(re) ?? []).length;
  const colonReveals = count(/:\s+[A-Za-z]/g), qReveals = count(/\?\s+[A-Z][^.?!]{0,60}\./g);
  const freq = new Map<string, number>();
  for (const w of all.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []) if (!STOP.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return {
    sentence_length_mean: r1(mean),
    sentence_length_sd: r1(sd),
    sentence_length_hist: hist,
    paragraph_sentences_mean: r1(sents.length / Math.max(1, paras.length)),
    punctuation_per_100_words: {
      period: per100(count(/\.(?!\.)/g), words), comma: per100(count(/,/g), words), colon: per100(count(/:(?!\/\/)/g), words),
      question: per100(count(/\?/g), words), exclamation: per100(count(/!/g), words), parenthesis: per100(count(/\(/g), words),
      em_dash: per100(count(/—|\s–\s|\s--\s/g), words), semicolon: per100(count(/;/g), words), ellipsis: per100(count(/\.\.\.|…/g), words),
    },
    uses_em_dash: count(/\S\s?—\s?\S|\s–\s|\s--\s/g) > 0,
    numbered_steps: count(/^\s*(?:\d{1,2}[.)]|[0-9]️?⃣)\s/gmu) >= 2,
    contractions_per_100_words: per100(count(/\b\w+(?:n't|'re|'ve|'ll|'d|'m|'s)\b/gi), words),
    first_person_per_100_words: per100(count(/\b(?:I|I'm|I've|I'd|me|my|mine|we|our|us)\b/g), words),
    reading_grade: r1(readingGrade(all)),
    opens_with: mode(samples.map((s) => openKind(sentencesOf(s)[0] ?? ""))),
    endings: mode(samples.map((s) => endKind(sentencesOf(s).at(-1) ?? ""))),
    reveals_with: colonReveals >= qReveals && colonReveals > 0 ? "a colon" : qReveals > 0 ? "a question" : "plain statements",
    distinctive_words: [...freq.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w]) => w),
  };
}

/** Model budget for one voice build: one style-card call plus one retry with twice the output room. */
export const VOICE_BUDGET_USD = 0.08;
/** Serialized size of the style card's sample input (JSON inside the JSON request body), kept below the 272,000-byte model bound. */
export const STYLE_CARD_MAX_BYTES = 240_000;
export const DETECT_BATCH_MAX_TEXTS = 64;
export const DETECT_BATCH_MAX_BYTES = 768_000;

/** Bytes the samples take inside the Responses request body: input is JSON.stringify'd, then the body is again. */
export const styleCardInputBytes = (samples: string[]) => Buffer.byteLength(JSON.stringify(JSON.stringify({ samples })), "utf8");

/** Cut a sample to at most `chars` characters, ending on a whole sentence when one fits. */
function cutTo(s: string, chars: number): string {
  if (s.length <= chars) return s;
  const head = s.slice(0, chars);
  const end = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "), head.lastIndexOf("\n"));
  return (end > chars / 2 ? head.slice(0, end + 1) : head).trim();
}

/**
 * The samples the style card sees: all of them, unless their serialized size passes `maxBytes`; then each is cut to
 * the same share of its length, so every sample still contributes. Deterministic (durable replays send the same input).
 */
export function styleCardSamples(samples: string[], maxBytes = STYLE_CARD_MAX_BYTES): string[] {
  let out = samples;
  for (let i = 0; i < 8 && styleCardInputBytes(out) > maxBytes; i++) {
    const share = (maxBytes / styleCardInputBytes(out)) * 0.97;
    out = out.map((s) => cutTo(s, Math.max(200, Math.floor(s.length * share))));
  }
  // Pathological input (every sample already at the floor): drop trailing samples until it fits.
  while (out.length > 1 && styleCardInputBytes(out) > maxBytes) out = out.slice(0, -1);
  return out;
}

/** Baseline scoring batches: in order, at most DETECT_BATCH_MAX_TEXTS texts and DETECT_BATCH_MAX_BYTES serialized bytes each. */
export function scoreBatches(texts: string[], maxTexts = DETECT_BATCH_MAX_TEXTS, maxBytes = DETECT_BATCH_MAX_BYTES): string[][] {
  const batches: string[][] = [];
  let cur: string[] = [], bytes = 0;
  for (const t of texts) {
    const b = Buffer.byteLength(JSON.stringify(t), "utf8") + 1;
    if (cur.length && (cur.length >= maxTexts || bytes + b > maxBytes)) { batches.push(cur); cur = []; bytes = 0; }
    cur.push(t); bytes += b;
  }
  if (cur.length) batches.push(cur);
  return batches;
}

export type VoiceBuild = { traits: VoiceTraits; style_card: StyleCard; baseline: { ai_likelihood_mean: number; detectors: Record<string, number> } };

export async function buildVoice(samples: string[], budget: ModelBudget): Promise<VoiceBuild> {
  const traits = traitsOf(samples);
  const card = await styleCard(budget, styleCardSamples(samples));
  const scored: Awaited<ReturnType<typeof score>> = [];
  for (const batch of scoreBatches(samples)) scored.push(...await score(batch, { sentences: false }));
  const detectors = Object.fromEntries(DETECTORS.map((d) => [d, Number((scored.reduce((a, r) => a + (r.doc[d]?.p_ai ?? 0), 0) / scored.length).toFixed(4))]));
  const mean = scored.reduce((a, r) => a + combined(r.doc), 0) / scored.length;
  return { traits, style_card: card, baseline: { ai_likelihood_mean: Number(mean.toFixed(4)), detectors } };
}

/** How close a text is to a voice, trait by trait. Score is the share of traits within tolerance. */
export function voiceMatch(target: VoiceTraits, text: string) {
  const t = traitsOf([text]);
  const rows: { trait: string; target: number | string | boolean; output: number | string | boolean; ok: boolean }[] = [
    { trait: "sentence_length_mean", target: target.sentence_length_mean, output: t.sentence_length_mean, ok: Math.abs(t.sentence_length_mean - target.sentence_length_mean) <= Math.max(3, target.sentence_length_mean * 0.3) },
    { trait: "sentence_length_sd", target: target.sentence_length_sd, output: t.sentence_length_sd, ok: t.sentence_length_sd >= target.sentence_length_sd * 0.6 },
    { trait: "uses_em_dash", target: target.uses_em_dash, output: t.uses_em_dash, ok: target.uses_em_dash || !t.uses_em_dash },
    { trait: "contractions_per_100_words", target: target.contractions_per_100_words, output: t.contractions_per_100_words, ok: Math.abs(t.contractions_per_100_words - target.contractions_per_100_words) <= Math.max(1, target.contractions_per_100_words * 0.6) },
    { trait: "first_person_per_100_words", target: target.first_person_per_100_words, output: t.first_person_per_100_words, ok: Math.abs(t.first_person_per_100_words - target.first_person_per_100_words) <= Math.max(1.5, target.first_person_per_100_words * 0.7) },
    { trait: "question_per_100_words", target: target.punctuation_per_100_words.question, output: t.punctuation_per_100_words.question, ok: Math.abs(t.punctuation_per_100_words.question - target.punctuation_per_100_words.question) <= 1 },
    { trait: "reading_grade", target: target.reading_grade, output: t.reading_grade, ok: Math.abs(t.reading_grade - target.reading_grade) <= 2.5 },
  ];
  return { score: Number((rows.filter((r) => r.ok).length / rows.length).toFixed(3)), traits: rows };
}

export function cardText(card: StyleCard, traits: VoiceTraits): string {
  return [
    "Writer style card (style only; never use these examples' facts):",
    card.summary,
    "Habits: " + card.habits.join("; "),
    "Never: " + card.avoid.join("; "),
    `Numbers: sentences average ${traits.sentence_length_mean} words with a spread of ${traits.sentence_length_sd}; ${traits.contractions_per_100_words} contractions and ${traits.first_person_per_100_words} first-person words per 100 words; reading grade about ${traits.reading_grade}; ${traits.uses_em_dash ? "uses" : "never uses"} dashes; usually opens with ${traits.opens_with} and ends on a ${traits.endings.replace(/_/g, " ")}.`,
    "Example sentences in this voice:",
    ...card.exemplars.map((e) => "- " + e),
  ].join("\n");
}
