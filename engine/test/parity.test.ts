/**
 * API parity: everything the website promises about a rewrite or a detection must be in what the API returns.
 * Runs the real pipeline code with every external call faked in-process (Luna at api.openai.com and the detect worker
 * answered by a stubbed global fetch; light strength, so no 12B humanizer), plus the test-key path and, when the local
 * database is up, a job end to end through the runner (GET /jobs view and the job.succeeded webhook payload).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  ENGINE_MODE: "gpu", DETECT_SPAWN: "0", HUMANIZE_SPAWN: "0", DETECT_URL: "http://detect.parity.test", HUMANIZE_URL: "http://humanize.parity.test",
  OPENAI_API_KEY: "sk-fake-test-only", JOB_HEARTBEAT_SECONDS: "3600", JOB_LEASE_SECONDS: "60",
});
delete process.env.WORKER_POOL;
delete process.env.WORKER_ENDPOINTS_FILE;
const { Rewrite, Detection, Job, RewriteRequest, DetectRequest, SIGNALS, creditsFor } = await import("contract");
const { rewrite } = await import("../src/pipeline/rewrite.ts");
const { detect } = await import("../src/pipeline/detect.ts");
const { traitsOf } = await import("../src/pipeline/voice.ts");
const { simulatedRewrite, simulatedDetection, sentenceSpans } = await import("../src/api/simulate.ts");
const db = await import("../src/db.ts");
const { changedFromCheck, factStatus } = await import("../src/pipeline/shape.ts");

// ---------------------------------------------------------------- fakes

const realFetch = globalThis.fetch;
type Body = { input: string; text: { format: { name: string } } };
/** When set, the fact review flags a dropped qualifier and the second vote confirms it. */
let flagQualifier = false;
function lunaAnswer(body: Body): unknown {
  const name = body.text.format.name;
  const input = JSON.parse(body.input);
  if (name === "reshape") return { content: input.draft as string };
  if (name === "fact_review") return { issues: flagQualifier ? [{ kind: "scope", severity: "material", source_text: "the peppers only gave 9 fruits", candidate_text: "the peppers gave 9 fruits", explanation: "The rewrite drops \"only\", which changes the claim." }] : [] };
  if (name === "confirm_material") return { verdicts: input.flags.map((f: { id: string }) => ({ id: f.id, material: flagQualifier, reason: flagQualifier ? "qualifier dropped" : "same fact" })) };
  return { edits: [] };
}
async function fakeFetch(url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const u = String(url);
  if (u.startsWith("https://api.openai.com/")) {
    const body = JSON.parse(String(init!.body)) as Body;
    return Response.json({ status: "completed", usage: { input_tokens: 100, output_tokens: 50, input_tokens_details: { cached_tokens: 0 } },
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(lunaAnswer(body)) }] }] });
  }
  if (u.startsWith("http://detect.parity.test")) {
    if (u.endsWith("/health")) return Response.json({ ok: true });
    const { texts, sentences } = JSON.parse(String(init!.body)) as { texts: string[]; sentences: boolean };
    return Response.json({ results: texts.map((t) => ({
      doc: { meld: { p_ai: 0.12 + (t.length % 7) / 100 }, vanguard: { p_ai: 0.2 }, desklib: { p_ai: 0.3 } },
      sentences: sentences ? sentenceSpans(t).map((s, i) => ({ ...s, scores: { meld: 0.1 + (i % 5) / 10, vanguard: 0.2, desklib: 0.3 } })) : null,
    })) });
  }
  if (u.startsWith("http://humanize.parity.test")) return new Response('{"status":"ok"}');
  return realFetch(url, init);
}
before(() => { globalThis.fetch = fakeFetch as typeof fetch; });
after(async () => { globalThis.fetch = realFetch; await db.sql.end({ timeout: 2 }); });

// ---------------------------------------------------------------- fixtures

