/** Bounded repair: reject paragraph rewrites and ambiguous or overlapping spans. */
import { countWords } from "contract";
import { type Edit } from "../luna.ts";

export function applyCopyEdits(text: string, edits: Edit[]): { text: string; applied: number; rejected: number } {
  let words = 0;
  const accepted: { start: number; end: number; replacement: string }[] = [];
  const limit = Math.max(12, Math.ceil(countWords(text) * 0.35));
  for (const edit of edits.slice(0, 12)) {
    if (!edit.find?.trim() || typeof edit.replace !== "string") continue;
    const start = text.indexOf(edit.find), end = start + edit.find.length;
    const size = Math.max(countWords(edit.find), countWords(edit.replace));
    if (start < 0 || text.indexOf(edit.find, start + 1) >= 0 || countWords(edit.find) > 30 || countWords(edit.replace) > 35 || words + size > limit) continue;
    if (accepted.some(span => start < span.end && end > span.start)) continue;
    if (edit.find === edit.replace) continue;
    accepted.push({ start, end, replacement: edit.replace }); words += size;
  }
  let out = text;
  for (const edit of accepted.sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
  return { text: out, applied: accepted.length, rejected: edits.length - accepted.length };
}
