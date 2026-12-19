/**
 * The API reference, in one place. Docs, the docs playground, llms.txt and marketing code samples render from this.
 * Request fields are written here; RESPONSE fields are generated from the contract's zod schemas (contract/src,
 * `responseFields`), so every field the engine returns is listed with the description written next to its schema.
 * Examples live in ./api-examples and are validated against the same schemas by contract/test/docs-examples.test.ts.
 */
import { Detection, Job, LIMITS, Rewrite, Voice, VoiceCreateRequest, responseFields, type FieldDoc } from "contract";
import { brand } from "./brand";
import * as ex from "./api-examples";

export type Field = { name: string; type: string; required?: boolean; desc: string; default?: string; enum?: string[] };
export type Endpoint = {
  slug: string; group: "Rewrite" | "Detect" | "Voices" | "Usage" | "Jobs";
  method: "GET" | "POST" | "DELETE"; path: string; title: string; summary: string;
  pathParams?: Field[]; query?: Field[]; body?: Field[]; response: Field[];
  /** Child attributes of object and array response fields, keyed by the top-level field name. */
  nested?: Record<string, Field[]>;
  /** Status and media type shown above the response fields. */
  responseLabel?: string;
  example: { body?: Record<string, unknown>; query?: string; status?: number; response: Record<string, unknown>; result?: Record<string, unknown>; raw?: string };
  billing: string;
};

const asField = (f: FieldDoc, name = f.name): Field => ({ name, type: f.type + (f.optional ? " (optional)" : ""), desc: f.desc, ...(f.enum ? { enum: f.enum } : {}) });

