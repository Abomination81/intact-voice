#!/usr/bin/env node
// Metadata-only summaries. Never print source/candidate prose, provider bodies, or credentials from private traces.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function summarize(rows) {
  const start = rows.find(r => r.event === 'started') ?? {};
  const failure = rows.findLast(r => r.event === 'failed');
  const verification = rows.findLast(r => r.event === 'verification.result');
  const signals = rows.findLast(r => r.event === 'signals.result');
  const usage = rows.findLast(r => r.event === 'usage');
  const counts = {};
  for (const r of rows.filter(r => r.event === 'candidate.reviewed')) counts[r.reason] = (counts[r.reason] ?? 0) + 1;
  return {
    run_id: start.run_id, job_id: start.job_id ?? null, time: start.time, words: start.words ?? null,
    status: failure ? 'failed' : verification?.passed === false ? 'fidelity_failed' : rows.some(r => r.event === 'completed') ? 'completed' : 'interrupted',
    last_stage: rows.at(-1)?.stage ?? null, error_code: failure?.error?.code ?? null, failure_reason: failure?.error?.reason ?? null,
    source_ai: signals?.source_ai ?? null, output_ai: signals?.output_ai ?? null,
    luna_usd: usage?.luna_usd ?? verification?.luna_usd ?? null,
    candidate_decisions: counts,
    provider_failures: rows.filter(r => r.event === 'call.failed').map(r => ({ kind: r.kind, stage: r.stage, http_status: r.error?.http_status ?? null, failure: r.error?.provider_failure ?? null })),
    stages: rows.filter(r => r.event === 'stage.completed').map(r => ({ stage: r.stage, ms: r.ms, counts: r.counts })),
    capture_limited: rows.some(r => r.event === 'capture.limit'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/rewrite-diagnostics.mjs ABSOLUTE_PRIVATE_DIRECTORY_OR_JSONL');
  const input = resolve(process.argv[2]);
  const files = statSync(input).isDirectory() ? readdirSync(input).filter(n => /^rewrite-[a-f0-9-]+\.jsonl$/.test(n)).sort().map(n => join(input, n)) : [input];
  for (const file of files) {
    const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
    console.log(JSON.stringify(summarize(rows)));
  }
}