const SOURCE = `In today's fast-paced world, gardening is more than just a hobby. I built three raised beds in April 2026, each measuring 4 by 8 feet.
The total came to $412, with soil accounting for $230. The drip line cost $35 and runs for 20 minutes every morning.

Tomatoes produced 68 pounds across all three beds, while the peppers only gave 9 fruits. Read the full plan at https://example.com/beds before you start.`;
const SAMPLES = [
  "I keep a notebook by the back door. Every morning I write down what the beds look like, how wet the soil is, and what the birds got into. It's not fancy. Most days it's two lines. But when something dies I can usually look back and see when it started going wrong, and that's worth the five minutes. ".repeat(4),
  "We planted late this year. The frost hung on into May and I didn't trust it. My neighbor put his tomatoes in on the first warm weekend and lost half of them. I waited two more weeks and lost none. Sometimes waiting is the whole trick. I'm not saying I'm smarter than him. I just got burned the year before. ".repeat(4),
];
const traits = traitsOf(SAMPLES);
const voice = { id: "voice_parity", traits, style_card: { summary: "Plain, first person, short sentences.", habits: ["writes in first person"], avoid: ["hype"], exemplars: ["I waited two more weeks and lost none."] } };

/** Every field the site and docs promise about a finished rewrite, asserted on one result. */
function assertRewritePromises(r: InstanceType<typeof Object> & ReturnType<typeof Rewrite.parse>, opts: { live: boolean }) {
  Rewrite.parse(r);
  // the text and the settings it ran with
  assert.equal(typeof r.text, "string");
  assert.deepEqual(r.settings, { platform: "blog", strength: "light", fidelity: "strict", voice_id: "voice_parity", preserve: 1, include: ["trace", "spans", "signals_detail", "voice_match"] });
  // before/after AI likelihood, verdicts, confidence and per-detector scores, by default
  for (const side of [r.signals.source, r.signals.output!]) {
    assert.ok(side.ai_likelihood >= 0 && side.ai_likelihood <= 1);
    assert.ok(side.verdict && side.confidence);
    assert.deepEqual(Object.keys(side.detectors ?? {}).sort(), ["desklib", "meld", "vanguard"]);
    // sentence-level spans with signal labels and plain-language reasons (include=signals_detail)
    const d = side.detail!;
    assert.ok(d.sentences!.length > 1);
    for (const s of d.sentences!) {
      assert.ok(s.end > s.start && s.ai_likelihood >= 0);
      assert.ok(Array.isArray(s.signals) && Array.isArray(s.explanations));
      for (const e of s.explanations!) { assert.equal(e.label, SIGNALS[e.id as keyof typeof SIGNALS].label); assert.ok(e.why.length > 10); }
    }
    assert.ok(d.structure!.length >= 5);
    assert.deepEqual(d.usage, { words_billed: 0, allowance_words: 0 }, "scores inside a rewrite are not billed on their own");
  }
  if (opts.live) assert.ok(r.signals.source.detail!.sentences!.some((s) => s.explanations!.some((e) => e.id === "stock_opener" || e.id === "inflation_frame")), "the stock opener is named");
  // fact check: each protected fact with its status, spans on both texts, the model review
  const f = r.fidelity;
  assert.equal(f.status, "pass");
  assert.ok(f.checks.length >= 8, `found ${f.checks.length} facts`);
  for (const c of f.checks) {
    assert.equal(c.status, c.ok ? "kept" : c.output === null ? "missing" : "changed");
    assert.ok(c.source_span && c.output_span, `spans for ${c.source}`);
    assert.equal(SOURCE.slice(c.source_span!.start, c.source_span!.end), c.source, "source spans point into the caller's own text");
    assert.equal(r.text!.slice(c.output_span!.start, c.output_span!.end), c.output);
  }
  assert.ok(f.checks.some((c) => c.type === "link") && f.checks.some((c) => c.type === "date") && f.checks.some((c) => c.type === "preserve"));
  assert.deepEqual(f.changed_facts, []);
  assert.equal(f.claims_reviewed, undefined, "the always-zero counter is gone");
  assert.equal(f.review!.status, opts.live ? "completed" : "skipped");
  // voice match, diff, trace, structure
  assert.ok(r.voice_match!.score >= 0 && r.voice_match!.traits.length === 7);
  assert.ok(r.diff!.length > 0);
  const fromDiff = r.diff!.map((o) => (o.op === "replace" ? o.from : o.op === "insert" ? "" : o.text)).join("");
  assert.equal(fromDiff, SOURCE.trim(), "the diff rebuilds the source");
  assert.ok(r.trace!.some((t) => t.stage === "verify") && r.trace!.every((t) => t.ms >= 0));
  assert.ok(r.structure && ["strong", "weak", "not_replanned"].includes(r.structure.status));
  // billing and the compact summary
  assert.equal(r.usage.words_in, SOURCE.trim().split(/\s+/).length);
  assert.equal(r.usage.words_billed, opts.live ? r.usage.words_in : 0, "rewrites bill input words; test keys bill nothing");
  assert.deepEqual(r.summary, {
    ai_likelihood_before: r.signals.source.ai_likelihood, ai_likelihood_after: r.signals.output!.ai_likelihood,
    verdict_before: r.signals.source.verdict, verdict_after: r.signals.output!.verdict, fidelity_status: "pass",
    facts_checked: f.checks.length, facts_kept: f.checks.length, facts_changed: 0, voice_match: r.voice_match!.score,
    structure_status: r.structure!.status, words_in: r.usage.words_in, words_out: r.usage.words_out, words_billed: r.usage.words_billed, duration_ms: r.duration_ms,
  });
  assert.deepEqual(Object.keys(r).slice(0, 7), ["id", "object", "model", "duration_ms", "text", "settings", "summary"], "headline fields come first");
}

