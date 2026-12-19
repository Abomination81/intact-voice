import { test, after } from "node:test";
import assert from "node:assert/strict";
process.env.OPENAI_API_KEY = "test-only-fake";
const { polish } = await import("../src/pipeline/polish.ts");
const { newBudget } = await import("../src/luna.ts");
const { sql } = await import("../src/db.ts");
const originalFetch = globalThis.fetch;
after(async () => { globalThis.fetch = originalFetch; await sql.end({ timeout: 1 }); });

test("a valid grammar correction is retained without asking detectors whether to undo it", async () => {
  let calls = 0;
  globalThis.fetch = (async (url, init) => {
    assert.equal(String(url), "https://api.openai.com/v1/responses", "proofreading must not consult detector scores");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.text.format.name, "proofread"); calls++;
    return Response.json({ status: "completed", usage: { input_tokens: 10, output_tokens: 10 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ edits: [{ find: "of it's own", replace: "of its own" }] }) }] }] });
  }) as typeof fetch;
  const out = await polish(newBudget(), "The river has a pace of it's own.", "The river has a pace of its own.", { guard: true });
  assert.equal(out.text, "The river has a pace of its own.");
  assert.equal(out.scored, false);
  assert.deepEqual(out.reverted, []);
  assert.equal(calls, 1);
});
