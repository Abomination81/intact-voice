/**
 * Example requests and responses for the API reference, docs and marketing samples. Plain data with no imports, so
 * contract/test/docs-examples.test.ts can parse every example with the real response schemas: an example that
 * drifts from what the engine returns fails the tests. Signal ids, labels, reasons and offsets below come from the
 * engine's own rules run on the example text; detector scores are illustrative.
 */

const REWRITE_SOURCE = "Many businesses struggle to create useful blog posts because the writer receives only a topic. Escalate any case older than 14 days.";
const REWRITE_TEXT = "Most blog posts go wrong before anyone writes a word: the writer gets a topic and nothing else. If a case is older than 14 days, escalate it.";

export const rewriteRequest = { text: REWRITE_SOURCE, voice_id: "voice_8f2k1x", platform: "blog", strength: "standard", fidelity: "strict", webhook_url: "https://example.com/hooks/intactvoice" };

export const rewriteQueued = { id: "job_01JD4QC7", object: "job", type: "rewrite", env: "live", status: "queued", created: 1791110400, completed: null, estimated_seconds: 62, poll_url: "/v1/jobs/job_01JD4QC7" };

export const rewriteResult = {
  id: "rw_01JD4Q8ZK3", object: "rewrite", model: "rewrite-2026-10", duration_ms: 58210,
  text: REWRITE_TEXT,
  settings: { platform: "blog", strength: "standard", fidelity: "strict", voice_id: "voice_8f2k1x", preserve: 0, include: [] },
  summary: {
    ai_likelihood_before: 0.91, ai_likelihood_after: 0.14, verdict_before: "likely_ai", verdict_after: "likely_human",
    fidelity_status: "pass", facts_checked: 1, facts_kept: 1, facts_changed: 0, voice_match: 0.857, structure_status: "strong",
    words_in: 22, words_out: 28, words_billed: 22, duration_ms: 58210,
  },
  fidelity: {
    status: "pass",
    checks: [{ type: "number_unit", source: "14 days", output: "14 days", ok: true, status: "kept" }],
    changed_facts: [],
    review: { status: "completed", material_changes: 0, minor_differences: 0, repaired: false },
  },
  signals: {
    source: { ai_likelihood: 0.91, verdict: "likely_ai", confidence: "low", detectors: { meld: 0.94, vanguard: 0.97, desklib: 0.83 } },
    output: { ai_likelihood: 0.14, verdict: "likely_human", confidence: "low", detectors: { meld: 0.08, vanguard: 0.21, desklib: 0.12 } },
  },
  usage: { words_in: 22, words_out: 28, words_billed: 22 },
  voice_match: {
    score: 0.857,
    traits: [
      { trait: "sentence_length_mean", target: 10.5, output: 14, ok: true },
      { trait: "sentence_length_sd", target: 6.5, output: 4, ok: true },
      { trait: "uses_em_dash", target: false, output: false, ok: true },
      { trait: "contractions_per_100_words", target: 3.8, output: 0, ok: false },
      { trait: "first_person_per_100_words", target: 4.8, output: 4, ok: true },
      { trait: "question_per_100_words", target: 1, output: 0, ok: true },
      { trait: "reading_grade", target: 4.6, output: 5.9, ok: true },
    ],
  },
  structure: { status: "strong", same_place: 0 },
};

/** The same rewrite failing strict fidelity: the job fails with this error and nothing is billed. */
export const fidelityFailed = {
  error: {
    type: "fidelity_error", code: "fidelity_failed", message: "A protected fact changed in the rewrite and strict fidelity is on. Nothing was billed.",
    request_id: "job_01JD4QC7", doc_url: "/docs/errors#fidelity_failed",
    changed_facts: [
      { type: "number_unit", source: "14 days", output: "14 weeks", position: { start: 118, end: 126 }, explanation: "\"14 days\" in your text became \"14 weeks\" in the rewrite." },
      { type: "claim", source: "the writer receives only a topic", output: "the writer gets a topic", explanation: "The rewrite drops \"only\", which changes the claim." },
    ],
  },
};

const DETECT_TEXT = "In today's fast-paced world, side hustles are more than just extra cash. They play a pivotal role in building financial resilience, offering flexibility, creativity, and independence. In this post, we'll explore five proven ways to start one this weekend. Whether you're a student or a busy parent, there's an option that fits your schedule, your skills, and your goals.";

export const detectRequest = { text: DETECT_TEXT, granularity: "sentence", explain: true };

const inflation = { id: "inflation_frame", label: "Inflation frame", why: "Inflates importance (\"plays a pivotal role\", \"more than just\") instead of stating the thing." };
const triplet = { id: "triplet_list", label: "Rule of three", why: "Lists of exactly three parallel items, used by reflex." };

