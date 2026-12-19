import { test } from 'node:test';
import assert from 'node:assert/strict';
import { structuredOutput } from '../src/lib/structured-output.mjs';

const message = (text, phase) => ({ type: 'message', role: 'assistant', status: 'completed', phase, content: [{ type: 'output_text', text }] });
const response = (...output) => ({ status: 'completed', output });

test('only the final JSON answer is read when commentary contains a draft and notes', () => {
  assert.deepEqual(structuredOutput(response(message('{"quality":1} Still revising this.', 'commentary'), message('{"quality":4}', 'final_answer'))), { quality: 4 });
});

test('legacy unphased JSON and multiple content parts within the final message work', () => {
  assert.deepEqual(structuredOutput(response(message('{"quality":4}'))), { quality: 4 });
  const final = message('', 'final_answer');
  final.content = [{ type: 'output_text', text: '{"quality":' }, { type: 'output_text', text: '5}' }];
  assert.deepEqual(structuredOutput(response(final)), { quality: 5 });
});

test('a malformed, missing, or refused final answer cannot fall back to commentary or an earlier draft', () => {
  const draft = message('{"quality":5}', 'commentary');
  assert.throws(() => structuredOutput(response(draft)), /no usable final/);
  assert.throws(() => structuredOutput(response(draft, message('unfinished', 'final_answer'))), /invalid structured/);
  assert.throws(() => structuredOutput(response(message('{"quality":5}'), message('unfinished'))), /invalid structured/);
  const refused = { ...message('', 'final_answer'), content: [{ type: 'refusal', refusal: 'Declined' }] };
  assert.throws(() => structuredOutput(response(draft, refused)), /no usable final/);
  assert.throws(() => structuredOutput({ ...response(draft), status: 'incomplete' }), /incomplete or refused/);
});
