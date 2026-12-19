/**
 * Deterministic pre-pass applied before any model sees the text:
 * no bold, no dashes inside sentences, semicolons almost never, no emoji bullets, plain words.
 * Headings, links and code are left alone.
 */
import { plainWords } from "./vocab.ts";

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{274C}\u{2728}]\u{FE0F}?/gu;
const KEYCAP = /^([0-9#*])\u{FE0F}?\u{20E3}\s*/gmu;

export type SweepReport = { bold: number; dashes: number; semicolons: number; emoji: number; swaps: { from: string; to: string }[] };

function capitalizeAfter(s: string): string {
  return s.replace(/([.!?]\s+)([a-z])(?!ttps?:\/\/|ww\.)/g, (_, p, c) => p + c.toUpperCase()); // never "Https://"
}

export function sweep(input: string): { text: string; report: SweepReport } {
  const report: SweepReport = { bold: 0, dashes: 0, semicolons: 0, emoji: 0, swaps: [] };
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  let inCode = false;
  const out: string[] = [];
  for (let line of lines) {
    if (/^\s*```/.test(line)) { inCode = !inCode; out.push(line); continue; }
    if (inCode || /^\s{4,}\S/.test(line) || /^\s*\|/.test(line)) { out.push(line); continue; }
    if (/^\s*[-—–_*]{3,}\s*$/.test(line)) { report.dashes++; continue; }           // divider lines
    line = line.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => { report.bold++; return a ?? b; });
    line = line.replace(KEYCAP, (m, d) => { report.emoji++; return /\d/.test(d) ? `${d}. ` : ""; });
    line = line.replace(EMOJI, () => { report.emoji++; return ""; });
    line = line.replace(/^[ \t]+/, "");                                            // emoji bullets leave indentation behind
    const isHeading = /^\s*#{1,6}\s/.test(line);
    if (!isHeading) {
      // Dashes used as sentence punctuation become commas; number ranges like 10–20 keep a plain hyphen.
      line = line.replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2");
      line = line.replace(/\s*[—–]\s*|\s+--\s+|\s+-\s+(?=[a-z])/g, () => { report.dashes++; return ", "; });
      line = line.replace(/;\s+/g, () => { report.semicolons++; return ". "; });
      line = capitalizeAfter(line);
    }
    line = line.replace(/,\s*,/g, ",").replace(/,\s*([.!?])/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/\s+$/g, "");
    out.push(line);
  }
  const plain = plainWords(out.join("\n"));
  report.swaps = plain.swaps;
  return { text: plain.text.replace(/\n{3,}/g, "\n\n").trim(), report };
}
