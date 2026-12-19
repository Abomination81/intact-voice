import { test } from "node:test";
import assert from "node:assert/strict";
import { lockValues, unlock } from "../src/pipeline/reshape.ts";
import { sign, verify, allowedTarget } from "../src/jobs/webhooks.ts";
import { sentenceSpans, simulatedRewrite } from "../src/api/simulate.ts";
import { RewriteRequest } from "contract";

test("lockValues/unlock restore exact values and reject misplaced tokens", () => {
  const src = "I paid $412 on April 3, 2026 at https://example.com and kept 68 lbs.";
  const { masked, tokens } = lockValues(src, ["kept"]);
  assert.ok(!masked.includes("$412") && !masked.includes("example.com"));
  assert.equal(unlock(masked, tokens).text, src);
  const dropped = masked.replace(tokens[0].token, "");
  assert.equal(unlock(dropped, tokens).text, null);
  assert.match(unlock(masked + " [[V99]]", tokens).problems.join(), /unknown token/);
});

test("webhook signatures verify, expire and reject tampering", () => {
  const raw = JSON.stringify({ id: "evt_1", type: "job.succeeded" });
  const now = 1_800_000_000;
  const h = sign("whsec_x", raw, now);
  assert.ok(verify("whsec_x", raw, h, 300, now));
  assert.ok(!verify("whsec_x", raw + " ", h, 300, now));
  assert.ok(!verify("whsec_x", raw, h, 300, now + 301));
  assert.ok(!verify("whsec_y", raw, h, 300, now));
});

test("webhook targets: public https only in production", () => {
  assert.ok(allowedTarget("https://hooks.example.com/x", false));
  for (const u of ["http://example.com", "https://localhost/x", "https://10.0.0.5/x", "https://192.168.1.2", "https://172.20.0.1", "https://169.254.169.254/latest", "ftp://x.com"]) assert.ok(!allowedTarget(u, false), u);
  assert.ok(allowedTarget("http://127.0.0.1:9000/hook", true));
});

test("sentence spans match the worker's rules", () => {
  const t = "## Setup\nI paid $412. Then I waited! \"Really?\" Yes.\n\n3 beds were built.";
  const s = sentenceSpans(t);
  for (const x of s) assert.equal(t.slice(x.start, x.end), x.text);
  assert.deepEqual(s.map((x) => x.text), ["## Setup", "I paid $412.", "Then I waited!", "\"Really?\"", "Yes.", "3 beds were built."]);
});

test("test-key rewrite is deterministic and fact-checked", async () => {
  const req = RewriteRequest.parse({ text: "In today's world, I sold 12 chairs for $30 each — a great result; truly a game-changer for my small side hustle this spring.", include: ["spans"] });
  const a = await simulatedRewrite(req), b = await simulatedRewrite(req);
  assert.equal(a.result.text, b.result.text);
  assert.equal(a.result.fidelity.status, "pass");
  assert.ok(!/[—;]/.test(a.result.text!));
  assert.ok(a.result.fidelity.checks.every((c) => c.source_span));
});

import { DETECTOR_TARGETS, humanPercentile, worstRelative, overTarget } from "../src/calibration.ts";
test("human calibration: targets, percentiles and relative ranking", () => {
  for (const d of ["meld", "vanguard", "desklib"] as const) assert.ok(DETECTOR_TARGETS[d] >= 0.1 && DETECTOR_TARGETS[d] <= 0.35);
  assert.ok(humanPercentile("meld", 0.5) > 90 && humanPercentile("meld", 0.001) < 30);
  assert.ok(humanPercentile("desklib", 0.3) < humanPercentile("vanguard", 0.3)); // desklib flags more human text
  const doc = (m: number, v: number, d: number) => ({ meld: { p_ai: m }, vanguard: { p_ai: v }, desklib: { p_ai: d } });
  assert.ok(worstRelative(doc(0.05, 0.05, 0.05)) < 0);
  assert.ok(worstRelative(doc(0.05, 0.6, 0.05)) > 0);
  assert.deepEqual(overTarget(doc(0.05, 0.6, 0.05)), ["vanguard"]);
  assert.ok(worstRelative(doc(0.05, 0.05, 0.3)) < worstRelative(doc(0.3, 0.05, 0.05))); // 0.3 is normal for humans on desklib, not on MELD
});

import { skeleton, skeletonOk } from "../src/pipeline/replan.ts";
test("skeleton: same order is caught, a new plan passes", () => {
  const src = "We sold 12 chairs in May. Then 30 tables in June. Rent was $400 in July. We hired 2 people in August. Sales hit $9,000 in September.";
  assert.equal(skeleton(src, src).factOrder, 1);
  assert.ok(!skeletonOk(skeleton(src, src)), "every sentence in place");
  const replanned = "Sales hit $9,000 in September. We hired 2 people in August, after rent of $400 in July. Back in May it was 12 chairs, then 30 tables in June.";
  const s = skeleton(src, replanned);
  assert.ok(s.factOrder < 0.6, String(s.factOrder));
});

import { templatedShare } from "../src/pipeline/replan.ts";
test("templated formats are recognised", () => {
  assert.ok(templatedShare("Sunrise Yoga: Mon and Wed, 7am\nStrength Circuit: Tue and Thu, 6:15pm\nCycle Express: Sat 9:30am\nBook in the app.") >= 0.3);
  assert.ok(templatedShare("I bought a duplex in March. It cost $286,000.\n\nThe tenants moved in during May.") < 0.3);
});
