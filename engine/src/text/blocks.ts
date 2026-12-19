/**
 * Split a document into prose and fixed blocks. Only prose goes to the humanizer; headings, code,
 * tables, quotes and dividers are put back verbatim in the same order. Prose is grouped into pieces
 * of about `pieceWords` words (the 12B model was trained on a few hundred words per input).
 */
import { countWords } from "contract";

export type Block = { kind: "prose" | "heading" | "code" | "table" | "list" | "divider"; text: string };

export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let buf: string[] = [];
  let kind: Block["kind"] | null = null;
  const flush = () => { if (buf.length && kind) blocks.push({ kind, text: buf.join("\n").trim() }); buf = []; kind = null; };
  let inCode = false;
  for (const line of lines) {
    if (inCode) { buf.push(line); if (/^\s*```/.test(line)) { inCode = false; flush(); } continue; }
    if (/^\s*```/.test(line)) { flush(); kind = "code"; buf.push(line); inCode = true; continue; }
    if (!line.trim()) { flush(); continue; }
    if (/^\s*-{3,}\s*$/.test(line)) { flush(); blocks.push({ kind: "divider", text: "---" }); continue; }
    const k: Block["kind"] = /^\s{0,3}#{1,6}\s/.test(line) ? "heading" : /^\s*\|/.test(line) ? "table" : /^\s*(?:[-*•+]|\d{1,3}[.)])\s+/.test(line) ? "list" : "prose";
    if (k === "heading") { flush(); blocks.push({ kind: "heading", text: line.trim() }); continue; }
    if (kind && kind !== k) flush();
    kind = k; buf.push(line);
  }
  flush();
  return blocks.filter((b) => b.text);
}

export type Piece = { index: number; text: string; words: number };
export type Layout = { items: ({ fixed: string } | { piece: number })[]; pieces: Piece[] };

/**
 * Group consecutive prose paragraphs (between fixed blocks) into pieces. Measured on validation runs, the share of 12B
 * rewrites that land under the detector target rises with piece length (4% under 60 words, 19% at 60-110, 34% at
 * 110-150), so a run of prose is cut into the fewest pieces of at most ~`pieceWords` words and those pieces are
 * balanced: 200 words become 100 + 100, never 150 + 50.
 */
export function layout(blocks: Block[], pieceWords = 170): Layout {
  const items: Layout["items"] = [];
  const pieces: Piece[] = [];
  let run: string[] = [];
  const closeRun = () => {
    if (!run.length) return;
    const words = run.map((t) => countWords(t));
    const total = words.reduce((a, b) => a + b, 0);
    const k = Math.max(1, Math.ceil(total / pieceWords));
    const target = total / k;
    let cur: string[] = [], curWords = 0, made = 0;
    const push = () => {
      const text = cur.join("\n\n");
      pieces.push({ index: pieces.length, text, words: countWords(text) });
      items.push({ piece: pieces.length - 1 });
      cur = []; curWords = 0; made++;
    };
    run.forEach((t, i) => {
      // close before adding when this paragraph would overshoot the target by more than stopping short undershoots it
      if (cur.length && made < k - 1 && Math.abs(curWords + words[i] - target) > Math.abs(curWords - target)) push();
      cur.push(t); curWords += words[i];
    });
    if (cur.length) push();
    run = [];
  };
  for (const b of blocks) {
    if (b.kind === "prose" || b.kind === "list") { run.push(b.text); continue; }
    closeRun();
    items.push({ fixed: b.text });
  }
  closeRun();
  return { pieces, items };
}

export function assemble(l: Layout, texts: string[]): string {
  return l.items.map((it) => ("piece" in it ? texts[it.piece] : it.fixed)).join("\n\n").trim();
}
