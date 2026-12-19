import { createHash } from 'node:crypto';
import { validateText, wordCount } from './editor.mjs';

export function fingerprint(text) { return createHash('sha256').update(text).digest('hex'); }
const probability = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1;

export async function postJson(url, headers, body, { fetchFn = fetch, signal, timeoutMs = 90_000 } = {}) {
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
  // Paid POSTs are not retried: their billing/idempotency behavior is not established.
  let response;
  try {
    response = await fetchFn(url, { method: 'POST', redirect: 'error', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: requestSignal });
  } catch {
    throw new Error(requestSignal.aborted ? 'Provider request cancelled or timed out; no automatic retry.' : 'Provider network request failed; no automatic retry.');
  }
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}; no automatic retry.`);
  try { return await response.json(); } catch { throw new Error('Provider returned invalid JSON.'); }
}

export function parseGPTZero(data) {
  const doc = data?.documents?.[0];
  const probabilities = doc?.class_probabilities;
  if (data?.documents?.length !== 1 || !['HUMAN_ONLY', 'MIXED', 'AI_ONLY'].includes(doc?.document_classification)
      || !['high', 'medium', 'low'].includes(doc?.confidence_category)
      || !probability(probabilities?.human) || !probability(probabilities?.ai) || !probability(probabilities?.mixed)) {
    throw new Error('GPTZero response schema is unrecognized; no verdict assigned.');
  }
  return {
    provider: 'gptzero',
    modelVersion: doc.version ?? data.version ?? null,
    scanId: data.scanId ?? doc.scanId ?? null,
    classification: doc.document_classification,
    confidence: doc.confidence_category,
    classProbabilities: probabilities,
    // A project acceptance rule, in addition to the detector's own class label.
    meetsTarget: doc.document_classification === 'HUMAN_ONLY' && doc.confidence_category === 'high' && probabilities.human >= 0.9,
    target: 'HUMAN_ONLY, high confidence, human class probability >= 0.90',
    flaggedPassages: (doc.sentences ?? []).filter(x => x.highlight_sentence_for_ai === true && typeof x.sentence === 'string').map(x => x.sentence).slice(0, 30)
  };
}

export function parseOriginality(data) {
  const result = data?.results;
  const zero = result?.aiAllowance?.['0'];
  if (!probability(zero?.confidence?.Original) || !probability(zero?.confidence?.AI)) {
    throw new Error('Originality.ai did not return a recognized 0% allowance result; no verdict assigned.');
  }
  return {
    provider: 'originality',
    apiVersion: 'v3',
    scanId: result?.properties?.privateID ?? null,
    allowancePercent: 0,
    originalConfidence: zero.confidence.Original,
    aiConfidence: zero.confidence.AI,
    // The API exposes confidence here, not a literal HUMAN_ONLY class.
    classification: null,
    meetsTarget: zero.confidence.Original >= 0.9,
    target: 'Original confidence >= 0.90 at 0% AI allowance (project threshold)',
    creditsUsed: Number.isFinite(result?.credits?.used) ? result.credits.used : null,
    flaggedPassages: (zero.blocks ?? []).filter(b => b.result?.status === 'success' && probability(b.result?.fake) && b.result.fake >= 0.5 && typeof b.text === 'string').map(b => b.text).slice(0, 30)
  };
}

export function parseNaturalWrite(data) {
  // Live v1 response observed 2026-10-04: { score: 88.0161422708618 }.
  // The public detector client displays 100 - score as its human score.
  // Treat this shape as a 0–100 AI score, even when the value is below 1;
  // never invent the missing classification or confidence fields.
  if (data && Object.keys(data).length === 1 && typeof data.score === 'number'
      && Number.isFinite(data.score) && data.score >= 0 && data.score <= 100) {
    return {
      provider: 'naturalwrite', apiVersion: 'v1', modelTier: 'basic',
      responseFormat: 'observed-score-only-percent',
      classification: null, isAI: null, confidence: null,
      rawScore: data.score, aiScore: data.score / 100,
      scoreInterpretation: 'AI percentage, inferred from NaturalWrite public detector client; API documentation differs.',
      meetsTarget: data.score <= 10,
      target: 'AI score <= 10/100 (project threshold; no provider class or confidence returned)',
      flaggedPassages: []
    };
  }
  if (typeof data?.isAI !== 'boolean' || !probability(data.score) || !['High', 'Medium'].includes(data.confidence)
      || !['AI-generated', 'Human-written'].includes(data.humanReadable)
      || (data.isAI ? data.humanReadable !== 'AI-generated' : data.humanReadable !== 'Human-written')) {
    throw new Error('NaturalWrite response schema is unrecognized; no verdict assigned.');
  }
  return {
    provider: 'naturalwrite', apiVersion: 'v1', modelTier: 'basic',
    responseFormat: 'documented-verdict-probability',
    classification: data.humanReadable, isAI: data.isAI, aiScore: data.score,
    confidence: data.confidence,
    meetsTarget: data.isAI === false && data.score <= 0.1 && data.confidence === 'High',
    target: 'Human-written, High confidence, AI score <= 0.10', flaggedPassages: []
  };
}

export function createDetectors({ names = ['gptzero', 'originality'], gptzeroKey, originalityKey, naturalwriteKey, fetchFn = fetch, signal }) {
  const keys = { gptzero: gptzeroKey, originality: originalityKey, naturalwrite: naturalwriteKey };
  const vars = { gptzero: 'GPTZERO_API_KEY', originality: 'ORIGINALITY_API_KEY', naturalwrite: 'NATURALWRITE_API_KEY' };
  if (!names.length || new Set(names).size !== names.length || names.some(n => !Object.hasOwn(keys, n))) throw new Error('Choose unique detector names: gptzero, originality, naturalwrite.');
  const missing = names.filter(n => !keys[n]);
  if (missing.length) throw new Error(`Missing detector credentials: ${missing.map(n => vars[n]).join(', ')}.`);
  const adapters = [
    {
      name: 'gptzero', async scan(text) {
        validateText(text);
        const data = await postJson('https://api.gptzero.me/v2/predict/text', { 'x-api-key': gptzeroKey }, { document: text, multilingual: false }, { fetchFn, signal });
        return parseGPTZero(data);
      }
    },
    {
      name: 'originality', async scan(text) {
        validateText(text);
        const data = await postJson('https://api.originality.ai/api/v3/scan', { 'X-OAI-API-KEY': originalityKey }, {
          title: 'Natural Write comparison', content: text, storeScan: false,
          check_ai: false, check_ai_allowance: true, ai_allowance_threshold: 0,
          check_plagiarism: false, check_facts: false, check_readability: false,
          check_grammar: false, check_contentQuality: false, excludedUrls: [], aiModelVersion: 'turbo'
        }, { fetchFn, signal });
        return parseOriginality(data);
      }
    },
    {
      name: 'naturalwrite', async scan(text) {
        validateText(text);
        const data = await postJson('https://naturalwrite.com/api/v1/detect', { 'x-api-key': naturalwriteKey }, { content: text, model: 'basic' }, { fetchFn, signal });
        return parseNaturalWrite(data);
      }
    }
  ];
  return names.map(name => adapters.find(d => d.name === name));
}

export class ScanBudget {
  constructor(maxWords = 40_000) {
    if (!Number.isSafeInteger(maxWords) || maxWords < 1) throw new Error('Detector word budget must be a positive integer.');
    this.limit = maxWords; this.submittedWords = 0; this.calls = 0;
  }
  reserve(text, count) {
    const words = wordCount(text) * count;
    if (this.submittedWords + words > this.limit) throw new Error('Detector word budget reached.');
    this.submittedWords += words; this.calls += count;
  }
}

export async function scanDetectors(text, detectors, budget) {
  validateText(text);
  if (!detectors.length || new Set(detectors.map(x => x.name)).size !== detectors.length || detectors.some(d => !['gptzero', 'originality', 'naturalwrite'].includes(d.name))) throw new Error('Select at least one supported detector, without duplicates.');
  budget.reserve(text, detectors.length);
  const results = await Promise.allSettled(detectors.map(d => d.scan(text)));
  const checks = results.map((result, i) => result.status === 'fulfilled'
    ? { ...result.value, provider: detectors[i].name, status: 'ok' }
    : { provider: detectors[i].name, status: 'error', meetsTarget: false, error: result.reason instanceof Error ? result.reason.message : 'Detector failed.' });
  return {
    textSha256: fingerprint(text), checkedAt: new Date().toISOString(), characters: text.length, words: wordCount(text), selectedDetectors: detectors.map(d => d.name), checks,
    status: checks.some(x => x.status === 'error') ? 'incomplete' : checks.every(x => x.meetsTarget === true) ? 'targets_met' : 'targets_not_met'
  };
}
