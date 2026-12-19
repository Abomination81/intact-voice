/** Reject humanizer candidates before any detector or Luna time is spent on them. */
import { countWords } from "contract";
import { readingGrade } from "./readability.ts";

const PROFANITY = [
  "fuck", "fucking", "fucked", "fucker", "motherfucker", "shit", "shitty", "bullshit", "horseshit", "damn", "goddamn", "dammit", "hell",
  "crap", "crappy", "ass", "asshole", "jackass", "bitch", "bitching", "bastard", "dick", "dickhead", "piss", "pissed", "cock", "cunt",
  "wtf", "stfu", "lmao", "twat", "wanker", "bollocks", "prick", "slut", "whore", "kickass", "badass", "smartass", "dumbass", "hella", "freaking", "frickin", "effing", "pissy",
];
const PROFANE = new RegExp("\\b(" + PROFANITY.join("|") + ")\\b|\\b[fs][\\*#@!]{2,}[a-z]*\\b|\\bf\\*?ck|\\bsh\\*t", "gi");

export function profanity(text: string): string[] {
  return [...new Set((text.match(PROFANE) ?? []).map((w) => w.toLowerCase()))];
}

function ngrams(words: string[], n: number) {
  const m = new Map<string, number>();
  for (let i = 0; i + n <= words.length; i++) { const k = words.slice(i, i + n).join(" "); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

const REL = new Set(["that", "who", "which"]);
const PREP = new Set(["for", "to", "of", "with", "by", "among", "at"]);
const STOP = new Set(["the", "a", "an", "this", "that", "these", "those", "our", "your", "their", "its", "his", "her", "my", "and", "or", "but", "is", "are", "was", "were", "be", "it", "it's", "that's", "more", "most", "very", "just", "not", "all", "some", "any", "much", "many", "new", "now", "here", "there"]);

/** Crude stem, enough to see that "invoicing" and "invoice", "writers" and "write", "reminders" and "reminding" share a lemma. */
function stem(word: string): string {
  let s = word.toLowerCase().replace(/'.*$/, "");
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ers")) s = s.slice(0, -3);
  else if (s.length > 4 && /(ed|er|es)$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s")) s = s.slice(0, -1);
  if (s.length > 3 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

/**
 * Sentences that say the same thing twice: a relative clause whose verb repeats the lemma of its antecedent or of the
 * head the phrase modifies ("easier invoicing for teams that invoice", "a guide for writers who write"). Models produce
 * these when they have no fact left to state; they read as filler and a careful editor would strike them.
 */
export function tautologies(text: string): string[] {
  const out: string[] = [];
  for (const sent of text.split(/(?<=[.!?])\s+|\n+/)) {
    const words = sent.match(/[A-Za-z']+/g) ?? [];
    for (let i = 1; i < words.length - 1; i++) {
      if (!REL.has(words[i].toLowerCase())) continue;
      const verbs = words.slice(i + 1, i + 3).map(stem);
      const before = words.slice(Math.max(0, i - 6), i);
      const prepAt = before.findLastIndex((w) => PREP.has(w.toLowerCase()));
      const heads = [before[before.length - 1], ...(prepAt >= 1 ? before.slice(0, prepAt) : [])]
        .filter((w) => w && !STOP.has(w.toLowerCase()) && !PREP.has(w.toLowerCase())).map(stem);
      if (heads.some((h) => h.length >= 4 && verbs.includes(h))) { out.push(sent.trim()); break; }
    }
  }
  return out;
}

export type FilterOptions = { maxGrade?: number; minRatio?: number; maxRatio?: number; maxAddedExclamations?: number };

export function candidateRejections(source: string, candidate: string, truncated: boolean, opts: FilterOptions = {}): string[] {
  const { maxGrade = 11, minRatio = 0.7, maxAddedExclamations = 1 } = opts;
  // Short pieces grow more when a person retells them; give them more room.
  const maxRatio = opts.maxRatio ?? (countWords(source) < 60 ? 1.7 : countWords(source) < 100 ? 1.5 : 1.35);
  const reasons: string[] = [];
  const sw = countWords(source), cw = countWords(candidate);
  if (cw < 12) reasons.push("empty");
  if (truncated) reasons.push("truncated");
  const ratio = cw / Math.max(1, sw);
  if (ratio < minRatio || ratio > maxRatio) reasons.push(`length ${ratio.toFixed(2)}x`);
  const srcProf = new Set(profanity(source));
  const newProf = profanity(candidate).filter((w) => !srcProf.has(w));
  if (newProf.length) reasons.push("profanity: " + newProf.join(", "));
  const addedBang = (candidate.match(/!/g) ?? []).length - (source.match(/!/g) ?? []).length;
  if (addedBang > maxAddedExclamations) reasons.push(`exclamations +${addedBang}`);
  if (/^\s*(?:[-*•+])\s+/m.test(candidate)) reasons.push("bullets");
  if (/\*\*[^*]+\*\*|__[^_]+__/.test(candidate)) reasons.push("bold");
  if (/[^\s-]\s*[—–]\s*[^\s-]|\s--\s/.test(candidate)) reasons.push("dash");
  if ((candidate.match(/;/g) ?? []).length > (source.match(/;/g) ?? []).length) reasons.push("semicolon");
  if (/<\/?[a-z][a-z0-9]*(?:\s[^>]*)?>/i.test(candidate)) reasons.push("html");
  const slashLists = (t: string) => (t.match(/\w+ ?\/ ?\w+(?: \w+)? ?\/ ?\w+/g) ?? []).length;
  if (slashLists(candidate) > slashLists(source)) reasons.push("slash list");
  if (/###|Rewritten:|\[NEED|Rewrite the text below|AI draft/i.test(candidate)) reasons.push("prompt echo");
  const words = candidate.toLowerCase().match(/[a-z']+/g) ?? [];
  if ([...ngrams(words, 4).values()].some((n) => n >= 3)) reasons.push("repetition");
  const sents = candidate.split(/(?<=[.!?])\s+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 20);
  if (new Set(sents).size < sents.length) reasons.push("duplicate sentence");
  const grade = readingGrade(candidate);
  if (cw >= 40 && grade > maxGrade) reasons.push(`grade ${grade.toFixed(1)}`);
  if (tautologies(candidate).length > tautologies(source).length) reasons.push("tautology");
  return reasons;
}
