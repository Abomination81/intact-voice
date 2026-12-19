/** Exercise final quality enforcement through the real pipeline without paid calls or a database mutation. */
import { test, after } from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, { ENGINE_MODE: "gpu", GPU_PROVIDER: "private", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0",
  DETECT_URL: "http://quality.detect.test", HUMANIZE_URL: "http://quality.humanize.test", OPENAI_API_KEY: "test-only-fake" });
delete process.env.WORKER_POOL;
delete process.env.WORKER_ENDPOINTS_FILE;
const { rewrite } = await import("../src/pipeline/rewrite.ts");
const { RewriteRequest } = await import("contract");
const { sql } = await import("../src/db.ts");
const realFetch = globalThis.fetch;
after(async () => { globalThis.fetch = realFetch; await sql.end({ timeout: 1 }); });

const source = "The morning starts with a quiet cup of coffee. Outside, the world wakes slowly. It is a peaceful moment before a busy day. Sometimes it helps to pause and appreciate what is around us.";
const improved = "Coffee first. The day will get busy soon enough, and there is a bit of peace before it does. Outside, things are waking up slowly. Pause awhile and notice what is around you.";
let candidate = source;
let outputScore = 0.999;
let completions = 0;
let writingQuality = 4;
const rough = "Coffee sits there on the counter and morning a nice. Outside the world is starting up. It helps to have peace before the busy day and to pause awhile and appreciate what is around us.";
let mixedCandidates = false;
let enableRepair = false;
const repairedRough = rough.replace("morning a nice", "the morning is peaceful");

globalThis.fetch = (async (url, init) => {
  const address = String(url);
  if (address.startsWith("https://api.openai.com/")) {
    const body = JSON.parse(String(init?.body)), input = JSON.parse(body.input), name = body.text.format.name;
    const answer = name === "fact_sheet" ? { genre: "other", speaker: "writer", audience: "readers", purpose: "Pause", facts: [], insights: ["A quiet morning"] }
      : name === "reshape" ? { content: input.draft }
      : name === "piece_review" ? { verdicts: input.items.map((item: { id: string; candidate: string }) => ({ id: item.id, quality: item.candidate === rough ? 3 : 4, material: [] })) }
      : name === "writing_review" ? enableRepair && input.candidate === rough ? { quality: 3, defects: ["morning a nice is ungrammatical"] } : { quality: writingQuality, defects: writingQuality < 4 ? ["Disconnected thoughts"] : [] }
      : name === "writing_repair" && enableRepair ? { edits: [{ find: "morning a nice", replace: "the morning is peaceful" }] }
      : name === "fact_review" ? { issues: [] } : { edits: [] };
    return Response.json({ status: "completed", usage: { input_tokens: 10, output_tokens: 10 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(answer) }] }] });
  }
  if (address.endsWith("/health")) return Response.json({ ok: true });
  if (address.startsWith("http://quality.humanize.test")) {
    completions++;
    return Response.json({ content: mixedCandidates && completions % 2 ? rough : candidate, stop_type: "eos" });
  }
  if (address.startsWith("http://quality.detect.test")) {
    const body = JSON.parse(String(init?.body));
    return Response.json({ results: body.texts.map((text: string) => {
      const p = text === source ? 0.99 : text === rough ? 0.001 : text === repairedRough ? 0.15 : outputScore;
      return { doc: { meld: { p_ai: p }, vanguard: { p_ai: p }, desklib: { p_ai: p } }, sentences: [] };
    }) });
  }
  throw new Error("Unexpected network destination in quality regression test");
}) as typeof fetch;

test("a non-improving Standard run ends with quality_failed rather than a billable result", async () => {
  await assert.rejects(() => rewrite(RewriteRequest.parse({ text: source, strength: "standard" })), error =>
    (error as Error & { code: string }).code === "quality_failed");
  assert.ok(completions > 0);
});

test("a rough candidate is eligible only after its edits pass review and are scored again", async () => {
  candidate = improved; outputScore = 0.2; writingQuality = 4; mixedCandidates = true; enableRepair = true;
  try {
    const out = await rewrite(RewriteRequest.parse({ text: source, strength: "standard" }));
    assert.equal(out.result.text, repairedRough);
    assert.equal(out.result.signals.output?.ai_likelihood, 0.15);
    assert.ok(out.debug?.candidates.some(c => c.text === rough && c.vote === 3 && !c.picked));
    assert.ok(out.debug?.candidates.some(c => c.text === repairedRough && c.vote === 4 && c.picked));
  } finally { mixedCandidates = false; enableRepair = false; }
});

test("a visibly improved, fact-checked Standard rewrite is returned", async () => {
  candidate = improved; outputScore = 0.01;
  const out = await rewrite(RewriteRequest.parse({ text: source, strength: "standard" }));
  assert.equal(out.failed, false);
  assert.equal(out.result.fidelity.status, "pass");
  assert.equal(out.result.signals.source.ai_likelihood, 0.99);
  assert.equal(out.result.signals.output?.ai_likelihood, 0.01);
  assert.equal(out.result.text, improved);
});

test("an assembled rewrite must pass its own writing review even when pieces and detectors pass", async () => {
  candidate = improved; outputScore = 0.01; writingQuality = 2;
  await assert.rejects(() => rewrite(RewriteRequest.parse({ text: source, strength: "standard" })), error =>
    (error as Error & { diagnosticReason: string }).diagnosticReason === "writing_not_publishable");
  writingQuality = 4;
});

test("a rough 3/5 rewrite cannot displace a publishable one with a higher detector score", async () => {
  candidate = improved; outputScore = 0.2; writingQuality = 4; mixedCandidates = true;
  try {
    const out = await rewrite(RewriteRequest.parse({ text: source, strength: "standard" }));
    assert.equal(out.result.text, improved);
    assert.equal(out.result.signals.output?.ai_likelihood, 0.2);
    assert.ok(out.debug?.candidates.some(c => c.text === rough && c.vote === 3));
  } finally { mixedCandidates = false; }
});
