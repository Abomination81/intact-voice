import { test } from "node:test";
import assert from "node:assert/strict";
import { previewSignals, sentenceSpans } from "../src/signals.ts";

const DRAFT = "In today's fast-paced world, getting paid on time matters more than ever. That's why we're excited to introduce Smart Reminders, a game-changing way to streamline your invoicing. Invoices unpaid after 14 days are now escalated automatically. Ultimately, it's not just about reminders, it's about building lasting client relationships.";

test("sentenceSpans: offsets point at the sentences they describe", () => {
  const spans = sentenceSpans(DRAFT);
  assert.equal(spans.length, 4);
  for (const s of spans) assert.equal(DRAFT.slice(s.start, s.end), s.text);
  assert.ok(spans[0].text.startsWith("In today's"));
  assert.ok(spans[3].text.startsWith("Ultimately"));
  assert.deepEqual(sentenceSpans("\n\n   \n"), []);
  assert.deepEqual(sentenceSpans("one line without punctuation"), [{ start: 0, end: 28, text: "one line without punctuation" }]);
});

test("previewSignals: names the AI patterns in the hero draft without any score", async () => {
  const p = await previewSignals(DRAFT, "blog");
  assert.equal(p.object, "signal_preview");
  assert.equal(p.sentences.length, 4);
  const ids = new Set(p.sentences.flatMap((s) => s.signals.map((x) => x.id)));
  assert.ok(ids.has("stock_opener") || ids.has("inflation_frame"), `expected the opener flagged, got ${[...ids].join(",")}`);
  assert.ok(ids.has("not_x_but_y"), `expected "not X, it's Y" flagged, got ${[...ids].join(",")}`);
  for (const s of p.sentences) for (const sig of s.signals) { assert.ok(sig.label); assert.ok(sig.why); }
  assert.ok(!("ai_likelihood" in p));
});

test("sentenceSpans: dots inside URLs and numbers don't end a sentence", () => {
  const t = "Costs fell to $3.50 a seat. Learn more at example.com/reminders. Done!";
  const spans = sentenceSpans(t);
  assert.deepEqual(spans.map((s) => s.text), ["Costs fell to $3.50 a seat.", "Learn more at example.com/reminders.", "Done!"]);
  for (const s of spans) assert.equal(t.slice(s.start, s.end), s.text);
});

test("previewSignals: hype vocabulary and inflation the slopless checker misses are named", async () => {
  const t = "In today's fast-paced world, getting paid on time matters more than ever. That's why we're excited to introduce Smart Reminders, a game-changing way to streamline your invoicing. Invoices unpaid after 14 days are now escalated automatically. In our beta, teams recovered $32,960 in late payments. Ultimately, it's not just about reminders, it's about building lasting client relationships. Learn more at example.com/reminders.";
  const p = await previewSignals(t);
  assert.equal(p.sentences.length, 6);
  const byIdx = p.sentences.map((s) => s.signals.map((x) => x.id));
  assert.ok(byIdx[0].includes("inflation_frame") || byIdx[0].includes("stock_opener"));
  assert.ok(byIdx[1].includes("vocabulary_tell"), `sentence 2 got ${byIdx[1].join(",")}`);
  assert.deepEqual(byIdx[2], []);
  assert.deepEqual(byIdx[3], []);
  assert.ok(byIdx[4].includes("not_x_but_y"));
  const plain = await previewSignals("Late invoices were eating our week. So reminders escalate on their own now, after 14 days.");
  assert.ok(plain.sentences.every((s) => !s.signals.some((x) => x.id === "vocabulary_tell" || x.id === "inflation_frame")));
});
