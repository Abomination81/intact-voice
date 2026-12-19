import { fingerprint } from './providers.mjs';

export function buildAuthorBaseline(detector, samples, provenance = {}) {
  if (typeof detector !== 'string' || !detector || !Array.isArray(samples) || samples.length < 2) throw new Error('At least two scored author samples are required.');
  if (new Set(samples.map(s => s.hash)).size !== samples.length || samples.some(s => !s.id || !/^[a-f0-9]{64}$/.test(s.hash) || !Number.isFinite(s.humanScore) || s.humanScore < 0 || s.humanScore > 1)) throw new Error('Author samples need distinct exact hashes and valid unrounded human scores.');
  const scores = samples.map(s => s.humanScore);
  return { version: 1, type: 'author-baseline', detector, aggregation: 'arithmetic mean of author document scores',
    minimumHumanScore: scores.reduce((a,b) => a+b, 0) / scores.length, sampleMinimum: Math.min(...scores), sampleMaximum: Math.max(...scores),
    samples: structuredClone(samples), provenance: structuredClone(provenance),
    fingerprint: fingerprint(JSON.stringify({ detector, samples, provenance })),
    note: 'A relative detector comparison with this author, not a calibrated authorship or writing-quality judgment.' };
}

export function matchesAuthor(score, baseline) {
  return baseline?.type === 'author-baseline' && Number.isFinite(baseline.minimumHumanScore) &&
    Number.isFinite(score) && score >= 0 && score <= 1 && score >= baseline.minimumHumanScore;
}

export function evaluateAuthorComparison(corpus, benchmark) {
  const controls = corpus.records.filter(r => r.kind === 'human-control');
  const models = benchmark.models;
  const expected = corpus.selectedDetectors;
  const complete = expected.length > 0 && models.length === expected.length && new Set(models.map(m => m.spec.id)).size === expected.length && expected.every(id => models.some(m => m.spec.id === id && m.status === 'complete'));
  const baselines = [];
  for (const model of models) {
    const samples = controls.map(c => {
      const result = model.results.find(r => r.id === c.id && r.hash === c.hash && r.status === 'complete' && r.coveredTokens === r.tokenCount && r.tokenCount > 0);
      return result ? { id: c.id, hash: c.hash, humanScore: result.humanProbability } : null;
    });
    if (samples.length >= 2 && samples.every(Boolean)) baselines.push(buildAuthorBaseline(model.spec.id, samples,
      { revision: model.spec.revision, runnerFileHash: benchmark.runnerFileHash, registryFileHash: benchmark.registryFileHash, files: model.files }));
  }
  const evaluations = corpus.records.map(record => {
    const detectors = models.map(model => {
      const result = model.results.find(r => r.id === record.id && r.hash === record.hash && r.status === 'complete' && r.coveredTokens === r.tokenCount && r.tokenCount > 0);
      const baseline = baselines.find(b => b.detector === model.spec.id);
      return { detector: model.spec.id, complete: !!result && !!baseline, humanScore: result?.humanProbability ?? null,
        authorMean: baseline?.minimumHumanScore ?? null, deltaFromAuthorMean: result && baseline ? result.humanProbability - baseline.minimumHumanScore : null,
        matchesAuthorMean: matchesAuthor(result?.humanProbability, baseline), matchesBothSamples: !!result && !!baseline && result.humanProbability >= baseline.sampleMaximum };
    });
    const detectorPass = complete && baselines.length === expected.length && detectors.every(d => d.complete && d.matchesAuthorMean);
    return { id: record.id, detectorPass, fidelityApproved: record.fidelity === 'passed-supplied-material-review',
      eligibleRewritePass: record.kind === 'attempt' && record.fidelity === 'passed-supplied-material-review' && detectorPass,
      detectors, note: 'Readability is not established by detector scores. This preserves the existing supplied-material review only.' };
  });
  return { policy: 'match-author-baseline', complete: complete && baselines.length === expected.length, baselines, evaluations,
    rule: 'Match or exceed the unrounded arithmetic mean of the two supplied author posts on every selected detector. Retain source fidelity as a separate requirement; no fixed 99% cutoff.' };
}
