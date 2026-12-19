/**
 * Voice builds at the sample limit (LIMITS.voice_max_samples = 50, at most LIMITS.max_words in total), with every
 * external call faked in-process: Luna at api.openai.com and the detect worker answered by a stubbed global fetch.
 * Checks validation, the style-card prompt size, the model budget per build and the baseline scoring batches.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0", DETECT_URL: "http://detect.voices.test", HUMANIZE_URL: "http://humanize.voices.test",
  OPENAI_API_KEY: "sk-fake-test-only",
});
delete process.env.WORKER_POOL;
delete process.env.WORKER_ENDPOINTS_FILE;
const { LIMITS, VoiceCreateRequest, countWords } = await import("contract");
const { buildVoice, styleCardSamples, styleCardInputBytes, scoreBatches, VOICE_BUDGET_USD, STYLE_CARD_MAX_BYTES, DETECT_BATCH_MAX_TEXTS, DETECT_BATCH_MAX_BYTES } = await import("../src/pipeline/voice.ts");
const { newBudget } = await import("../src/luna.ts");

type LunaBody = { input: string; max_output_tokens: number; text: { format: { name: string } } };
const luna: { bytes: number; body: LunaBody }[] = [];
const detect: { texts: string[]; bytes: number }[] = [];
/** "normal": completed with usage. "worst": first answer runs out of output room, and neither reports usage. */
let mode: "normal" | "worst" = "normal";

const realFetch = globalThis.fetch;
async function fakeFetch(url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = String(url);
  if (u.startsWith("https://api.openai.com/")) {
    const raw = String(init!.body);
    const body = JSON.parse(raw) as LunaBody;
    luna.push({ bytes: Buffer.byteLength(raw, "utf8"), body });
    assert.equal(body.text.format.name, "style_card");
    const { samples } = JSON.parse(body.input) as { samples: string[] };
    const card = { summary: "Plain, first person, short sentences.", habits: ["writes in first person"], avoid: ["hype"], exemplars: [samples[0].split(". ")[0] + "."] };
    if (mode === "worst" && luna.length === 1) return Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] });
    return Response.json({ status: "completed", ...(mode === "worst" ? {} : { usage: { input_tokens: Math.ceil(Buffer.byteLength(body.input) / 4), output_tokens: 400, input_tokens_details: { cached_tokens: 0 } } }),
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(card) }] }] });
  }
  if (u.startsWith("http://detect.voices.test")) {
    if (u.endsWith("/health")) return Response.json({ ok: true });
    const raw = String(init!.body);
    const { texts } = JSON.parse(raw) as { texts: string[] };
    detect.push({ texts, bytes: Buffer.byteLength(raw, "utf8") });
    return Response.json({ results: texts.map((t) => ({ doc: { meld: { p_ai: 0.1 + (t.length % 5) / 100 }, vanguard: { p_ai: 0.2 }, desklib: { p_ai: 0.3 } }, sentences: null })) });
  }
  return realFetch(url, init);
}
before(() => { globalThis.fetch = fakeFetch as typeof fetch; });
after(() => { globalThis.fetch = realFetch; });
const reset = (m: typeof mode) => { mode = m; luna.length = 0; detect.length = 0; };

const SENTENCES = [
  "I keep a notebook by the back door.", "Most days it's two lines.", "We planted late this year, and I didn't trust the frost.",
  "My neighbor lost half his tomatoes on the first warm weekend.", "I waited two more weeks and lost none.", "Sometimes waiting is the whole trick.",
  "I'm not saying I'm smarter than him.", "I just got burned the year before.", "When something dies I can usually see when it started going wrong.",
];
/** A sample of exactly `words` words, in plain sentences. */
function sample(i: number, words: number): string {
  const out: string[] = [];
  for (let k = 0; out.length < words; k++) out.push(...SENTENCES[(i + k) % SENTENCES.length].split(" "));
  return out.slice(0, words).join(" ").replace(/[^.]$/, "$&.");
}
const fifty = Array.from({ length: LIMITS.voice_max_samples }, (_, i) => sample(i, LIMITS.max_words / LIMITS.voice_max_samples));

