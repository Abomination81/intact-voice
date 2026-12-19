/** Clean-up after the humanizer: spacing the way a publishing platform shows it, plus mechanical fixes. */
import { parseBlocks } from "./blocks.ts";

/** Pieces can each pass the repetition filter but repeat one another after assembly. Preserve source repetition. */
export function removeIntroducedRepeats(text: string, source: string): { text: string; removed: number } {
  const normalize = (value: string) => (value.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).join(" ");
  const original = ` ${normalize(source)} `;
  const seen = new Map<string, number>();
  let removed = 0;
  const blocks = parseBlocks(text).map(block => {
    if (block.kind !== "prose") return block.text;
    return block.text.split(/((?<=[.!?])\s+|\n+)/).map((part, index) => {
      if (index % 2) return part;
      const key = normalize(part);
      if (key.split(" ").length < 8) return part;
      const needle = ` ${key} `;
      let allowed = 0, at = 0;
      while ((at = original.indexOf(needle, at)) >= 0) { allowed++; at += needle.length - 1; }
      allowed = Math.max(1, allowed);
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (count <= allowed) return part;
      removed++;
      return "";
    }).join("").trim();
  }).filter(Boolean);
  return { text: tidy(blocks.join("\n\n")), removed };
}

export function tidy(t: string): string {
  return t
    .split("\n").map((l) => l.trim()).join("\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,!?;:])/g, "$1")
    .replace(/" (.*?) "/g, '"$1"')
    .replace(/\( (.*?) \)/g, "($1)")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Keep at most `keep` exclamation marks (the first ones); the rest become periods. */
export function limitExclamations(t: string, keep: number): string {
  let n = 0;
  return t.replace(/!+/g, () => (++n <= keep ? "!" : "."));
}

/**
 * The humanizer sometimes shouts ("I LOVE it", "a HUGE fail"). Words in all caps that the source never wrote in caps
 * go back to lower case (acronyms the source used, like SEO or USD, stay). Sentence starts keep a capital letter.
 */
export function calmCaps(text: string, source: string): { text: string; fixed: string[] } {
  const keep = new Set(source.match(/\b[A-Z][A-Z0-9&]{1,}\b/g) ?? []);
  ["OK", "TV", "US", "UK", "EU", "AI", "API", "CEO", "FAQ", "DIY", "PM", "AM"].forEach((w) => keep.add(w));
  const fixed: string[] = [];
  const out = text.replace(/\b[A-Z]{2,}\b/g, (w, at: number) => {
    if (keep.has(w)) return w;
    fixed.push(w);
    const start = at === 0 || /[.!?]\s+$|\n\s*$/.test(text.slice(Math.max(0, at - 3), at));
    return start ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase();
  });
  return { text: out, fixed };
}

const WORD = /[A-Za-z]+/g;
/** Links and addresses: lower case there is convention, not a common noun, and a path's case must not change. */
const LINKISH = /(?:https?:\/\/|www\.)\S+|\S+@\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|io|ai|co|app|dev)(?:\/\S*)?/gi;
const STRIP_OPENERS = /["'\u201c\u2018(\[]+$/;
/** True when the word at `at` opens a sentence: text start, line start, a list marker, or sentence punctuation (or a colon) before it. */
function startsSentence(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 40), at).replace(STRIP_OPENERS, "");
  if (at <= 40 && !before.trim()) return true;
  return /(^|\n)\s*$/.test(before) || /[.!?:]["'\u201d\u2019)\]]*\s+$/.test(before) || /(^|\n)\s*(?:[-*\u2022]|\d{1,2}[.)])\s+$/.test(before);
}

/**
 * Models promote common nouns to names ("teams" -> "Teams", read as the product). A word the source only ever wrote in
 * lower case keeps that case in the output, except at a sentence start and on heading lines. A word the source
 * capitalised anywhere mid-sentence (names, products) is never touched, nor are all-caps words (see calmCaps), nor
 * words inside links. Singular and plural count as the same word ("team" in the source guards "Teams" in the output).
 */
export function keepSourceCase(text: string, source: string): { text: string; fixed: string[] } {
  const lower = new Set<string>(), upper = new Set<string>();
  const forms = (w: string) => (w.endsWith("s") ? [w, w.slice(0, -1)] : [w, w + "s"]);
  const blankLinks = (line: string) => line.replace(LINKISH, (l) => " ".repeat(l.length));
  for (const line of source.split("\n")) {
    if (/^\s*#{1,6}\s/.test(line)) continue;
    for (const m of blankLinks(line).matchAll(WORD)) {
      const w = m[0];
      if (w.length < 2) continue;
      if (w === w.toLowerCase()) lower.add(w);
      else if (/^[A-Z][a-z]+$/.test(w) && !startsSentence(line, m.index!)) upper.add(w.toLowerCase());
    }
  }
  const fixed: string[] = [];
  const out = text.split("\n").map((line) => {
    if (/^\s*#{1,6}\s/.test(line)) return line;
    const plain = blankLinks(line);
    return line.replace(/\b[A-Z][a-z]+\b/g, (w, at: number) => {
      if (plain.slice(at, at + w.length) !== w) return w; // inside a link
      const lw = w.toLowerCase();
      const f = forms(lw);
      if (!f.some((x) => lower.has(x)) || f.some((x) => upper.has(x)) || startsSentence(line, at)) return w;
      fixed.push(`${w} -> ${lw}`);
      return lw;
    });
  }).join("\n");
  return { text: out, fixed: [...new Set(fixed)] };
}

/** Non-generative fixes only: they change typography, not the writer's word choices. */
export function mechanical(t: string): { text: string; fixes: string[] } {
  const fixes: string[] = [];
  let s = t;
  const rule = (re: RegExp, to: string | ((...a: string[]) => string), label: string) => {
    const before = s;
    s = s.replace(re, to as never);
    if (s !== before) fixes.push(label);
  };
  rule(/(^|[\s"(])i(?=[\s,.!?'’]|'m|'ve|'ll|'d)/g, "$1I", "capital I");
  rule(/\b(\w+)\s+\1\b/gi, (m: string, w: string) => (["that", "had", "is"].includes(w.toLowerCase()) ? m : w), "doubled word");
  rule(/([.!?])([A-Z])/g, "$1 $2", "space after sentence");
  rule(/(^|[.!?]\s+|\n)([a-z])(?!ttps?:\/\/|ww\.)/g, (_: string, p: string, c: string) => p + c.toUpperCase(), "sentence capital"); // never "Http://"
  rule(/\s+([.,!?])/g, "$1", "space before punctuation");
  rule(/\.{4,}/g, "...", "ellipsis");
  rule(/(?<!\.)\.\.(?!\.)/g, ".", "double period");
  rule(/\(\s+/g, "(", "space inside parenthesis");
  rule(/(\w)\(/g, "$1 (", "space before parenthesis");
  rule(/(\d)\s*lbs\b/g, "$1 lbs", "space before unit");
  return { text: s, fixes: [...new Set(fixes)] };
}

/** A proofreading edit is accepted only if it is small: same number of words (±1) and a short character change per word. */
export function smallEdit(find: string, replace: string): boolean {
  const a = find.trim().split(/\s+/), b = replace.trim().split(/\s+/);
  if (!find.trim() || Math.abs(a.length - b.length) > 1 || a.length > 4) return false;
  if (/\d/.test(find) !== /\d/.test(replace) || (find.match(/\d+/g) ?? []).join() !== (replace.match(/\d+/g) ?? []).join()) return false;
  let changed = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? "").toLowerCase() !== (b[i] ?? "").toLowerCase()) changed += distance(a[i] ?? "", b[i] ?? "");
  return changed > 0 && changed <= 4;
}

function distance(x: string, y: string): number {
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1].toLowerCase() === y[j - 1].toLowerCase() ? 0 : 1));
  return d[x.length][y.length];
}

/** The humanizer sometimes joins paragraphs with single line breaks; when the source piece had paragraphs, keep paragraphs. */
export function keepParagraphs(candidate: string, source: string): string {
  if (!/\n\s*\n/.test(source) || /\n\s*\n/.test(candidate.trim())) return candidate;
  return candidate.trim().split(/\n+/).map((l) => l.trim()).filter(Boolean).join("\n\n");
}
