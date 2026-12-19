import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCopyEdits } from "../src/pipeline/copyedit.ts";

test("sentence repair fixes a concrete defect without changing surrounding prose", () => {
  const source = "Morning starts in the kitchen. Life can be small, but be so much joy. Outside, the leaves move in the breeze while I drink my coffee. There is no need to answer every message at once. Some things take their own time.";
  const result = applyCopyEdits(source, [{ find: "Life can be small, but be so much joy.", replace: "Small things can bring so much joy." }]);
  assert.equal(result.applied, 1);
  assert.equal(result.text, source.replace("Life can be small, but be so much joy.", "Small things can bring so much joy."));
});

test("sentence repair rejects ambiguous spans, overlapping edits and wholesale rewriting", () => {
  const text = "Some days go slowly. Some days go quickly. The sun reaches the kitchen floor before I have finished my coffee, and the house is quiet.";
  const result = applyCopyEdits(text, [
    { find: "Some days", replace: "Most days" },
    { find: "go slowly", replace: "pass slowly" },
    { find: "days go slowly", replace: "days pass very slowly" },
    { find: text, replace: "A completely different paragraph." },
    { find: "missing", replace: "new" },
  ]);
  assert.equal(result.applied, 1);
  assert.equal(result.rejected, 4);
  assert.equal(result.text, text.replace("go slowly", "pass slowly"));
});
