import { test } from "node:test";
import assert from "node:assert/strict";
import { assertRewriteImprovement, assertRewriteReadability } from "../src/pipeline/quality.ts";
import { ERROR_CODES, ERROR_TYPES } from "contract";

test("substantive rewrites cannot sell 99% to 100%, unchanged or rounded-away improvements as success", () => {
  for (const strength of ["standard", "deep"] as const) {
    for (const [before, after] of [[0.99, 0.999], [0.99, 0.99], [0.991, 0.989], [0.85, 0.9]]) {
      assert.throws(() => assertRewriteImprovement(strength, before, after), error =>
        (error as Error & { code: string }).code === "quality_failed" && /No words were used/.test((error as Error).message));
    }
  }
  assert.equal(ERROR_CODES.quality_failed, 422);
  assert.equal(ERROR_TYPES.quality_failed, "quality_error");
});

test("quality check accepts visible improvement, low-signal drafts and light copy edits", () => {
  for (const strength of ["standard", "deep"] as const) {
    assert.doesNotThrow(() => assertRewriteImprovement(strength, 0.99, 0.98));
    assert.doesNotThrow(() => assertRewriteImprovement(strength, 0.99, 0.15));
    assert.doesNotThrow(() => assertRewriteImprovement(strength, 0.05, 0.08));
    assert.doesNotThrow(() => assertRewriteImprovement(strength, 0.69, 0.71));
  }
  assert.doesNotThrow(() => assertRewriteImprovement("light", 0.99, 1));
});

test("low detector scores cannot justify replacing prose with forced tiny fragments", () => {
  const source = "The sun comes through the kitchen window while I drink my coffee. There is a little peace before a busy day starts.";
  const bad = "Early morning. Sip coffee. The kitchen. Sunlight. A bird. Cold air. A breeze. Falling leaves. A quiet moment. Then the day.";
  assert.throws(() => assertRewriteReadability(source, bad), error => (error as Error & { code: string }).code === "quality_failed");
  assert.doesNotThrow(() => assertRewriteReadability(bad, bad), "keep an intentionally terse source style");
  assert.doesNotThrow(() => assertRewriteReadability(source, "Coffee first. The sun comes through the kitchen window. This little bit of peace is welcome before the day starts."));
  assert.doesNotThrow(() => assertRewriteReadability(source, "# A title\n\n```text\n" + bad + "\n```"), "fixed blocks are exempt");
});
