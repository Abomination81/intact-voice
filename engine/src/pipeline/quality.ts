import { parseBlocks } from "../text/blocks.ts";

const failure = (reason: string, message: string) => Object.assign(new Error(message + " No words were used. You can try again."), { code: "quality_failed", diagnosticReason: reason });

/** Final assembled prose is judged independently of candidate scores, after every edit. Fail closed on missing review. */
export function assertPublishable(quality: number) {
  if (!Number.isFinite(quality) || quality < 4) throw failure("writing_not_publishable", "We couldn't produce a natural, readable rewrite.");
}

/** Reject a new string of tiny fragments; preserve a writer's intentionally terse source style. */
export function assertRewriteReadability(source: string, output: string) {
  if (rewriteReadabilityIssues(source, output).length) throw failure("excessive_fragments", "We couldn't produce a natural, readable rewrite.");
}

export function rewriteReadabilityIssues(source: string, output: string): string[] {
  const shortShare = (text: string) => {
    const sentences = parseBlocks(text).filter(block => block.kind === "prose").flatMap(block =>
      block.text.split(/(?<=[.!?])\s+|\n+/).map(value => value.match(/[\p{L}\p{N}']+/gu) ?? []).filter(words => words.length));
    return { count: sentences.length, share: sentences.filter(words => words.length <= 3).length / Math.max(1, sentences.length) };
  };
  const before = shortShare(source), after = shortShare(output);
  if (after.count >= 8 && after.share > Math.max(0.3, before.share + 0.15)) {
    return ["introduced excessive short fragments"];
  }
  return [];
}

/** Light edits need not change detectors; substantive rewrites of clearly flagged drafts must improve the shown signal. */
export function assertRewriteImprovement(strength: "light" | "standard" | "deep", before: number, after: number) {
  if (strength === "light" || before < 0.7 || after < 0.7) return;
  if (Math.round(after * 100) < Math.round(before * 100)) return;
  throw failure("signals_not_improved", "We couldn't produce a rewrite that improved the AI signals.");
}
