import { test } from "node:test";
import assert from "node:assert/strict";
import { RewriteRequest, Rewrite, Detection, Voice, VoiceCreateRequest, LIMITS, Job, ApiError, confidenceFor, verdictFor, estimateSeconds, SIGNAL_IDS, STRUCTURE_IDS } from "../src/index.ts";

test("rewrite request applies documented defaults", () => {
  const r = RewriteRequest.parse({ text: "hello world" });
  assert.equal(r.platform, "generic");
  assert.equal(r.strength, "standard");
  assert.equal(r.fidelity, "strict");
  assert.equal(r.async, true);
  assert.deepEqual(r.preserve, []);
});

test("rewrite request rejects unknown enums and bad webhook urls", () => {
  assert.throws(() => RewriteRequest.parse({ text: "x", platform: "myspace" }));
  assert.throws(() => RewriteRequest.parse({ text: "x", webhook_url: "not a url" }));
});

test("docs example rewrite result validates, plus graphical extras", () => {
  const rw = Rewrite.parse({
    id: "rw_1", object: "rewrite", model: "rewrite-2026-10", duration_ms: 34210, text: "If a case is older than 14 days, escalate it.",
    settings: { platform: "generic", strength: "standard", fidelity: "strict", voice_id: null, preserve: 0, include: ["spans", "trace"] },
    summary: { ai_likelihood_before: 0.91, ai_likelihood_after: 0.14, verdict_before: "likely_ai", verdict_after: "likely_human", fidelity_status: "pass", facts_checked: 1, facts_kept: 1, facts_changed: 0, voice_match: null, structure_status: null, words_in: 22, words_out: 10, words_billed: 22, duration_ms: 34210 },
    fidelity: { status: "pass", checks: [{ type: "number_unit", source: "14 days", output: "14 days", ok: true, status: "kept", source_span: { start: 0, end: 7 }, output_span: { start: 24, end: 31 } }], changed_facts: [], review: { status: "completed", material_changes: 0, minor_differences: 0, repaired: false } },
    signals: { source: { ai_likelihood: 0.91, verdict: "likely_ai", confidence: "low", detectors: { meld: 0.9 } }, output: { ai_likelihood: 0.14, verdict: "likely_human", confidence: "low", detectors: { meld: 0.1 } } },
    usage: { words_in: 22, words_out: 10, words_billed: 22 },
    diff: [{ op: "equal", text: "If" }, { op: "replace", from: "a", to: "the" }],
    trace: [{ stage: "facts", ms: 812, counts: { claims: 3 } }],
  });
  assert.equal(rw.fidelity.checks[0].ok, true);
});

test("detection with sentences and calibration validates", () => {
  Detection.parse({
    id: "dt_1", object: "detection", model: "detect-2026-10", verdict: "likely_ai", ai_likelihood: 0.94, confidence: "medium", words: 180,
    calibrated: { voice_id: "voice_1", ai_likelihood: 0.6, baseline: 0.2, verdict: "mixed" },
    sentences: [{ text: "In today's world.", start: 0, end: 17, ai_likelihood: 0.97, signals: ["stock_opener"] }],
    structure: [{ feature: "announced_thesis", present: true }],
    detectors: { meld: 0.95, vanguard: 0.97, desklib: 0.9 },
    usage: { words_billed: 180, allowance_words: 36 },
  });
});

test("voice and job shapes validate; job carries a result", () => {
  const voice = { id: "voice_1", object: "voice", name: "Founder", created: 1, status: "processing", samples: 2, words: 1300, platforms: [], traits: null, baseline: null, style_card: null };
  Voice.parse(voice);
  Job.parse({ id: "job_1", object: "job", type: "voice", status: "succeeded", created: 1, completed: 2, poll_url: "/v1/jobs/job_1", result: voice });
});

test("voices take 2 to 50 samples, at least 1,200 words in total", () => {
  assert.equal(LIMITS.voice_min_samples, 2);
  assert.equal(LIMITS.voice_max_samples, 50);
  assert.equal(LIMITS.voice_min_words, 1200);
  const piece = (i: number) => `Sample ${i}. I write short sentences and I keep them plain.`;
  assert.equal(VoiceCreateRequest.parse({ name: "Fifty", samples: Array.from({ length: 50 }, (_, i) => piece(i)) }).samples.length, 50);
  assert.equal(VoiceCreateRequest.safeParse({ name: "Too many", samples: Array.from({ length: 51 }, (_, i) => piece(i)) }).success, false);
  assert.equal(VoiceCreateRequest.safeParse({ name: "One", samples: [piece(1)] }).success, false);
  const desc = VoiceCreateRequest.shape.samples.description ?? "";
  assert.match(desc, /2 to 50/);
  assert.match(desc, /past that, a profile tends to fit what you wrote about rather than how you write/);
  assert.match(Voice.shape.samples.description ?? "", /2 to 50/);
});