const REQ = RewriteRequest.parse({ text: SOURCE, platform: "blog", strength: "light", voice_id: "voice_parity", preserve: ["raised beds"], return_diff: true, include: ["trace", "spans", "signals_detail", "voice_match"] });

// ---------------------------------------------------------------- tests

test("live pipeline (faked models): a rewrite carries every promised field", async () => {
  const out = await rewrite(REQ, { voice });
  assert.equal(out.failed, false);
  assertRewritePromises(out.result, { live: true });
});

test("test keys return the same fields as live keys", async () => {
  const { result, failed } = await simulatedRewrite(REQ, traits);
  assert.equal(failed, false);
  assertRewritePromises(result, { live: false });
});

test("default response (no flags) still has before/after, per-detector scores, fact statuses and the summary", async () => {
  const out = await rewrite(RewriteRequest.parse({ text: SOURCE, strength: "light" }), {});
  const r = out.result;
  assert.ok(r.summary && r.settings && r.fidelity.review);
  assert.equal(r.settings!.platform, "generic");
  assert.equal(r.settings!.voice_id, null);
  assert.ok(r.signals.source.detectors && r.signals.output!.detectors);
  assert.equal(r.signals.source.detail, undefined);
  assert.ok(r.fidelity.checks.every((c) => c.status && !c.source_span));
  assert.equal(r.diff, undefined);
  assert.equal(r.summary!.voice_match, null);
  const withDiff = await simulatedRewrite(RewriteRequest.parse({ text: SOURCE, include: ["diff"] }));
  assert.ok(withDiff.result.diff!.length > 0, "include=diff works like return_diff");
});

