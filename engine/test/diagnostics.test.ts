import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withRewriteDiagnostics, diagnostics, diagnosticCall, RewriteDiagnostics } from "../src/pipeline/diagnostics.ts";

test("failed rewrites keep private stage and provider evidence without credential or stdout exposure", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rewrite-diagnostics-"));
  const env = { ...process.env };
  try {
    process.env.REWRITE_DIAGNOSTICS_DIR = dir;
    process.env.REWRITE_DIAGNOSTICS_TEXT = "1";
    process.env.OPENAI_API_KEY = "test-diagnostic-secret-value";
    await assert.rejects(() => withRewriteDiagnostics({ job_id: "job_fixture" }, async () => {
      const log = diagnostics()!; log.stage = "select";
      log.snapshot("source", "A private test draft.");
      await diagnosticCall("luna.json", { body: { prompt: "A private test draft." }, headers: { Authorization: "Bearer test-diagnostic-secret-value" } }, async () => ({ quality: 2, explanation: "test-diagnostic-secret-value" }));
      throw Object.assign(new Error("provider leaked test-diagnostic-secret-value"), { code: "quality_failed" });
    }), { code: "quality_failed" });
    const file = join(dir, readdirSync(dir)[0]), contents = readFileSync(file, "utf8");
    const rows = contents.trim().split("\n").map(line => JSON.parse(line));
    assert.match(contents, /A private test draft/);
    assert.doesNotMatch(contents, /test-diagnostic-secret-value/);
    assert.equal(rows.at(-1).event, "failed");
    assert.equal(rows.at(-1).stage, "select");
    assert.equal(rows.at(-1).error.code, "quality_failed");
    assert.equal(new Set(rows.map(row => row.run_id)).size, 1);
    assert.equal(statSync(file).mode & 0o777, 0o600);
  } finally { process.env = env; rmSync(dir, { recursive: true, force: true }); }
});

test("metadata-only capture omits draft text, expires only diagnostic files, and preserves the failure after the size limit", () => {
  const dir = mkdtempSync(join(tmpdir(), "rewrite-diagnostics-"));
  try {
    const expired = join(dir, "rewrite-aaaaaaaa.jsonl"), unrelated = join(dir, "keep.txt");
    for (const file of [expired, unrelated]) { writeFileSync(file, "old"); utimesSync(file, 1, 1); }
    const log = new RewriteDiagnostics(dir);
    log.snapshot("source", "private words should not be retained");
    assert.deepEqual(readdirSync(dir).sort(), ["keep.txt", `rewrite-${log.id}.jsonl`].sort());
    log.record("oversize", { value: "x".repeat(9 * 1024 * 1024) });
    log.failure(Object.assign(new Error("internal"), { code: "quality_failed" }));
    const body = readFileSync(log.path, "utf8");
    assert.doesNotMatch(body, /private words/);
    assert.match(body, /capture.limit/);
    assert.equal(JSON.parse(body.trim().split("\n").at(-1)!).event, "failed");
    assert.ok(statSync(log.path).size < 8 * 1024 * 1024);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("diagnostics preserve provider status and cannot break a call returning undefined or unserializable data", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rewrite-diagnostics-"));
  const env = { ...process.env };
  try {
    process.env.REWRITE_DIAGNOSTICS_DIR = dir;
    await withRewriteDiagnostics({}, async () => {
      assert.equal(await diagnosticCall("undefined", {}, async () => undefined), undefined);
      const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic;
      assert.equal(await diagnosticCall("cyclic", {}, async () => cyclic), cyclic);
      await assert.rejects(() => diagnosticCall("provider", {}, async () => { throw new Error("Provider returned HTTP 429; no automatic retry."); }));
    });
    const rows = readFileSync(join(dir, readdirSync(dir)[0]), "utf8").trim().split("\n").map(line => JSON.parse(line));
    assert.equal(rows.find(r => r.event === "call.failed").error.http_status, 429);
    assert.equal(rows.at(-1).event, "completed");
  } finally { process.env = env; rmSync(dir, { recursive: true, force: true }); }
});