test("error envelope matches the docs", () => {
  ApiError.parse({ error: { type: "fidelity_error", code: "fidelity_failed", message: "1 protected fact changed.", request_id: "req_1", changed_facts: [{ type: "number_unit", source: "14 days", output: "14 weeks" }] } });
});

test("bands and helpers follow the docs", () => {
  assert.equal(confidenceFor(100), "low");
  assert.equal(confidenceFor(150), "medium");
  assert.equal(confidenceFor(600), "high");
  assert.equal(verdictFor(0.2), "likely_human");
  assert.equal(verdictFor(0.5), "mixed");
  assert.equal(verdictFor(0.9), "likely_ai");
  assert.ok(estimateSeconds(300, "standard") >= 10);
  assert.ok(SIGNAL_IDS.includes("stock_opener") && STRUCTURE_IDS.includes("restated_close"));
});

test("launch plans: API plans only, limits per plan, no free plan", async () => {
  const { PLANS, PLAN_IDS, WORKSPACE_PLANS, planPriceUsd, ERROR_CODES } = await import("../src/index.ts");
  assert.deepEqual([...PLAN_IDS], ["api-basic", "api-pro", "api-ultra"]);
  assert.deepEqual([...WORKSPACE_PLANS], ["none", "api-basic", "api-pro", "api-ultra"]);
  assert.deepEqual(PLAN_IDS.map((p) => PLANS[p].words), [200_000, 600_000, 1_000_000]);
  assert.deepEqual(PLAN_IDS.map((p) => PLANS[p].rpm), [60, 180, 600]);
  assert.deepEqual(PLAN_IDS.map((p) => PLANS[p].voices), [3, 15, 1_000_000]);
  assert.deepEqual(PLAN_IDS.map((p) => PLANS[p].deep), [false, true, true]);
  assert.equal(PLANS.none.words, 0);
  assert.equal(PLANS.none.voices, 0);
  assert.equal(planPriceUsd("api-basic", "monthly"), 89);
  assert.equal(planPriceUsd("api-ultra", "annual"), 3890, "annual = 10 months' price");
  assert.equal(ERROR_CODES.insufficient_words, 402);
  assert.equal(ERROR_CODES.result_expired, 410);
  assert.equal(ERROR_CODES.capacity_unavailable, 503);
  assert.ok(!("insufficient_credits" in ERROR_CODES));
});

test("overage: $0.55 per started 1,000 words, caps from the allowed list", async () => {
  const { overageCents, OverageCap, OVERAGE } = await import("../src/index.ts");
  assert.equal(overageCents(0), 0);
  assert.equal(overageCents(1), 55);
  assert.equal(overageCents(1000), 55);
  assert.equal(overageCents(1001), 110);
  assert.deepEqual([...OVERAGE.cap_options_usd], [50, 100, 250, 500, 1000]);
  assert.equal(OVERAGE.default_cap_usd, 100);
  assert.throws(() => OverageCap.parse(75));
});

test("billing shapes: checkout takes plan + billing (annual by default); no top-ups", async () => {
  const { BillingCheckout, WorkspaceUpdate, Workspace } = await import("../src/index.ts");
  assert.deepEqual(BillingCheckout.parse({ kind: "plan", plan: "api-pro" }), { kind: "plan", plan: "api-pro", billing: "annual" });
  assert.throws(() => BillingCheckout.parse({ kind: "topup", credits: 100_000 }));
  assert.throws(() => BillingCheckout.parse({ kind: "plan", plan: "growth" }));
  assert.throws(() => WorkspaceUpdate.strict().parse({ retention_days: 30 }), "log-body retention is no longer an option");
  assert.deepEqual(WorkspaceUpdate.parse({ overage: { enabled: true, cap_usd: 250 } }), { overage: { enabled: true, cap_usd: 250 } });
  Workspace.parse({
    id: "ws", object: "workspace", name: "W", plan: "none", billing: null, hard_limit: true, alert_thresholds: [80], plan_renews: 1,
    balance: { plan_words: 0, plan_words_total: 0, plan_words_used: 0 },
    overage: { enabled: false, cap_usd: 100, rate_per_1k: 0.55, words_over: 0, accrued_usd: 0, period_start: 1 },
    limits: { rpm: 60, concurrent: 2, words_per_min: 20000, jobs_in_flight: 5, voices: 0, deep: false, calibrate: false },
  });
});

