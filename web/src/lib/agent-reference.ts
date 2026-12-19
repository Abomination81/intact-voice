/**
 * Plain-text API reference for AI agents (llms.txt and llms-full.txt). Generated from the same endpoint list and
 * contract field descriptions as the docs, so an agent reading it sees exactly the fields the API returns.
 */
import { Detection, Job, Rewrite, Voice, WebhookEvent, responseFields, VERDICT_BANDS, CONFIDENCE_BANDS, SIGNALS, STRUCTURE } from "contract";
import { brand } from "./brand";
import { endpoints, type Field } from "./api";

const line = (f: { name: string; type: string; desc: string; enum?: string[] }) =>
  `- \`${f.name}\` (${f.type})${f.desc ? `: ${f.desc}` : ""}${f.enum && !f.desc.includes(f.enum[0]) ? ` One of: ${f.enum.join(", ")}.` : ""}`;

const fieldBlock = (title: string, schema: Parameters<typeof responseFields>[0], collapse: string[] = []) =>
  [`### ${title}`, "", ...responseFields(schema, { collapse }).map((f) => line({ ...f, type: f.type + (f.optional ? ", optional" : "") })), ""];

/** The short "how to read a result" guide, for llms.txt. */
export function agentQuickGuide(): string[] {
  return [
    "## Reading API results (for AI agents)",
    "",
    `Base URL ${brand.apiBase}. Auth: \`Authorization: Bearer sk_live_…\` (or \`sk_test_…\` for free simulated results with the same fields). JSON in and out.`,
    "",
    "- `POST /rewrite` returns a Job (202). Wait for the `job.succeeded` webhook or poll `GET /jobs/{id}`; the job's `result` is the Rewrite. The result is returned once and then deleted (60 minutes at most); save it.",
    "- Start with `result.summary`: `ai_likelihood_before` and `ai_likelihood_after` (0 = reads human, 1 = reads AI, from our own three detectors), `verdict_before`/`verdict_after`, `fidelity_status` (pass | warn | fail), `facts_checked`, `facts_kept`, `facts_changed`, `voice_match` (0 to 1, null without a voice), `structure_status` (strong | weak | not_replanned), `words_in`, `words_out`, `words_billed`, `duration_ms`.",
    "- `result.settings` echoes platform, strength, fidelity, voice_id, preserve count and include, with defaults filled in.",
    "- `result.fidelity.checks[]` lists every protected fact (`type`: number_unit, date, link, preserve; `source`, `output`, `status`: kept | changed | missing). `result.fidelity.changed_facts[]` lists what changed with a plain `explanation` (type claim = a meaning change found by the model review). Under strict fidelity a change fails the job with `error.code = fidelity_failed` and `error.changed_facts`; nothing is billed.",
    "- `result.signals.source` / `result.signals.output`: `ai_likelihood`, `verdict`, `confidence`, `detectors` (meld, vanguard, desklib). Request `include: [\"signals_detail\"]` for `detail`: per-sentence scores with offsets, signal ids, labels and plain reasons, and document structure patterns.",
    "- Other extras: `include: [\"spans\"]` (fact offsets in both texts), `[\"trace\"]` (stage timings), `[\"diff\"]` or `return_diff: true` (word-level diff). `voice_match` is returned whenever `voice_id` is set.",
    `- \`POST /detect\` returns a Detection directly: \`ai_likelihood\`, \`verdict\` (likely_human < ${VERDICT_BANDS.human_below}, likely_ai > ${VERDICT_BANDS.ai_above}, mixed between), \`confidence\` (low under ${CONFIDENCE_BANDS.medium_from} words, high from ${CONFIDENCE_BANDS.high_from}), \`detectors\`, \`sentences[]\`, \`structure[]\`, \`calibrated\` (with calibrate_to), \`usage.allowance_words\`.`,
    "- Scores are signals, not proof of authorship, and other detectors (GPTZero, Turnitin) can disagree. Never promise a detector outcome to a user.",
    "- Errors: `{ \"error\": { \"type\", \"code\", \"message\", \"param\"?, \"request_id\" } }`. Branch on `code`: insufficient_words (402), rate_limited (429, honour Retry-After), fidelity_failed (422), result_expired (410), capacity_unavailable (503 on a job).",
    "",
  ];
}

const fieldsText = (fields: Field[] | undefined) => (fields ?? []).map((f) => line(f));

/** Every endpoint with its request fields, and every response object with every field, for llms-full.txt. */
export function agentFullReference(): string {
  const out: string[] = [
    `# ${brand.name} API reference for AI agents`,
    "",
    `> Generated from the API's own response schemas. Base URL ${brand.apiBase}. Every field below is returned by the API as described; fields marked optional appear only in the situation their description gives.`,
    "",
    ...agentQuickGuide(),
    "## Endpoints",
    "",
  ];
  for (const e of endpoints) {
    out.push(`### ${e.method} ${e.path}: ${e.title}`, "", e.summary, "", `Billing: ${e.billing}`, "");
    if (e.pathParams?.length) out.push("Path parameters:", ...fieldsText(e.pathParams), "");
    if (e.query?.length) out.push("Query parameters:", ...fieldsText(e.query), "");
    if (e.body?.length) out.push("Body fields:", ...e.body.map((f) => line({ ...f, type: f.type + (f.required ? ", required" : "") + (f.default ? `, default ${f.default}` : "") })), "");
  }
  out.push(
    "## Response objects",
    "",
    ...fieldBlock("Rewrite (the result of a rewrite job)", Rewrite, ["signals.source.detail", "signals.output.detail"]),
    "`signals.source.detail` and `signals.output.detail` are Detection objects (below).",
    "",
    ...fieldBlock("Detection (POST /detect, and signals.*.detail in a rewrite)", Detection),
    ...fieldBlock("Voice (POST /voices, GET /voices/{id})", Voice),
    ...fieldBlock("Job (GET /jobs/{id}, 202 responses, webhook data)", Job, ["result"]),
    ...fieldBlock("Webhook event body", WebhookEvent),
    "## Named patterns (signals)",
    "",
    ...Object.entries(SIGNALS).map(([id, s]) => `- \`${id}\` (${s.label}): ${s.why}`),
    "",
    "## Document structure features",
    "",
    ...Object.entries(STRUCTURE).map(([id, s]) => `- \`${id}\` (${s.label}): ${s.why}`),
    "",
  );
  return out.join("\n");
}
