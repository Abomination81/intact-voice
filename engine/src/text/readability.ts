/** Flesch-Kincaid grade level with a heuristic syllable counter. Good enough to gate "about 9th grade". */

const WORD = /[A-Za-z][A-Za-z'’-]*/g;

export function syllables(word: string): number {
  let w = word.toLowerCase().replace(/[’']/g, "").replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => /[A-Za-z]/.test(s));
}

export function readingGrade(text: string): number {
  const words = text.match(WORD) ?? [];
  const sents = Math.max(1, sentencesOf(text).length);
  if (!words.length) return 0;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (words.length / sents) + 11.8 * (syl / words.length) - 15.59;
}

/** Words of 4+ syllables that are not in the plain-English allowlist: candidates to simplify. */
const ALLOW = new Set(["actually", "everything", "everybody", "anybody", "information", "available", "especially", "definitely", "experience", "television", "variety", "already", "usually", "community", "category", "electronics", "Amazon".toLowerCase(), "january", "february", "facebook", "marketplace"]);
export function hardWords(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.match(WORD) ?? []) {
    if (syllables(w) >= 4 && !ALLOW.has(w.toLowerCase()) && !/^[A-Z]/.test(w)) out.add(w.toLowerCase());
  }
  return [...out];
}
