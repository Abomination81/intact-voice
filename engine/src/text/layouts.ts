/**
 * Paragraph layouts. After the words are humanized, the strongest signal left is the draft's paragraph plan: evenly
 * sized 60-90 word paragraphs, one tidy idea each. Measured on validation outputs, the same words score very
 * differently by layout (one post: Vanguard 0.65 as drafted, 0.21-0.30 with uneven paragraphs, 0.07 as one block),
 * while layout changes nothing for raw AI text or for human text. These variants keep every word and sentence in
 * order and only move paragraph breaks; the pipeline scores them and keeps the best readable one.
 */
import { countWords } from "contract";

const SENT_END = /(?<=[.!?])["')\]]*\s+(?=["'(\[]?[A-Z0-9$])/;
const sentences = (p: string) => p.split(SENT_END).map((s) => s.trim()).filter(Boolean);
const isFixed = (block: string) => /^\s*(?:#{1,6}\s|```|\||---\s*$)/.test(block);

export type LayoutVariant = { name: string; text: string };

/** Re-flow each run of prose paragraphs (between headings and other fixed blocks) with `fn`. */
function reflow(text: string, fn: (paras: string[]) => string[]): string {
  const blocks = text.split(/\n\s*\n|\n(?=\s{0,3}#{1,6}\s)|(?<=^\s{0,3}#{1,6}\s.*)\n/m).map((b) => b.trim()).filter(Boolean);
  const out: string[] = [];
  let run: string[] = [];
  const close = () => { if (run.length) { out.push(...fn(run.flatMap((b) => b.split(/\n+/).map((l) => l.trim()).filter(Boolean)))); run = []; } };
  for (const b of blocks) { if (isFixed(b)) { close(); out.push(b); } else run.push(b); }
  close();
  return out.join("\n\n");
}

/** Group sentences into paragraphs of the given sizes (cycled), never exceeding maxWords per paragraph. */
function bySizes(paras: string[], sizes: number[], maxWords: number): string[] {
  const flat = paras.flatMap(sentences);
  const out: string[] = [];
  let i = 0, k = 0;
  while (i < flat.length) {
    let n = sizes[k++ % sizes.length], cur: string[] = [];
    while (n-- > 0 && i < flat.length && (cur.length === 0 || countWords(cur.join(" ")) + countWords(flat[i]) <= maxWords)) cur.push(flat[i++]);
    out.push(cur.join(" "));
  }
  return out;
}

function mergeUpTo(paras: string[], maxWords: number): string[] {
  const out: string[] = [];
  for (const p of paras) {
    const last = out.at(-1);
    if (last !== undefined && countWords(last) + countWords(p) <= maxWords) out[out.length - 1] = last + " " + p; else out.push(p);
  }
  return out;
}

export function layoutVariants(text: string, maxParagraphWords = 150): LayoutVariant[] {
  const v: LayoutVariant[] = [
    { name: "lead sentence split off", text: reflow(text, (ps) => ps.flatMap((p) => { const s = sentences(p); return s.length > 2 ? [s[0], s.slice(1).join(" ")] : [p]; })) },
    { name: "uneven 1-3-2-5", text: reflow(text, (ps) => bySizes(ps, [1, 3, 2, 5, 1, 4, 2, 6], maxParagraphWords)) },
    { name: "uneven 2-1-4-1-3", text: reflow(text, (ps) => bySizes(ps, [2, 1, 4, 1, 3, 5], maxParagraphWords)) },
    { name: "uneven 4-1-2-6", text: reflow(text, (ps) => bySizes(ps, [4, 1, 2, 6, 1, 3], maxParagraphWords)) },
    { name: "short lines", text: reflow(text, (ps) => bySizes(ps, [1, 2, 1, 1, 3, 1, 2], maxParagraphWords)) },
    { name: "fewer, longer paragraphs", text: reflow(text, (ps) => mergeUpTo(ps, maxParagraphWords)) },
    { name: "long then short", text: reflow(text, (ps) => { const m = mergeUpTo(ps, maxParagraphWords); return m.flatMap((p) => { const s = sentences(p); return s.length > 3 ? [s.slice(0, -1).join(" "), s.at(-1)!] : [p]; }); }) },
  ];
  const seen = new Set([text.trim()]);
  return v.filter((x) => { const t = x.text.trim(); if (seen.has(t)) return false; seen.add(t); return true; });
}

/** Same words in the same order: the only allowed difference between a variant and the original is whitespace. */
export const sameWords = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
