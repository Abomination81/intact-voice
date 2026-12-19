import { test } from "node:test";
import assert from "node:assert/strict";
import { updateJobProgress } from "../src/lib/job-progress.ts";

const event = (type, stage = null, data = {}) => ({ id: "evt_1", job_id: "job_1", created: 1, type, stage, data });
test("cold start before the first stage is visible, then clears when processing starts", () => {
  const initial = { stages: [], waiting: null, source: "preserved draft" };
  const warm = updateJobProgress(initial, event("job.stage", null, { note: "Warming GPU workers" }));
  assert.equal(warm.waiting, "Warming GPU workers");
  assert.deepEqual(warm.stages, []);
  assert.equal(warm.source, initial.source);
  const started = updateJobProgress(warm, event("job.stage", "parse", { done: 1, total: 1 }));
  assert.equal(started.waiting, null);
  assert.equal(started.stages[0].id, "parse");
});
test("capacity retry and a reclaimed job preserve stages and reset the waiting message", () => {
  const initial = { stages: [{ id: "parse", note: "Saved progress" }], waiting: null };
  const queued = updateJobProgress(initial, event("job.queued", null, { reason: "workers_unreachable" }));
  assert.match(queued.waiting, /Waiting for capacity/);
  assert.deepEqual(queued.stages, initial.stages);
  const running = updateJobProgress(queued, event("job.running"));
  assert.equal(running.waiting, null);
  const progress = updateJobProgress(running, event("job.stage", "parse", { done: 2, total: 3 }));
  assert.equal(progress.stages.length, 1);
  assert.equal(progress.stages[0].done, 2);
  assert.equal(progress.stages[0].note, "Saved progress");
});