test("rewrite parity fields: settings, summary, fact statuses, review, per-detector scores, include=diff", async () => {
  const { Rewrite, RewriteRequest, INCLUDES } = await import("../src/index.ts");
  assert.ok(INCLUDES.includes("diff"));
  assert.deepEqual(RewriteRequest.parse({ text: "x", include: ["diff"] }).include, ["diff"]);
  const rw = Rewrite.parse({
    id: "rw_1", object: "rewrite", model: "rewrite-2026-10", duration_ms: 1000, text: "If a case is older than 14 days, escalate it.",
    settings: { platform: "blog", strength: "standard", fidelity: "strict", voice_id: null, preserve: 0, include: [] },
    summary: { ai_likelihood_before: 0.91, ai_likelihood_after: 0.14, verdict_before: "likely_ai", verdict_after: "likely_human", fidelity_status: "pass", facts_checked: 1, facts_kept: 1, facts_changed: 0, voice_match: null, structure_status: "strong", words_in: 22, words_out: 10, words_billed: 22, duration_ms: 1000 },
    fidelity: { status: "pass", checks: [{ type: "number_unit", source: "14 days", output: "14 days", ok: true, status: "kept" }], changed_facts: [], review: { status: "completed", material_changes: 0, minor_differences: 0, repaired: false } },
    signals: { source: { ai_likelihood: 0.91, verdict: "likely_ai", confidence: "low", detectors: { meld: 0.9, vanguard: 0.95, desklib: 0.88 } }, output: { ai_likelihood: 0.14, verdict: "likely_human", confidence: "low", detectors: { meld: 0.1, vanguard: 0.2, desklib: 0.12 } } },
    usage: { words_in: 22, words_out: 10, words_billed: 22 },
    structure: { status: "strong", same_place: 0.1 },
  });
  assert.equal(rw.summary!.facts_kept, 1);
  assert.throws(() => Rewrite.parse({ ...rw, summary: { ...rw.summary, ai_likelihood_after: 1.5 } }), "likelihoods are 0 to 1");
  assert.throws(() => Rewrite.parse({ ...rw, fidelity: { ...rw.fidelity, checks: [{ ...rw.fidelity.checks[0], status: "lost" }] } }));
});

test("detection usage reports allowance words; jobs report when an uncollected result expires", async () => {
  const { Detection, Job } = await import("../src/index.ts");
  const d = Detection.parse({ id: "dt_1", object: "detection", model: "detect-2026-10", verdict: "mixed", ai_likelihood: 0.5, confidence: "low", words: 52, detectors: { meld: 0.5 }, usage: { words_billed: 52, allowance_words: 11 } });
  assert.equal(d.usage.allowance_words, 11);
  Job.parse({ id: "job_1", object: "job", type: "detection", status: "succeeded", created: 1, completed: 2, result_expires: 3602, poll_url: "/v1/jobs/job_1", result: d });
});

test("every response field is described, so the API reference and llms.txt can explain it", async () => {
  const { Rewrite, Detection, Voice, Job, WebhookEvent, JobEvent, responseFields } = await import("../src/index.ts");
  for (const [name, schema] of [["Rewrite", Rewrite], ["Detection", Detection], ["Voice", Voice], ["Job", Job], ["WebhookEvent", WebhookEvent], ["JobEvent", JobEvent]] as const) {
    const fields = responseFields(schema);
    assert.ok(fields.length > 3, name);
    const missing = fields.filter((f) => !f.desc.trim()).map((f) => f.name);
    assert.deepEqual(missing, [], `${name} fields without a description`);
  }
  const rw = responseFields(Rewrite, { collapse: ["signals.source.detail", "signals.output.detail"] }).map((f) => f.name);
  for (const f of ["summary.ai_likelihood_before", "summary.ai_likelihood_after", "summary.facts_checked", "summary.facts_changed", "summary.voice_match", "summary.words_billed",
    "settings.platform", "settings.strength", "signals.source.detectors", "signals.output.detail", "fidelity.checks[].status", "fidelity.changed_facts[].explanation",
    "fidelity.review.status", "voice_match.score", "diff", "trace[].ms", "structure.status", "usage.words_billed"]) assert.ok(rw.includes(f), f);
  assert.ok(!rw.includes("signals.source.detail.sentences"), "collapsed");
});

test("time estimates follow the measured run (322 words, standard, 107 s)", () => {
  const s = estimateSeconds(322, "standard");
  assert.ok(s >= 90 && s <= 130, String(s));
  assert.ok(estimateSeconds(322, "light") < s && estimateSeconds(322, "deep") > s);
});
