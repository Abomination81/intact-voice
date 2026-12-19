/** The API reference's examples (web/src/lib/api-examples.ts) must be responses the engine can actually return. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Rewrite, Detection, Voice, Job, ApiError, WebhookEvent, JobEvent, RewriteRequest, DetectRequest, VoiceCreateRequest, Usage, countWords, LIMITS, creditsFor, confidenceFor, verdictFor, estimateSeconds, SIGNALS } from "../src/index.ts";
import * as ex from "../../web/src/lib/api-examples.ts";

test("request examples are valid requests that would not be refused for length", () => {
  const rw = RewriteRequest.parse(ex.rewriteRequest);
  assert.ok(countWords(rw.text) >= LIMITS.rewrite_min_words);
  const dt = DetectRequest.parse(ex.detectRequest);
  assert.ok(countWords(dt.text) >= LIMITS.detect_min_words);
  VoiceCreateRequest.parse(ex.voiceRequest);
});

test("response examples parse with the response schemas", () => {
  Job.parse(ex.rewriteQueued);
  Rewrite.parse(ex.rewriteResult);
  Detection.parse(ex.detection);
  Voice.parse(ex.voiceProcessing);
  Voice.parse(ex.voiceReady);
  Job.parse(ex.jobSucceeded);
  ApiError.parse(ex.fidelityFailed);
  WebhookEvent.parse(ex.webhookJobSucceeded);
  Usage.parse(ex.usageResponse);
  for (const line of ex.jobEventsStream.split("\n").filter((l) => l.startsWith("data: {\"id\":\"evt_"))) JobEvent.parse(JSON.parse(line.slice(6)));
});

test("example numbers follow the engine's own rules", () => {
  const rw = ex.rewriteResult;
  assert.equal(rw.usage.words_in, countWords(ex.rewriteRequest.text));
  assert.equal(rw.usage.words_out, countWords(rw.text));
  assert.equal(rw.usage.words_billed, rw.usage.words_in, "rewrites bill input words");
  assert.equal(rw.summary.words_billed, rw.usage.words_billed);
  assert.equal(rw.summary.ai_likelihood_before, rw.signals.source.ai_likelihood);
  assert.equal(rw.summary.ai_likelihood_after, rw.signals.output.ai_likelihood);
  assert.equal(rw.summary.verdict_before, verdictFor(rw.signals.source.ai_likelihood));
  assert.equal(rw.summary.verdict_after, verdictFor(rw.signals.output.ai_likelihood));
  assert.equal(rw.summary.facts_checked, rw.fidelity.checks.length);
  assert.equal(rw.summary.voice_match, rw.voice_match.score);
  assert.equal(rw.voice_match.score, Number((rw.voice_match.traits.filter((t) => t.ok).length / rw.voice_match.traits.length).toFixed(3)));
  assert.equal(rw.signals.source.confidence, confidenceFor(rw.usage.words_in));
  assert.equal(ex.rewriteQueued.estimated_seconds, estimateSeconds(rw.usage.words_in, "standard"));
  for (const c of rw.fidelity.checks) assert.ok(ex.rewriteRequest.text.includes(c.source) && rw.text.includes(c.output!));
  const d = ex.detection;
  assert.equal(d.words, countWords(ex.detectRequest.text));
  assert.equal(d.confidence, confidenceFor(d.words));
  assert.equal(d.verdict, verdictFor(d.ai_likelihood));
  assert.equal(d.usage.allowance_words, creditsFor("detect", d.words));
  for (const s of d.sentences) {
    assert.equal(ex.detectRequest.text.slice(s.start, s.end), s.text, "sentence offsets");
    for (const e of s.explanations) assert.equal(e.why, SIGNALS[e.id as keyof typeof SIGNALS].why);
  }
});
