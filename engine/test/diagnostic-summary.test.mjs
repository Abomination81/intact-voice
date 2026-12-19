import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../scripts/rewrite-diagnostics.mjs';

test('diagnostic summaries expose the failure and score without dumping private captured text', () => {
  const summary = summarize([
    { event: 'started', run_id: 'run_fixture', job_id: 'job_fixture', words: 184 },
    { event: 'snapshot', label: 'source', value: 'Private source text and secret information' },
    { event: 'candidate.reviewed', reason: 'writing_quality' },
    { event: 'signals.result', source_ai: 0.99, output_ai: 1 },
    { event: 'usage', luna_usd: 0.003 },
    { event: 'failed', stage: 'detect', error: { code: 'quality_failed', reason: 'signals_not_improved', message: 'Do not expose this either' } },
  ]);
  assert.equal(summary.status, 'failed');
  assert.equal(summary.failure_reason, 'signals_not_improved');
  assert.equal(summary.source_ai, 0.99);
  assert.equal(summary.output_ai, 1);
  assert.equal(summary.candidate_decisions.writing_quality, 1);
  assert.doesNotMatch(JSON.stringify(summary), /Private source|secret information|expose this/);
  assert.equal(summarize([{ event: 'started' }]).status, 'interrupted');
  assert.equal(summarize([{ event: 'verification.result', passed: false }, { event: 'completed' }]).status, 'fidelity_failed');
});
