/** Mechanical cleanup and bounded grammar correction. Correct writing is never reverted to improve a detector score. */
import { calmCaps, keepSourceCase, mechanical, tidy, smallEdit, removeIntroducedRepeats } from "../text/post.ts";
import { proofread, applyEdits, type ModelBudget, type Edit } from "../luna.ts";

export type PolishResult = { text: string; fixes: string[]; reverted: string[]; scored: boolean };

export async function polish(budget: InstanceType<typeof ModelBudget>, raw: string, source: string, opts: { proofread?: boolean; guard?: boolean } = {}): Promise<PolishResult> {
  const caps = calmCaps(raw, source);
  const m = mechanical(tidy(caps.text));
  const cased = keepSourceCase(m.text, source);
  const repeats = removeIntroducedRepeats(cased.text, source);
  const base = repeats.text;
  const fixes = [...m.fixes, ...(caps.fixed.length ? [`lower-cased ${caps.fixed.join(", ")}`] : []), ...(cased.fixed.length ? [`source case: ${cased.fixed.join(", ")}`] : []),
    ...(repeats.removed ? [`removed ${repeats.removed} introduced repeats`] : [])];
  let edits: Edit[] = [];
  const reverted: string[] = [];
  if (opts.proofread !== false) {
    const r = await proofread(budget, base);
    edits = r.edits.filter((e) => smallEdit(e.find, e.replace) && base.split(e.find).length === 2);
    edits = edits.filter((e) => {
      const one = applyEdits(base, [e]).text;
      if (keepSourceCase(one, source).text === one) return true;
      reverted.push(`spelling: ${e.find} -> ${e.replace} (source wrote it in lower case)`);
      return false;
    });
  }
  const text = applyEdits(base, edits).text;
  return { text, fixes: [...fixes, ...edits.map((e) => `spelling: ${e.find} -> ${e.replace}`)], reverted, scored: false };
}