test("50 samples and 25,000 words pass the request validation; 51 samples don't", () => {
  assert.equal(LIMITS.voice_max_samples, 50);
  const req = VoiceCreateRequest.parse({ name: "Fifty", samples: fifty });
  assert.equal(req.samples.length, 50);
  assert.equal(req.samples.reduce((a, s) => a + countWords(s), 0), LIMITS.max_words);
  assert.equal(VoiceCreateRequest.safeParse({ name: "Too many", samples: [...fifty, sample(1, 30)] }).success, false);
});

test("a 50-sample, 25,000-word voice builds in one style-card call and one detect batch, within budget", async () => {
  reset("normal");
  const budget = newBudget(VOICE_BUDGET_USD);
  const v = await buildVoice(fifty, budget);
  assert.equal(luna.length, 1);
  assert.equal((JSON.parse(luna[0].body.input) as { samples: string[] }).samples.length, 50, "every sample reaches the style card");
  assert.deepEqual(styleCardSamples(fifty), fifty, "a normal 25,000-word set is not trimmed");
  assert.ok(luna[0].bytes + 4096 < 272_000, "under the short-context model bound");
  assert.equal(detect.length, 1, "one baseline batch, one durable detect.score step");
  assert.equal(detect[0].texts.length, 50);
  assert.ok(detect[0].texts.length <= 64 && detect[0].bytes < 1024 * 1024, "within the GPU detect payload (1-64 texts, 1 MB)");
  assert.ok(v.baseline.ai_likelihood_mean > 0 && v.baseline.ai_likelihood_mean < 1);
  assert.ok(budget.accountedUsd > 0 && budget.accountedUsd <= VOICE_BUDGET_USD);
  assert.ok(v.traits.sentence_length_mean > 0);
});

test("worst case: long words past the model bound are trimmed per sample; incomplete + retry + unknown usage stays in budget", async () => {
  reset("worst");
  // 25,000 'words' of 15 characters: about 400 KB, far past the 272,000-byte short-context bound without trimming.
  const long = fifty.map((s, i) => s.split(" ").map((w) => (w + "abcdefghijklmnopqrstuvwxyz").slice(0, 15)).join(" ") + ` End ${i}.`);
  assert.ok(styleCardInputBytes(long) > 272_000);
  const budget = newBudget(VOICE_BUDGET_USD);
  const v = await buildVoice(long, budget);
  assert.equal(luna.length, 2, "first answer incomplete, one retry with twice the output room");
  assert.equal(luna[1].body.max_output_tokens, luna[0].body.max_output_tokens * 2);
  for (const call of luna) {
    const sent = (JSON.parse(call.body.input) as { samples: string[] }).samples;
    assert.equal(sent.length, 50, "every sample still contributes");
    assert.ok(Buffer.byteLength(JSON.stringify(call.body.input)) <= STYLE_CARD_MAX_BYTES);
    assert.ok(call.bytes + 4096 < 272_000);
    sent.forEach((s, i) => assert.ok(long[i].startsWith(s), "a trimmed sample is a prefix of the original"));
  }
  // No usage was reported, so the budget holds both reservations at their ceilings: the worst case for one build.
  assert.ok(budget.accountedUsd <= VOICE_BUDGET_USD, `worst case $${budget.accountedUsd.toFixed(4)} within $${VOICE_BUDGET_USD}`);
  assert.ok(budget.accountedUsd > 0.05, "the old $0.05 budget would have refused the retry");
  assert.equal(detect.reduce((a, d) => a + d.texts.length, 0), 50, "the detectors still score every full sample");
  assert.ok(detect.every((d) => d.texts.length <= DETECT_BATCH_MAX_TEXTS && d.bytes < 1024 * 1024));
  assert.ok(v.baseline.ai_likelihood_mean > 0);
});

test("baseline scoring batches stay within the GPU payload and keep order", () => {
  const texts = Array.from({ length: 50 }, (_, i) => `text ${i} ` + "x".repeat(30_000));
  const batches = scoreBatches(texts);
  assert.deepEqual(batches.flat(), texts);
  assert.ok(batches.length > 1, "1.5 MB of samples is split");
  for (const b of batches) assert.ok(b.length <= DETECT_BATCH_MAX_TEXTS && Buffer.byteLength(JSON.stringify(b)) <= DETECT_BATCH_MAX_BYTES + b.length);
  assert.equal(scoreBatches(Array.from({ length: 50 }, (_, i) => `short ${i}`)).length, 1);
  assert.deepEqual(scoreBatches(Array.from({ length: 70 }, (_, i) => `t${i}`)).map((b) => b.length), [64, 6]);
});