export const detection = {
  id: "dt_01JD4QB2M9", object: "detection", model: "detect-2026-10",
  verdict: "likely_ai", ai_likelihood: 0.94, confidence: "low", words: 59,
  detectors: { meld: 0.96, vanguard: 0.98, desklib: 0.87 },
  sentences: [
    { text: "In today's fast-paced world, side hustles are more than just extra cash.", start: 0, end: 72, ai_likelihood: 0.97, signals: ["stock_opener", "inflation_frame"],
      explanations: [{ id: "stock_opener", label: "Stock opener", why: "A scene-setter that could open any post on any topic.", match: "In today's fast-paced" }, { ...inflation, match: "more than just" }] },
    { text: "They play a pivotal role in building financial resilience, offering flexibility, creativity, and independence.", start: 73, end: 183, ai_likelihood: 0.95, signals: ["inflation_frame", "triplet_list"],
      explanations: [{ ...inflation, match: "play a pivotal role" }, triplet] },
    { text: "In this post, we'll explore five proven ways to start one this weekend.", start: 184, end: 255, ai_likelihood: 0.91, signals: [], explanations: [] },
    { text: "Whether you're a student or a busy parent, there's an option that fits your schedule, your skills, and your goals.", start: 256, end: 370, ai_likelihood: 0.88, signals: ["inflation_frame", "triplet_list"],
      explanations: [{ ...inflation, match: "Whether you're a student or" }, triplet] },
  ],
  structure: [
    { feature: "announced_thesis", present: true, evidence: "we'll explore" },
    { feature: "restated_close", present: false },
    { feature: "summary_section", present: false },
    { feature: "no_reader_action", present: true },
    { feature: "old_vs_new_frame", present: false },
  ],
  usage: { words_billed: 59, allowance_words: 12 },
};

export const voiceRequest = { name: "Founder voice", samples: ["(first sample, the full text of a post)", "(second sample)"], platforms: ["blog", "x"] };

export const voiceProcessing = {
  id: "voice_8f2k1x", object: "voice", name: "Founder voice", created: 1791100000, status: "processing", samples: 2, words: 1840, platforms: ["blog", "x"],
  traits: null, baseline: null, style_card: null,
};

export const voiceReady = {
  ...voiceProcessing, status: "ready",
  traits: {
    sentence_length_mean: 10.5, sentence_length_sd: 6.5,
    sentence_length_hist: [{ bucket: "1-5", share: 0.3 }, { bucket: "6-10", share: 0.3 }, { bucket: "11-15", share: 0.1 }, { bucket: "16-20", share: 0.1 }, { bucket: "21-30", share: 0.2 }, { bucket: "31+", share: 0 }],
    paragraph_sentences_mean: 5,
    punctuation_per_100_words: { period: 8.6, comma: 2.9, colon: 0, question: 1, exclamation: 0, parenthesis: 0, em_dash: 0, semicolon: 0, ellipsis: 0 },
    uses_em_dash: false, numbered_steps: false, contractions_per_100_words: 3.8, first_person_per_100_words: 4.8, reading_grade: 4.6,
    opens_with: "a first-person statement", endings: "status_update", reveals_with: "plain statements",
    distinctive_words: ["notebook", "beds", "soil", "frost", "morning", "neighbor"],
  },
  baseline: { ai_likelihood_mean: 0.19, detectors: { meld: 0.12, vanguard: 0.21, desklib: 0.24 } },
  style_card: { summary: "Short first-person sentences about what happened, plain words, ends on where things stand now.", exemplars: ["I waited two more weeks and lost none."] },
};

export const voiceList = { object: "list", data: [voiceReady] };
export const voiceDeleted = { id: "voice_8f2k1x", object: "voice", deleted: true };

export const jobSucceeded = { ...rewriteQueued, status: "succeeded", completed: 1791110459, result_expires: 1791114059, result: rewriteResult };

export const jobEventsStream = [
  "id: evt_101",
  "event: job.running",
  'data: {"id":"evt_101","job_id":"job_01JD4QC7","type":"job.running","created":1791110401,"stage":null,"data":{}}',
  "",
  "id: evt_102",
  "event: job.stage",
  'data: {"id":"evt_102","job_id":"job_01JD4QC7","type":"job.stage","created":1791110402,"stage":"sweep","data":{"done":0,"total":0}}',
  "",
  "id: evt_109",
  "event: job.stage",
  'data: {"id":"evt_109","job_id":"job_01JD4QC7","type":"job.stage","created":1791110431,"stage":"humanize","data":{"done":4,"total":6}}',
  "",
  "id: evt_118",
  "event: job.succeeded",
  'data: {"id":"evt_118","job_id":"job_01JD4QC7","type":"job.succeeded","created":1791110459,"stage":null,"data":{}}',
  "",
  "event: job",
  "data: {\"id\":\"job_01JD4QC7\",\"object\":\"job\",\"status\":\"succeeded\",\"result\":{\"object\":\"rewrite\",…}}",
].join("\n");

export const usageResponse = {
  object: "list",
  data: [{ bucket: "2026-10-01", requests: 1840, words: 412650, allowance_words: 286310 }],
  balance: { plan_words_remaining: 313690, overage_words: 0, overage_usd: 0 },
};

export const webhookJobSucceeded = { id: "evt_01JD4QD1", type: "job.succeeded", created: 1791110459, data: jobSucceeded };
