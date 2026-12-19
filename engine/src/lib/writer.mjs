import { writeFileSync } from 'node:fs';
import { postJson } from './providers.mjs';
import { structuredOutput } from './structured-output.mjs';
import { prepare, reviewInstructions, reviewSchema } from './editor.mjs';
import { ledgerSchema, ledgerInstructions, protectedWriteInstructions, factReviewSchema, factReviewInstructions } from './fact-preservation.mjs';

// The model budget applies to writing AND review. A provider failure
// stops the run; it never upgrades the model. Terra would need a deliberate
// implementation change with its own pricing and validation first.
export const WRITER_MODEL = 'gpt-6-luna';
function assertAllowedModel(model) {
  if (model !== WRITER_MODEL) throw new Error('Model policy: only gpt-6-luna is enabled for writing and review. No automatic model fallback.');
}

// Standard short-context rates checked 2026-10-04. Cache writes cost 1.25x input.
const rates = { input: 0.10, cached: 0.01, write: 0.125, output: 0.50 };

export class ModelBudget {
  constructor(limitUsd = 0.25) {
    if (!Number.isFinite(limitUsd) || limitUsd <= 0 || limitUsd > 10) throw new Error('Model budget must be greater than $0 and at most $10 per run.');
    this.limitUsd = limitUsd; this.accountedUsd = 0; this.calls = [];
  }
  reserve(body) {
    assertAllowedModel(body.model);
    // UTF-8 bytes plus margin conservatively bound token count for this bounded,
    // text-only request. Charge input at the more expensive cache-write rate.
    const inputBound = Buffer.byteLength(JSON.stringify(body), 'utf8') + 4096;
    if (inputBound > 272_000) throw new Error('Request exceeds the short-context budget model.');
    const ceilingUsd = (inputBound * rates.write + body.max_output_tokens * rates.output) / 1e6;
    if (this.accountedUsd + ceilingUsd > this.limitUsd) throw new Error('Model cost budget reached before request.');
    this.accountedUsd += ceilingUsd;
    const call = { model: body.model, ceilingUsd, chargedEstimateUsd: null, status: 'reserved' };
    this.calls.push(call);
    return call;
  }
  settle(call, usage) {
    if (!Number.isFinite(usage?.input_tokens) || !Number.isFinite(usage?.output_tokens)) { call.status = 'usage_unknown'; return; }
    const cached = usage.input_tokens_details?.cached_tokens ?? 0;
    const writes = usage.input_tokens_details?.cache_write_tokens ?? 0;
    if (![cached, writes].every(x => Number.isFinite(x) && x >= 0) || cached + writes > usage.input_tokens || usage.input_tokens < 0 || usage.output_tokens < 0) { call.status = 'usage_unknown'; return; }
    const usd = ((usage.input_tokens - cached - writes) * rates.input + cached * rates.cached + writes * rates.write + usage.output_tokens * rates.output) / 1e6;
    this.accountedUsd += usd - call.ceilingUsd;
    Object.assign(call, { chargedEstimateUsd: usd, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, status: 'reported_usage' });
  }
}

export function createWriter({ apiKey, budget, model = WRITER_MODEL, fetchFn = fetch, signal, beforeRequest = async () => {}, afterRequest = async () => {} }) {
  assertAllowedModel(model);
  if (!apiKey) throw new Error('OPENAI_API_KEY is required to rewrite text.');
  async function generate(instructions, input, schema, name, maxOutputTokens) {
    const body = {
      model: WRITER_MODEL, instructions, input: JSON.stringify(input),
      reasoning: { effort: 'none' }, max_output_tokens: maxOutputTokens, store: false,
      text: { format: { type: 'json_schema', name, strict: true, schema } }
    };
    const call = budget.reserve(body);
    try {
      // A durable runner must commit the reservation before any network request.
      await beforeRequest(call, body);
      assertAllowedModel(body.model);
      let data = await postJson('https://api.openai.com/v1/responses', { Authorization: `Bearer ${apiKey}` }, body, { fetchFn, signal });
      budget.settle(call, data.usage);
      if (data.status === 'incomplete' && data.incomplete_details?.reason === 'max_output_tokens' && body.max_output_tokens < 32_000) {
        // One retry with twice the output room; it is reserved and settled like any other call.
        const retry = { ...body, max_output_tokens: body.max_output_tokens * 2 };
        const call2 = budget.reserve(retry);
        data = await postJson('https://api.openai.com/v1/responses', { Authorization: `Bearer ${apiKey}` }, retry, { fetchFn, signal });
        budget.settle(call2, data.usage);
      }
      if (data.status !== 'completed' && process.env.LUNA_DEBUG_DIR) { try { writeFileSync(process.env.LUNA_DEBUG_DIR + '/luna-incomplete-' + Date.now() + '.json', JSON.stringify({ status: data.status, incomplete_details: data.incomplete_details, usage: data.usage, max_output_tokens: body.max_output_tokens, name: body.text?.format?.name })); } catch {} }
      return structuredOutput(data);
    } catch (error) {
      if (call.status === 'reserved') call.status = 'failed_charge_unknown';
      throw error;
    } finally { await afterRequest(call); }
  }
  return {
    async extractFacts(original, units, feedback = null) {
      return generate(ledgerInstructions, { original, units, feedback }, ledgerSchema, 'source_facts', 12_000);
    },
    async rewriteProtected(original, brief, feedback, recipe, protection) {
      const p = prepare(original, brief, feedback);
      if (recipe) p.instructions += '\n\nRecipe ' + recipe.id + '@' + recipe.version + ':\n' + recipe.instructions;
      p.instructions += '\n\n' + protectedWriteInstructions;
      return generate(p.instructions, { ...p.input, protection }, p.schema, 'protected_draft', 16_000);
    },
    async reviewFacts(original, candidate, brief, protection) {
      return generate(factReviewInstructions, { original, candidate, brief, ledger: protection.ledger, units: protection.units }, factReviewSchema, 'fact_review', 12_000);
    },
    async rewrite(original, brief, feedback, recipe = null) {
      const request = prepare(original, brief, feedback);
      if (recipe) request.instructions += `\n\nEditorial experiment ${recipe.id}, version ${recipe.version}:\n${recipe.instructions}`;
      const draft = await generate(request.instructions, request.input, request.schema, 'edited_draft', 16_000);
      if (typeof draft.content !== 'string' || !Array.isArray(draft.editorialNotes) || !Array.isArray(draft.missingEvidence) || [...draft.editorialNotes, ...draft.missingEvidence].some(x => typeof x !== 'string')) throw new Error('Model draft schema is unrecognized.');
      return draft;
    },
    async review(original, candidate, brief, editorial = null) {
      const review = await generate(reviewInstructions, { original, candidate, brief, editorial }, reviewSchema, 'fidelity_review', 2048);
      if (typeof review.faithful !== 'boolean' || !Array.isArray(review.issues) || review.issues.some(x => typeof x !== 'string')) throw new Error('Model review schema is unrecognized.');
      return review;
    }
  };
}