test("a strict fidelity failure explains each changed fact", async () => {
  flagQualifier = true;
  try {
    const out = await rewrite(RewriteRequest.parse({ text: SOURCE, strength: "light" }), {});
    const r = Rewrite.parse(out.result);
    assert.equal(out.failed, true);
    assert.equal(r.text, null);
    assert.equal(r.summary!.fidelity_status, "fail");
    assert.equal(r.summary!.ai_likelihood_after, null);
    assert.equal(r.summary!.words_billed, 0);
    assert.deepEqual(r.fidelity.review, { status: "completed", material_changes: 1, minor_differences: 0, repaired: false });
    assert.deepEqual(r.fidelity.changed_facts, [{ type: "claim", source: "the peppers only gave 9 fruits", output: "the peppers gave 9 fruits", explanation: "The rewrite drops \"only\", which changes the claim." }]);
    assert.equal(r.summary!.facts_changed, 1);
  } finally { flagQualifier = false; }
  // Deterministic checks explain themselves too.
  assert.deepEqual(changedFromCheck({ type: "number_unit", source: "14 days", output: "14 weeks", ok: false }).explanation, '"14 days" in your text became "14 weeks" in the rewrite.');
  assert.match(changedFromCheck({ type: "link", source: "https://example.com", output: null, ok: false }).explanation!, /missing from the rewrite/);
  assert.equal(factStatus({ ok: false, output: null }), "missing");
});

test("detect (faked detectors): per-detector scores, sentences with reasons, structure, allowance words", async () => {
  const text = SOURCE;
  for (const det of [await detect(text, DetectRequest.parse({ text })), await simulatedDetection(text, DetectRequest.parse({ text }))]) {
    Detection.parse(det);
    assert.deepEqual(Object.keys(det.detectors!).sort(), ["desklib", "meld", "vanguard"]);
    assert.ok(det.sentences!.length > 1 && det.sentences!.every((s) => s.explanations && s.end > s.start));
    assert.ok(det.structure!.length >= 5);
    assert.equal(det.words, text.trim().split(/\s+/).length);
  }
  const live = await detect(text, {});
  assert.equal(live.usage.allowance_words, creditsFor("detect", live.words), "Detect draws 1 allowance word per 5 scanned");
});

// ---------------------------------------------------------------- through the runner (local database)

test("a finished job exposes the result, its expiry and the same fields in the job.succeeded webhook", async (t) => {
  try { await db.sql`select 1 from job_steps limit 1`; } catch { return t.skip("local Supabase unavailable"); }
  const { runJob } = await import("../src/jobs/runner.ts");
  const { givePlan, deleteUser, newUser } = await import("./helpers.ts");
  const owner = await newUser("parity");
  try {
    const ws = await givePlan((await db.ensureWorkspace(owner)).id, "api-basic");
    const id = db.id("job");
    const req = RewriteRequest.parse({ text: SOURCE, strength: "light", include: ["signals_detail"], return_diff: true });
    assert.equal(await db.reserveCredits(ws.id, 500, id), true);
    await db.sql`insert into jobs (id, workspace_id, env, type, status, request, credits_reserved, billing_kind, webhook_url, next_attempt_at)
      values (${id}, ${ws.id}, 'live', 'rewrite', 'queued', ${db.sql.json(req as never)}, 500, 'rewrite', 'https://hooks.parity.test/x', now() + interval '1 day')`;
    await runJob((await db.claimJob({ jobId: id, anyTime: true }))!);
    const job = (await db.getJob(ws.id, id))!;
    assert.equal(job.status, "succeeded", JSON.stringify(job.error));
    const { jobView } = await import("../src/jobs/runner.ts");
    const view = Job.parse(jobView(job));
    assert.equal(view.result_expires, view.completed! + 60 * 60);
    const r = Rewrite.parse(view.result);
    assert.equal(r.summary!.words_billed, r.usage.words_in);
    assert.equal(r.usage.words_billed, r.usage.words_in);
    assert.ok(r.signals.output!.detail!.sentences && r.diff);
    const [d] = await db.sql<{ payload: { type: string; data: { result: { summary: unknown; fidelity: unknown } } } }[]>`select payload from webhook_deliveries where job_id = ${id}`;
    assert.equal(d.payload.type, "job.succeeded");
    assert.deepEqual(d.payload.data.result.summary, r.summary, "the webhook carries the same result");
  } finally { await deleteUser(owner); }
});