/** Splits a schema's documented fields into top-level fields and their children (dotted names relative to the parent). */
export function contractFields(schema: Parameters<typeof responseFields>[0], collapse: string[] = []): { response: Field[]; nested: Record<string, Field[]> } {
  const all = responseFields(schema, { collapse });
  const response: Field[] = [];
  const nested: Record<string, Field[]> = {};
  for (const f of all) {
    const top = f.name.split(/[.[]/)[0];
    if (f.name === top) { response.push(asField(f)); continue; }
    (nested[top] ??= []).push(asField(f, f.name.slice(top.length).replace(/^\./, "").replace(/^\[\]\./, "[].")));
  }
  return { response, nested };
}

const DETAIL = ["signals.source.detail", "signals.output.detail"];
const rewriteFields = contractFields(Rewrite, DETAIL);
const detectionFields = contractFields(Detection);
const voiceFields = contractFields(Voice);
const jobFields = contractFields(Job, ["result"]);

const includeDesc = "Extras to add to the result. trace: stage-by-stage timeline with timings. spans: character offsets of every checked fact in your text and in the rewrite. signals_detail: the full before and after detections (per-sentence scores with signal labels and plain-language reasons, structure patterns). diff: same as return_diff. voice_match: accepted for compatibility; voice_match is always returned when voice_id is set. Without include you still get text, settings, summary, the fact check, before/after scores with per-detector scores, usage and structure.";

export const endpoints: Endpoint[] = [
  {
    slug: "rewrite", group: "Rewrite", method: "POST", path: "/rewrite", title: "Rewrite text",
    summary: "Rewrites a draft so it reads more like a person wrote it, toward a writer's measured habits when you pass a voice. Numbers with units, dates, links and preserve strings are checked in code against the output, and a model review checks names, quotes, qualifiers and claims; under strict fidelity a changed fact fails the job instead of shipping. Runs as an asynchronous job by default: you get a Job (202) right away and the Rewrite below arrives as the job's result, by webhook or GET /jobs/{job_id}.",
    body: [
      { name: "text", type: "string", required: true, desc: "Source text, 20 to 25,000 words. Line endings are normalized to \\n and outer whitespace trimmed; offsets in the response refer to that text." },
      { name: "voice_id", type: "string", desc: "A ready voice profile created with POST /voices, in the same mode (test or live) as the key. Omit to use the neutral house voice." },
      { name: "platform", type: "enum", enum: ["blog", "x", "thread", "linkedin", "email", "generic"], default: "generic", desc: "Formatting rules for where the text will be published. x, linkedin, email and thread drop headings; posts under 400 words lose sub-headings; thread returns posts[] split at lines containing only ---. Platforms do not enforce character limits or add hashtags, hooks or subject lines." },
      { name: "strength", type: "enum", enum: ["light", "standard", "deep"], default: "standard", desc: "light edits wording only and keeps the draft's plan. standard rewrites from the draft's facts with a new plan, then rewrites each piece with our humanizer model. deep does the same with more rewrites per piece (Pro API and Ultra API; 403 permission_denied on Basic API)." },
      { name: "fidelity", type: "enum", enum: ["strict", "standard"], default: "strict", desc: "strict fails the job (422 fidelity_failed, not billed) if any protected fact changes; standard returns the text with fidelity.status warn and every change listed in changed_facts." },
      { name: "preserve", type: "string[]", desc: "Up to 200 exact strings that must appear unchanged (product names, quotes, prices). Each must occur in text, or the request fails with 400." },
      { name: "return_diff", type: "boolean", default: "false", desc: "Include a word-level diff between your text and the rewrite (same as include=diff)." },
      { name: "include", type: "string[]", enum: ["trace", "spans", "signals_detail", "diff", "voice_match"], desc: includeDesc },
      { name: "async", type: "boolean", default: "true", desc: "Default. Returns a Job immediately (202); the result arrives by webhook or GET /jobs/{job_id}. Set false to wait on the open connection for up to 120 seconds; if the job is not done by then you get the 202 Job instead." },
      { name: "webhook_url", type: "string", desc: "Public https URL called with the signed job.succeeded or job.failed event. Recommended for production." },
    ],
    ...rewriteFields,
    responseLabel: "Rewrite object: the job's result (200 when async=false)",
    example: { body: ex.rewriteRequest, status: 202, response: ex.rewriteQueued, result: ex.rewriteResult },
    billing: "Billed on input words. Strict fidelity failures and failed jobs are not billed. Test keys are never billed.",
  },
  {
    slug: "detect", group: "Detect", method: "POST", path: "/detect", title: "Detect AI writing",
    summary: "Scores how likely a text is to be AI-generated with three open-source detectors we run ourselves (MELD, Vanguard, desklib), sentence by sentence, and names the writing patterns found in each sentence with a plain-language reason. The scores come from the detectors; the named patterns explain what a reader would notice and do not change the score. A signal, not proof of authorship. Synchronous by default.",
    body: [
      { name: "text", type: "string", required: true, desc: "Text to analyse, 40 to 25,000 words. Under 150 words returns confidence low." },
      { name: "granularity", type: "enum", enum: ["document", "sentence"], default: "sentence", desc: "sentence adds per-sentence scores with offsets." },
      { name: "explain", type: "boolean", default: "true", desc: "Return the named patterns' labels and reasons, and the document structure patterns. With false, sentences keep their signal ids only." },
      { name: "calibrate_to", type: "string", desc: "A ready voice_id (Pro API and Ultra API). Adds a calibrated score that removes how AI-like that writer's own samples already read; the main score is unchanged." },
      { name: "async", type: "boolean", default: "false", desc: "true returns a Job (202) and the Detection arrives as its result." },
      { name: "webhook_url", type: "string", desc: "Public https URL for the job.succeeded or job.failed event (async only)." },
    ],
    ...detectionFields,
    responseLabel: "Detection object (200, or the job's result when async=true)",
    example: { body: ex.detectRequest, response: ex.detection },
    billing: "1 allowance word per 5 words scanned, rounded up (usage.allowance_words). Calibrated requests cost the same.",
  },
  {
    slug: "voices-create", group: "Voices", method: "POST", path: "/voices", title: "Create a voice",
    summary: `Builds a reusable voice profile from ${LIMITS.voice_min_samples} to ${LIMITS.voice_max_samples} writing samples by the same person (at least ${LIMITS.voice_min_words.toLocaleString("en-US")} words in total). Variety helps more than volume: vary topics and formats. The cap is ${LIMITS.voice_max_samples} because past that a profile tends to fit what you wrote about rather than how you write. Returns 202 with the voice in status processing and its job id in the X-Job-Id header; it becomes ready in about 30 seconds (voice.ready webhook, or GET /voices/{voice_id}). Raw samples are deleted once the profile is built; the style card keeps a few short example sentences.`,
    body: [
      { name: "name", type: "string", required: true, desc: "Label shown in the dashboard, up to 120 characters." },
      { name: "samples", type: "string[]", required: true, desc: VoiceCreateRequest.shape.samples.description ?? "" },
      { name: "platforms", type: "string[]", desc: "Where these samples were published. Stored as a label on the voice." },
    ],
    ...voiceFields,
    responseLabel: "Voice object (202, status processing)",
    example: { body: ex.voiceRequest, status: 202, response: ex.voiceProcessing },
    billing: "Not billed. 3 voices on Basic API, 15 on Pro API, unlimited on Ultra API.",
  },
  {
    slug: "voices-list", group: "Voices", method: "GET", path: "/voices", title: "List voices",
    summary: "Returns every voice profile in this workspace for the key's mode (test or live).",
    response: [
      { name: "object", type: "\"list\"", desc: "Always \"list\"." },
      { name: "data", type: "Voice[]", desc: "The voice profiles, newest first. Each has the fields shown on Retrieve a voice." },
    ],
    example: { response: ex.voiceList },
    billing: "Free.",
  },
  {
    slug: "voices-get", group: "Voices", method: "GET", path: "/voices/{voice_id}", title: "Retrieve a voice",
    summary: "Returns a voice profile: its status, measured traits, style card and detector baseline.",
    pathParams: [{ name: "voice_id", type: "string", required: true, desc: "The voice to fetch." }],
    ...voiceFields,
    responseLabel: "Voice object",
    example: { response: ex.voiceReady },
    billing: "Free.",
  },
  {
    slug: "voices-delete", group: "Voices", method: "DELETE", path: "/voices/{voice_id}", title: "Delete a voice",
    summary: "Deletes a voice profile's traits, style card and baseline. It can no longer be used as voice_id or calibrate_to, and frees a voice slot on your plan.",
    pathParams: [{ name: "voice_id", type: "string", required: true, desc: "The voice to delete." }],
    response: [
      { name: "id", type: "string", desc: "The deleted voice's id." },
      { name: "object", type: "\"voice\"", desc: "Always \"voice\"." },
      { name: "deleted", type: "boolean", desc: "Always true." },
    ],
    example: { response: ex.voiceDeleted },
    billing: "Free.",
  },
  {
    slug: "jobs-get", group: "Jobs", method: "GET", path: "/jobs/{job_id}", title: "Retrieve a job",
    summary: "Returns an asynchronous job (every rewrite by default, a voice build, or a detection with async=true) and, once it has succeeded, its result: the full Rewrite, Detection or Voice object. Prefer webhooks in production; otherwise poll every few seconds. We don't keep results: the first response that includes a result (or a 2xx from your webhook, or the event stream) deletes it, and results not collected by result_expires (60 minutes after completion) are deleted. After that this endpoint answers 410 result_expired.",
    pathParams: [{ name: "job_id", type: "string", required: true, desc: "Returned by POST /rewrite, POST /detect with async=true, or in the X-Job-Id header of POST /voices." }],
    ...jobFields,
    responseLabel: "Job object",
    example: { response: ex.jobSucceeded },
    billing: "Free; the underlying request is billed once.",
  },
  {
    slug: "jobs-events", group: "Jobs", method: "GET", path: "/jobs/{job_id}/events", title: "Stream job events",
    summary: "Server-sent events for one job: job.queued, job.running, job.stage (with done and total for the current stage, and notes such as waiting for capacity), then job.succeeded or job.failed. The stream ends with an event named job carrying the finished Job, result included (which collects and deletes it, like GET /jobs/{job_id}). Resume with the Last-Event-ID header; a comment ping is sent every 15 seconds.",
    pathParams: [{ name: "job_id", type: "string", required: true, desc: "The job to watch." }],
    response: [
      { name: "id", type: "string", desc: "Event id (evt_…). Send it back as Last-Event-ID to resume." },
      { name: "event", type: "enum", enum: ["job.queued", "job.running", "job.stage", "job.succeeded", "job.failed", "job"], desc: "Event name. job is the last event: its data is the finished Job." },
      { name: "data", type: "JSON", desc: "A JobEvent (id, job_id, type, created, stage, data with done, total and an optional note), or the Job for the final job event." },
    ],
    responseLabel: "text/event-stream",
    example: { response: {}, raw: ex.jobEventsStream },
    billing: "Free.",
  },
  {
    slug: "usage", group: "Usage", method: "GET", path: "/usage", title: "Get usage",
    summary: "Requests and words by day, endpoint or API key for the key's mode, plus what is left of this period's allowance and any pay-as-you-go use. Needs the usage scope.",
    query: [
      { name: "start", type: "date", desc: "First day, inclusive, YYYY-MM-DD (UTC). Defaults to the first of this month." },
      { name: "end", type: "date", desc: "Last day, inclusive, YYYY-MM-DD (UTC). Defaults to today." },
      { name: "group_by", type: "enum", enum: ["day", "endpoint", "key"], default: "day", desc: "Bucket for the series." },
      { name: "key_id", type: "string", desc: "Only count requests made with this API key." },
    ],
    response: [{ name: "object", type: "\"list\"", desc: "Always \"list\"." }, { name: "data", type: "object[]", desc: "One bucket per day, endpoint or key." }, { name: "balance", type: "object", desc: "Words left this period and pay-as-you-go use." }],
    nested: {
      data: [
        { name: "bucket", type: "string", desc: "The day (YYYY-MM-DD), endpoint name or API key id (dashboard for requests made in the dashboard), by group_by." },
        { name: "requests", type: "integer", desc: "Requests logged in the bucket, errors included." },
        { name: "words", type: "integer", desc: "Words processed (input words; words scanned for Detect)." },
        { name: "allowance_words", type: "integer", desc: "Allowance used: Rewrite 1 per input word, Detect 1 per 5 words scanned." },
      ],
      balance: [
        { name: "plan_words_remaining", type: "integer", desc: "Words left in this period's allowance." },
        { name: "overage_words", type: "integer", desc: "Words billed as pay as you go this period." },
        { name: "overage_usd", type: "number", desc: "Pay-as-you-go charges so far this period, USD (billed in arrears)." },
      ],
    },
    example: { query: "start=2026-10-01&end=2026-10-05&group_by=day", response: ex.usageResponse },
    billing: "Free.",
  },
];

export const getEndpoint = (slug: string) => endpoints.find((e) => e.slug === slug);

/** Code samples for an endpoint in curl / TypeScript / Python. */
export function samples(e: Endpoint) {
  const url = `${brand.apiBase}${e.path.replace("{voice_id}", "voice_8f2k1x").replace("{job_id}", "job_01JD4QC7")}${e.example.query ? `?${e.example.query}` : ""}`;
  const body = e.example.body ? JSON.stringify(e.example.body, null, 2) : null;
  const curl = `curl ${e.method === "GET" ? "" : `-X ${e.method} `}${url} \\
  -H "Authorization: Bearer $API_KEY"${body ? ` \\
  -H "Content-Type: application/json" \\
  -d '${body.replace(/'/g, "'\\''")}'` : ""}`;
  const ts = `const res = await fetch("${url}", {
  method: "${e.method}",
  headers: {
    Authorization: \`Bearer \${process.env.API_KEY}\`,${body ? `\n    "Content-Type": "application/json",` : ""}
  },${body ? `\n  body: JSON.stringify(${body.replace(/\n/g, "\n  ")}),` : ""}
});
const data = await res.json();`;
  const py = `import os, requests

res = requests.${e.method.toLowerCase()}(
    "${url}",
    headers={"Authorization": f"Bearer {os.environ['API_KEY']}"},${body ? `\n    json=${body.replace(/true/g, "True").replace(/false/g, "False").replace(/null/g, "None").replace(/\n/g, "\n    ")},` : ""}
)
data = res.json()`;
  return [
    { label: "cURL", lang: "bash" as const, code: curl },
    { label: "TypeScript", lang: "ts" as const, code: ts },
    { label: "Python", lang: "python" as const, code: py },
  ];
}
