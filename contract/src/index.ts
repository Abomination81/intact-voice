/**
 * The API contract. The engine validates every request and response against these schemas;
 * the web app renders from the same types. Field names follow web/src/lib/api.ts and the docs.
 * Additive fields for the graphical views (spans, diff, trace, sentence offsets, voice_match)
 * are returned when asked for with `include`.
 */
import { z } from "zod";

// ---------------------------------------------------------------- shared enums and constants

export const PLATFORMS = ["blog", "x", "thread", "linkedin", "email", "generic"] as const;
export const STRENGTHS = ["light", "standard", "deep"] as const;
export const FIDELITY_MODES = ["strict", "standard"] as const;
/** Optional extras for a rewrite. diff = same as return_diff; voice_match is accepted but changes nothing (it is always returned with a voice_id). */
export const INCLUDES = ["trace", "spans", "signals_detail", "voice_match", "diff"] as const;
export const CHECK_TYPES = ["number_unit", "date", "name", "link", "quote", "preserve"] as const;
export const VERDICTS = ["likely_human", "mixed", "likely_ai"] as const;
export const CONFIDENCE = ["low", "medium", "high"] as const;
export const JOB_STATUS = ["queued", "running", "succeeded", "failed"] as const;
export const PIPELINE_STAGES = ["parse", "facts", "sweep", "replan", "reshape", "split", "humanize", "filter", "score", "select", "post", "verify", "detect"] as const;

/** Sentence-level signals Detect can name. Labels and explanations are shown in the UI and returned with explain=true. */
export const SIGNALS = {
  stock_opener: { label: "Stock opener", why: "A scene-setter that could open any post on any topic." },
  inflation_frame: { label: "Inflation frame", why: "Inflates importance (\"plays a pivotal role\", \"more than just\") instead of stating the thing." },
  not_x_but_y: { label: "Not X, it's Y", why: "Negate-then-reframe construction, several times more common in AI writing than in human writing." },
  trailing_ing_clause: { label: "Trailing -ing clause", why: "Ends on an analysis clause like \", highlighting…\"; GPT-4o uses these 5.3x the human rate." },
  vocabulary_tell: { label: "Hype vocabulary", why: "Words AI drafts overuse (game-changing, streamline, seamless, leverage…)." },
  hedge_cluster: { label: "Impersonal hedging", why: "Stacked impersonal hedges and connectors (notably, ultimately, it's worth noting)." },
  hook_formula: { label: "Hook formula", why: "Templated hooks or reveals (\"Here's the thing\", \"The result?\")." },
  uniform_rhythm: { label: "Uniform rhythm", why: "Sentence lengths barely vary; people swing from short to long." },
  triplet_list: { label: "Rule of three", why: "Lists of exactly three parallel items, used by reflex." },
  formatting_tell: { label: "Formatting habit", why: "Emoji bullets, bold labels or dashes used as decoration." },
} as const;
export type SignalId = keyof typeof SIGNALS;
export const SIGNAL_IDS = Object.keys(SIGNALS) as SignalId[];

/** Document-level structure features (SlopShape v3 core). */
export const STRUCTURE = {
  announced_thesis: { label: "Announced thesis", why: "The post announces what it will cover before covering it." },
  restated_close: { label: "Restated close", why: "The ending repeats the opening claim." },
  summary_section: { label: "Summary section", why: "A recap or 'key takeaways' stage." },
  no_reader_action: { label: "No way for the reader to act", why: "Nothing the reader can use, try or reply to." },
  old_vs_new_frame: { label: "Old vs new frame", why: "Frames the subject as the modern way replacing an old one." },
} as const;
export type StructureId = keyof typeof STRUCTURE;
export const STRUCTURE_IDS = Object.keys(STRUCTURE) as StructureId[];

/** Placeholder bands from the docs; calibrated values replace these when the benchmark lands. */
export const VERDICT_BANDS = { human_below: 0.35, ai_above: 0.70 } as const;
export const CONFIDENCE_BANDS = { min_words: 40, medium_from: 150, high_from: 600 } as const;
export const LIMITS = { rewrite_min_words: 20, max_words: 25_000, detect_min_words: 40, voice_min_samples: 2, voice_max_samples: 50, voice_min_words: 1200, sync_timeout_s: 120 } as const;

// ---------------------------------------------------------------- building blocks
// Every response field carries a .describe() text: the API reference (web/src/lib/api.ts) and llms.txt render the field
// tables from these schemas (see responseFields below), so what the engine returns and what the docs say cannot drift.

const P01 = (what: string) => z.number().min(0).max(1).describe(what);

export const Span = z.object({
  start: z.number().int().nonnegative().describe("Start offset, in UTF-16 code units (JavaScript string index), inclusive."),
  end: z.number().int().nonnegative().describe("End offset, exclusive."),
});
export type Span = z.infer<typeof Span>;

/** What happened to one protected fact. */
export const FACT_STATUS = ["kept", "changed", "missing"] as const;

export const FidelityCheck = z.object({
  type: z.enum(CHECK_TYPES).describe("Kind of protected fact, checked in code: number_unit (numbers with their units, prices, percentages, written-out numbers), date (dates written with a month name), link (web addresses; compared without scheme, www, trailing slash or case), preserve (a string you passed in `preserve`). name and quote are reserved: names, quotations, qualifiers and conditions are checked by the model review instead and reported in changed_facts with type claim."),
  source: z.string().describe("The fact as written in your text."),
  output: z.string().nullable().describe("The matching text in the rewrite, or null when it is missing."),
  ok: z.boolean().describe("True when the fact survived unchanged."),
  status: z.enum(FACT_STATUS).describe("kept = unchanged; changed = present in a different form; missing = not found in the rewrite."),
  source_span: Span.optional().describe("Where the fact is in your text. Only with include=spans."),
  output_span: Span.optional().describe("Where the fact is in the rewrite. Only with include=spans."),
}).describe("One protected fact and whether it survived.");
export const ChangedFact = z.object({
  type: z.enum(CHECK_TYPES).or(z.literal("claim")).describe("Kind of fact; claim = a meaning-level change found by the model review (for example a qualifier dropped or a claim added)."),
  source: z.string().describe("What your text said (empty when the rewrite added something new)."),
  output: z.string().nullable().describe("What the rewrite says instead, or null when the fact is missing."),
  position: Span.optional().describe("Where the change is in the rewrite, when it can be located."),
  explanation: z.string().optional().describe("Plain-language reason this counts as a changed fact."),
}).describe("A fact that did not survive the rewrite.");
export const Fidelity = z.object({
  status: z.enum(["pass", "warn", "fail"]).describe("pass = every protected fact survived and the model review found no material change; warn = something changed and fidelity was standard, so the text is still returned; fail = something changed under strict fidelity (the job fails with 422 fidelity_failed and is not billed)."),
  checks: z.array(FidelityCheck).describe("Every protected fact found in your text by the code checks (numbers with units, dates, links, preserve strings) and whether it survived."),
  changed_facts: z.array(ChangedFact).describe("Facts that changed, were dropped or were added. Empty when status is pass."),
  /** @deprecated No longer sent (it was always 0). See `review`. */
  claims_reviewed: z.number().int().nonnegative().optional().describe("Deprecated and no longer sent. See review."),
  review: z.object({
    status: z.enum(["completed", "unavailable", "skipped"]).describe("completed = the model compared meaning sentence by sentence; unavailable = the review could not run, so the rewrite is treated as changed; skipped = test keys (deterministic checks only)."),
    material_changes: z.number().int().nonnegative().describe("Meaning-level changes confirmed by two review votes. Each is listed in changed_facts with type claim."),
    minor_differences: z.number().int().nonnegative().describe("Small differences in tone, emphasis or wording that do not fail strict mode. Listed in notes."),
    repaired: z.boolean().describe("True when a changed fact was fixed with an exact find-and-replace edit before the result was returned."),
  }).describe("The model review of meaning (names, quotes, claims, qualifiers, conditions) that runs after the code checks."),
  /** Minor differences (tone, emphasis, wording) that do not fail strict mode, for the editor to glance at. */
  notes: z.array(z.string()).optional().describe("Minor differences (tone, emphasis, wording) that do not fail strict mode, for an editor to glance at."),
}).describe("The fact check: every protected fact, what changed, and the model review of meaning.");
export type Fidelity = z.infer<typeof Fidelity>;

export const SignalHit = z.object({
  id: z.string().describe("Signal id, one of: " + Object.keys(SIGNALS).join(", ") + "."),
  label: z.string().describe("Short human label for the signal."),
  why: z.string().describe("Plain-language reason this pattern reads as machine-written."),
  match: z.string().optional().describe("The words in the sentence that triggered it, when there is a specific match."),
}).describe("A named writing pattern found in a sentence, with its plain-language reason.");
export const DetectSentence = z.object({
  text: z.string().describe("The sentence."),
  start: z.number().int().nonnegative().describe("Start offset of the sentence in the scored text (UTF-16 code units)."),
  end: z.number().int().nonnegative().describe("End offset, exclusive."),
  ai_likelihood: P01("This sentence's AI likelihood, 0 to 1, from the same detectors as the document score."),
  calibrated_likelihood: P01("The sentence score relative to the writer's own baseline. Only with calibrate_to.").optional(),
  signals: z.array(z.string()).describe("Ids of the named patterns found in this sentence (see explanations for labels and reasons). Empty when none."),
  explanations: z.array(SignalHit).optional().describe("Label and plain-language reason for each signal. Only with explain=true (the default)."),
}).describe("One sentence with its score and the named patterns found in it.");
export const StructureHit = z.object({
  feature: z.enum(STRUCTURE_IDS as [StructureId, ...StructureId[]]).describe("Document-level pattern: " + Object.entries(STRUCTURE).map(([k, v]) => `${k} (${v.why})`).join("; ")),
  present: z.boolean().describe("True when the pattern was found."),
  evidence: z.string().optional().describe("The words that show it, when there are any."),
}).describe("A document-level structure pattern and whether it is present.");
export const DetectorScores = z.record(z.string(), z.number().min(0).max(1)).describe("Each detector's own AI likelihood, 0 to 1, keyed by detector: meld, vanguard and desklib (open-source detectors we run ourselves; not GPTZero, Turnitin or Originality).");

export const Detection = z.object({
  id: z.string().describe("Detection id, dt_…"),
  object: z.literal("detection"),
  model: z.string().describe("Detect model version. Ends in -test for test keys (simulated scores)."),
  verdict: z.enum(VERDICTS).describe(`Band for ai_likelihood: likely_human below ${VERDICT_BANDS.human_below}, likely_ai above ${VERDICT_BANDS.ai_above}, mixed in between. A signal, not proof of authorship.`),
  ai_likelihood: P01("Combined AI likelihood of the whole text, 0 (reads human) to 1 (reads AI)."),
  calibrated: z.object({
    voice_id: z.string().describe("The voice passed in calibrate_to."),
    ai_likelihood: P01("The score after removing how AI-like this writer's own samples already read."),
    baseline: P01("Average AI likelihood of the writer's own samples."),
    verdict: z.enum(VERDICTS).describe("Band for the calibrated score."),
  }).optional().describe("Score relative to a known writer's own baseline. Only with calibrate_to (Pro API and Ultra API)."),
  confidence: z.enum(CONFIDENCE).describe(`How much to trust the score, driven by length: low under ${CONFIDENCE_BANDS.medium_from} words, medium under ${CONFIDENCE_BANDS.high_from}, high from ${CONFIDENCE_BANDS.high_from}.`),
  words: z.number().int().nonnegative().describe("Words scanned."),
  sentences: z.array(DetectSentence).optional().describe("Per-sentence scores and named patterns. With granularity=sentence (the default)."),
  structure: z.array(StructureHit).optional().describe("Document-level structure patterns. With explain=true (the default)."),
  detectors: DetectorScores,
  usage: z.object({
    words_billed: z.number().int().nonnegative().describe("Words counted for this request (the words scanned; 0 for test keys and for scores inside a rewrite)."),
    allowance_words: z.number().int().nonnegative().describe("Words drawn from your allowance: Detect uses 1 per 5 words scanned, rounded up. 0 for test keys and inside a rewrite (the rewrite's own usage covers it)."),
  }).describe("What this request counted against your plan."),
}).describe("An AI-likelihood score with per-detector scores, per-sentence scores and the named reasons behind them.");
export type Detection = z.infer<typeof Detection>;

export const DiffOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("equal"), text: z.string() }),
  z.object({ op: z.literal("insert"), text: z.string() }),
  z.object({ op: z.literal("delete"), text: z.string() }),
  z.object({ op: z.literal("replace"), from: z.string(), to: z.string() }),
]).describe("One word-level edit: equal (unchanged text), insert (new text), delete (removed text) or replace (from → to). Concatenating equal + delete + replace.from gives your text; equal + insert + replace.to gives the rewrite.");
export type DiffOp = z.infer<typeof DiffOp>;

export const TraceStage = z.object({
  stage: z.enum(PIPELINE_STAGES).describe("Pipeline stage. A stage can appear more than once (for example one humanize entry per round)."),
  ms: z.number().nonnegative().describe("Time spent in this stage, milliseconds."),
  counts: z.record(z.string(), z.number()).optional().describe("Stage counters, for example candidates, passed, rewrites, checks, failed."),
  notes: z.array(z.string()).optional().describe("Short plain-language notes, for example which framing sentences were removed."),
}).describe("One pipeline stage with its timing.");
export type TraceStage = z.infer<typeof TraceStage>;

export const VoiceMatch = z.object({
  score: P01("Share of the voice's measured traits the rewrite falls within tolerance of, 0 to 1 (1 = every trait matches)."),
  traits: z.array(z.object({
    trait: z.string().describe("Trait name, for example sentence_length_mean, sentence_length_sd, uses_em_dash, contractions_per_100_words, first_person_per_100_words, question_per_100_words, reading_grade."),
    target: z.union([z.number(), z.string(), z.boolean()]).describe("The writer's value, measured from their samples."),
    output: z.union([z.number(), z.string(), z.boolean()]).describe("The rewrite's value."),
    ok: z.boolean().describe("True when the rewrite is within tolerance of the writer."),
  })).describe("Trait-by-trait comparison."),
}).describe("How closely the rewrite matches the voice profile. Returned whenever voice_id is set.");

// ---------------------------------------------------------------- rewrite

export const RewriteRequest = z.object({
  text: z.string().min(1),
  voice_id: z.string().optional(),
  platform: z.enum(PLATFORMS).default("generic"),
  strength: z.enum(STRENGTHS).default("standard"),
  fidelity: z.enum(FIDELITY_MODES).default("strict"),
  preserve: z.array(z.string().min(1)).max(200).default([]),
  return_diff: z.boolean().default(false),
  async: z.boolean().default(true),
  webhook_url: z.url().optional(),
  include: z.array(z.enum(INCLUDES)).default([]),
});
export type RewriteRequest = z.infer<typeof RewriteRequest>;

const SignalSummary = z.object({
  ai_likelihood: P01("Combined AI likelihood, 0 (reads human) to 1 (reads AI), from our own detectors."),
  verdict: z.enum(VERDICTS).describe(`likely_human below ${VERDICT_BANDS.human_below}, likely_ai above ${VERDICT_BANDS.ai_above}, mixed in between.`),
  confidence: z.enum(CONFIDENCE).describe("low, medium or high, driven by length."),
  detectors: DetectorScores,
  detail: Detection.optional().describe("The full detection: per-sentence scores with signal labels and reasons, structure patterns. Only with include=signals_detail."),
}).describe("Detect scores for one text.");

export const RewriteSettings = z.object({
  platform: z.enum(PLATFORMS).describe("Platform conventions applied."),
  strength: z.enum(STRENGTHS).describe("light = wording only; standard = rewritten from the facts with a new plan; deep = like standard with more rewrites per piece."),
  fidelity: z.enum(FIDELITY_MODES).describe("strict = a changed fact fails the job; standard = returned with warnings."),
  voice_id: z.string().nullable().describe("Voice profile used, or null for the neutral house voice."),
  preserve: z.number().int().nonnegative().describe("How many preserve strings were protected."),
  include: z.array(z.enum(INCLUDES)).describe("Extras requested with include."),
}).describe("The settings this rewrite ran with: your request with defaults filled in.");

export const RewriteSummary = z.object({
  ai_likelihood_before: P01("Combined AI likelihood of your text."),
  ai_likelihood_after: P01("Combined AI likelihood of the rewrite. Null when there is no rewrite (strict fidelity failure).").nullable(),
  verdict_before: z.enum(VERDICTS).describe("Verdict band for your text."),
  verdict_after: z.enum(VERDICTS).nullable().describe("Verdict band for the rewrite."),
  fidelity_status: z.enum(["pass", "warn", "fail"]).describe("Same as fidelity.status."),
  facts_checked: z.number().int().nonnegative().describe("Protected facts found in your text and checked in the rewrite."),
  facts_kept: z.number().int().nonnegative().describe("Protected facts that survived unchanged."),
  facts_changed: z.number().int().nonnegative().describe("Entries in fidelity.changed_facts (changed, dropped or added facts and confirmed meaning changes)."),
  voice_match: P01("voice_match.score, or null without a voice.").nullable(),
  structure_status: z.enum(["strong", "weak", "not_replanned"]).nullable().describe("Same as structure.status; null when there is no rewrite."),
  words_in: z.number().int().nonnegative().describe("Words in your text."),
  words_out: z.number().int().nonnegative().describe("Words in the rewrite."),
  words_billed: z.number().int().nonnegative().describe("Words drawn from your allowance (same as usage.words_billed)."),
  duration_ms: z.number().int().nonnegative().describe("Processing time, milliseconds (excludes time queued)."),
}).describe("The headline numbers in one flat object, for agents and dashboards. Every value also appears in the detailed fields.");
export type RewriteSummary = z.infer<typeof RewriteSummary>;

export const Rewrite = z.object({
  id: z.string().describe("Rewrite id, rw_…"),
  object: z.literal("rewrite"),
  model: z.string().describe("Rewrite pipeline version. Ends in -test for test keys (deterministic clean-up and simulated scores, no models)."),
  duration_ms: z.number().int().nonnegative().describe("Processing time, milliseconds (excludes time queued)."),
  text: z.string().nullable().describe("The rewritten text (Markdown headings kept where the platform allows them). Null when strict fidelity failed."),
  posts: z.array(z.string()).optional().describe("platform=thread only: the rewrite split into posts at lines containing only ---."),
  settings: RewriteSettings,
  summary: RewriteSummary,
  fidelity: Fidelity,
  signals: z.object({
    source: SignalSummary.describe("Scores for your text (before)."),
    output: SignalSummary.nullable().describe("Scores for the rewrite (after). Null when strict fidelity failed."),
  }).describe("Detect scores before and after, from the same detectors as POST /detect. Our own detectors; other tools (GPTZero, Turnitin) can disagree."),
  usage: z.object({
    words_in: z.number().int().describe("Words in your text."),
    words_out: z.number().int().describe("Words in the rewrite (0 on a strict failure)."),
    words_billed: z.number().int().describe("Words drawn from your allowance: the input words. 0 for test keys and failed jobs."),
  }).describe("Word counts and billing for this rewrite."),
  diff: z.array(DiffOp).optional().describe("Word-level diff from your text to the rewrite. Only with return_diff=true or include=diff."),
  voice_match: VoiceMatch.optional(),
  trace: z.array(TraceStage).optional().describe("Stage-by-stage timeline with timings and counts. Only with include=trace."),
  /** How far the rewrite moved from the draft's plan (paraphrase detectors look for the plan). Advisory only. */
  structure: z.object({
    status: z.enum(["strong", "weak", "not_replanned"]).describe("strong = rewritten from the facts with a new plan; weak = rewritten, but much of the draft's sentence order or a templated format survived; not_replanned = the draft's plan was kept (light strength, test keys, or the replan could not cover every fact)."),
    same_place: P01("Share of the draft's sentences still in their original position, 0 to 1 (lower is better; strong needs 0.15 or less)."),
    note: z.string().optional().describe("Plain-language advice when status is not strong."),
  }).optional().describe("How far the rewrite moved from the draft's plan, which paraphrase checks look for. Advisory: it never fails a job."),
}).describe("A finished rewrite: the text, the fact check, before/after scores, voice match and billing.");
export type Rewrite = z.infer<typeof Rewrite>;

// ---------------------------------------------------------------- detect

export const DetectRequest = z.object({
  text: z.string().min(1),
  granularity: z.enum(["document", "sentence"]).default("sentence"),
  explain: z.boolean().default(true),
  calibrate_to: z.string().optional(),
  async: z.boolean().default(false),
  webhook_url: z.url().optional(),
});
export type DetectRequest = z.infer<typeof DetectRequest>;

// ---------------------------------------------------------------- voices

const per100 = (mark: string) => z.number().describe(`${mark} per 100 words.`);
export const PunctuationRates = z.object({
  period: per100("Periods"), comma: per100("Commas"), colon: per100("Colons"), question: per100("Question marks"), exclamation: per100("Exclamation marks"),
  parenthesis: per100("Opening parentheses"), em_dash: per100("Dashes used inside sentences"), semicolon: per100("Semicolons"), ellipsis: per100("Ellipses"),
}).describe("Punctuation marks per 100 words, by mark.");
export const VoiceTraits = z.object({
  sentence_length_mean: z.number().describe("Average sentence length, words."),
  sentence_length_sd: z.number().describe("Spread (standard deviation) of sentence length, words. People vary more than models."),
  sentence_length_hist: z.array(z.object({ bucket: z.string().describe("Sentence length range in words, e.g. 6-10."), share: z.number().describe("Share of sentences in this range, 0 to 1.") })).describe("Sentence length histogram."),
  paragraph_sentences_mean: z.number().describe("Average sentences per paragraph."),
  punctuation_per_100_words: PunctuationRates,
  uses_em_dash: z.boolean().describe("True when the writer uses dashes inside sentences."),
  numbered_steps: z.boolean().describe("True when the writer uses numbered steps."),
  contractions_per_100_words: z.number().describe("Contractions (don't, it's) per 100 words."),
  first_person_per_100_words: z.number().describe("First-person words (I, me, my, we, our) per 100 words."),
  reading_grade: z.number().describe("Reading grade level (US school grade)."),
  opens_with: z.string().describe("How pieces usually open: a question, a number or fact, a first-person statement, an instruction or a claim."),
  endings: z.string().describe("How pieces usually end: question, caveat, status_update, call_to_action or statement."),
  reveals_with: z.string().describe("How the writer sets up a point: a colon, a question or plain statements."),
  distinctive_words: z.array(z.string()).describe("Words this writer uses often (common words excluded)."),
}).describe("Writing habits measured from the samples.");
export type VoiceTraits = z.infer<typeof VoiceTraits>;

export const VoiceCreateRequest = z.object({
  name: z.string().min(1).max(120),
  samples: z.array(z.string().min(1)).min(LIMITS.voice_min_samples).max(LIMITS.voice_max_samples)
    .describe(`${LIMITS.voice_min_samples} to ${LIMITS.voice_max_samples} pieces by the same writer, at least ${LIMITS.voice_min_words.toLocaleString("en-US")} and at most ${LIMITS.max_words.toLocaleString("en-US")} words in total. Up to ${LIMITS.voice_max_samples} samples; past that, a profile tends to fit what you wrote about rather than how you write. Vary topics and formats rather than adding more of the same.`),
  platforms: z.array(z.enum(PLATFORMS)).default([]),
});
export type VoiceCreateRequest = z.infer<typeof VoiceCreateRequest>;

export const Voice = z.object({
  id: z.string().describe("Voice id, voice_…"),
  object: z.literal("voice"),
  name: z.string().describe("Your label."),
  created: z.number().int().describe("Created, Unix seconds."),
  status: z.enum(["processing", "ready", "failed"]).describe("processing right after creation; ready when it can be used as voice_id or calibrate_to; failed with error."),
  samples: z.number().int().describe(`Number of samples it was built from (${LIMITS.voice_min_samples} to ${LIMITS.voice_max_samples}).`),
  words: z.number().int().describe("Total words in the samples."),
  platforms: z.array(z.enum(PLATFORMS)).default([]).describe("Where the samples were published, as you passed them."),
  traits: VoiceTraits.nullable().describe("Measured habits. Null while processing."),
  baseline: z.object({
    ai_likelihood_mean: P01("Average AI likelihood of the writer's own samples. calibrate_to uses it."),
    detectors: DetectorScores.optional(),
  }).nullable().describe("How Detect scores this writer's own samples. Null while processing."),
  style_card: z.object({
    summary: z.string().describe("A short description of the writer's style (style only, no facts)."),
    exemplars: z.array(z.string()).describe("Short example sentences in this voice, used to steer rewrites."),
  }).nullable().describe("Style summary used to steer rewrites. Null while processing."),
  /** Why profile building failed (status "failed" only). */
  error: z.string().optional().describe("Why building the profile failed (status failed only)."),
}).describe("A voice profile: measured habits, a style card and a detector baseline. Raw samples are deleted once it is built.");
export type Voice = z.infer<typeof Voice>;

// ---------------------------------------------------------------- jobs, events, webhooks

export const Job = z.object({
  id: z.string().describe("Job id, job_…"),
  object: z.literal("job"),
  type: z.enum(["rewrite", "detection", "voice"]).describe("What the job runs."),
  env: z.enum(["test", "live"]).optional().describe("test (sk_test_ key: simulated, never billed) or live."),
  status: z.enum(JOB_STATUS).describe("queued, running, succeeded (result holds the rewrite, detection or voice) or failed (error says why; nothing billed)."),
  created: z.number().int().describe("Created, Unix seconds."),
  completed: z.number().int().nullable().optional().describe("Finished, Unix seconds; null until then."),
  estimated_seconds: z.number().int().optional().describe("Rough processing time for this length and strength, seconds, once a worker is running. A GPU cold start can add minutes."),
  poll_url: z.string().describe("Path to GET for the job's state."),
  progress: z.object({
    stage: z.enum(PIPELINE_STAGES).nullable().describe("Current pipeline stage."),
    done: z.number().int().describe("Units done in this stage (for example rewrites written)."),
    total: z.number().int().describe("Units in this stage, 0 when not counted."),
  }).optional().describe("Live progress while running."),
  result: z.union([Rewrite, Detection, Voice]).optional().describe("The finished object (see Rewrite, Detection or Voice). Returned once, then deleted: the first response that includes it (or a 2xx webhook delivery) removes it; uncollected results go after 60 minutes."),
  result_expires: z.number().int().nullable().optional().describe("Unix seconds when an uncollected result is deleted (completed + 60 minutes). After that, or once collected, GET answers 410 result_expired."),
  error: z.lazy(() => ApiError.shape.error).optional().describe("Why the job failed, in the error format (code, message; changed_facts on fidelity_failed)."),
}).describe("An asynchronous job: its state and, once succeeded, its result.");
export type Job = z.infer<typeof Job>;

export const JobEvent = z.object({
  id: z.string().describe("Event id, evt_… (use as Last-Event-ID to resume the stream)."),
  job_id: z.string().describe("The job this event belongs to."),
  type: z.enum(["job.queued", "job.running", "job.stage", "job.succeeded", "job.failed"]).describe("Lifecycle event."),
  created: z.number().int().describe("Unix seconds."),
  stage: z.enum(PIPELINE_STAGES).nullable().optional().describe("Stage for job.stage events."),
  data: z.record(z.string(), z.unknown()).optional().describe("Stage progress: done, total and an optional note."),
}).describe("One server-sent event from GET /jobs/{id}/events. The stream ends with an event named job carrying the finished Job.");
export type JobEvent = z.infer<typeof JobEvent>;

export const WEBHOOK_EVENTS = ["job.succeeded", "job.failed", "voice.ready", "usage.threshold", "key.revoked"] as const;
export const WebhookEvent = z.object({
  id: z.string().describe("Event id, evt_… (also sent as the Webhook-Id header; use it to ignore duplicates)."),
  type: z.enum(WEBHOOK_EVENTS).describe("job.succeeded and job.failed carry the Job (with result or error); voice.ready carries the Voice; usage.threshold carries threshold_percent and used_percent; key.revoked carries key_id."),
  created: z.number().int().describe("Unix seconds."),
  data: z.record(z.string(), z.unknown()).describe("The Job, Voice or event details, by type."),
}).describe("A signed webhook delivery body.");

// ---------------------------------------------------------------- field reference (API docs and llms.txt render from this)

/** One documented response field. Names are dotted paths; `[]` marks the items of an array. */
export type FieldDoc = { name: string; type: string; desc: string; optional: boolean; enum?: string[] };
type JsonNode = {
  type?: string | string[]; description?: string; properties?: Record<string, JsonNode>; required?: string[]; items?: JsonNode;
  anyOf?: JsonNode[]; oneOf?: JsonNode[]; enum?: unknown[]; const?: unknown; additionalProperties?: JsonNode | boolean; $ref?: string; $defs?: Record<string, JsonNode>;
};

/**
 * Flattens a response schema into its documented fields, using the `.describe()` text on every field. The API reference
 * and llms.txt are generated from this, so a field the engine returns is a field the docs explain. Unions of objects
 * (Job.result) are not expanded; each member has its own table. `collapse` lists paths whose children are documented
 * elsewhere (for example a nested Detection).
 */
export function responseFields(schema: z.ZodType, opts: { prefix?: string; collapse?: string[] } = {}): FieldDoc[] {
  const root = z.toJSONSchema(schema, { io: "output", unrepresentable: "any" }) as JsonNode;
  const resolve = (n: JsonNode): JsonNode => (n.$ref?.startsWith("#/$defs/") ? root.$defs?.[n.$ref.slice(8)] ?? n : n);
  const unwrap = (n0: JsonNode): { node: JsonNode; nullable: boolean } => {
    const n = resolve(n0);
    const alts = n.anyOf ?? n.oneOf;
    if (alts) {
      const real = alts.filter((a) => a.type !== "null");
      if (real.length === 1 && real.length < alts.length) return { node: { ...resolve(real[0]), description: n.description ?? resolve(real[0]).description }, nullable: true };
    }
    if (Array.isArray(n.type) && n.type.includes("null")) return { node: { ...n, type: n.type.filter((t) => t !== "null")[0] }, nullable: true };
    return { node: n, nullable: false };
  };
  const typeOf = (n: JsonNode): string => {
    if (n.const !== undefined) return JSON.stringify(n.const);
    if (n.enum) return "enum";
    const alts = n.anyOf ?? n.oneOf;
    if (alts) return alts.every((a) => resolve(a).properties) ? "object" : [...new Set(alts.map((a) => typeOf(resolve(a))))].join(" | ");
    if (n.type === "array") return n.items ? (unwrap(n.items).node.properties ? "object[]" : typeOf(unwrap(n.items).node) + "[]") : "array";
    if (n.type === "object") return n.properties ? "object" : "map";
    return Array.isArray(n.type) ? n.type.join(" | ") : String(n.type ?? "any");
  };
  const out: FieldDoc[] = [];
  const walk = (node: JsonNode, prefix: string) => {
    for (const [key, raw] of Object.entries(node.properties ?? {})) {
      const { node: n, nullable } = unwrap(raw);
      const name = prefix + key;
      const desc = raw.description ?? n.description ?? (n.const !== undefined ? `Always ${JSON.stringify(n.const)}.` : "");
      out.push({ name, type: typeOf(n) + (nullable ? " | null" : ""), desc, optional: !(node.required ?? []).includes(key), ...(n.enum ? { enum: n.enum.map(String) } : {}) });
      if (opts.collapse?.includes(name)) continue;
      if (n.properties) walk(n, name + ".");
      else if (n.type === "array" && n.items && unwrap(n.items).node.properties) walk(unwrap(n.items).node, name + "[].");
    }
  };
  walk(resolve(root), opts.prefix ?? "");
  return out;
}

// ---------------------------------------------------------------- usage

export const UsageQuery = z.object({
  start: z.iso.date(),
  end: z.iso.date(),
  group_by: z.enum(["day", "endpoint", "key"]).default("day"),
  key_id: z.string().optional(),
});
export const Usage = z.object({
  object: z.literal("list"),
  /** words: words processed; allowance_words: what they drew from the allowance (Detect counts 1 per 5). */
  data: z.array(z.object({ bucket: z.string(), requests: z.number().int(), words: z.number().int(), allowance_words: z.number().int() })),
  balance: z.object({ plan_words_remaining: z.number().int(), overage_words: z.number().int(), overage_usd: z.number() }),
});

// ---------------------------------------------------------------- errors

export const ERROR_CODES = {
  invalid_request: 400, text_too_short: 400, invalid_api_key: 401, insufficient_words: 402,
  permission_denied: 403, not_found: 404, idempotency_conflict: 409, result_expired: 410, text_too_long: 413, fidelity_failed: 422, quality_failed: 422, platform_constraint: 422,
  rate_limited: 429, internal_error: 500, overloaded: 503, capacity_unavailable: 503, billing_unavailable: 503,
} as const;
/** Error type groups, as documented: what kind of fix the caller needs. */
export const ERROR_TYPES: Record<keyof typeof ERROR_CODES, string> = {
  invalid_request: "invalid_request_error", text_too_short: "invalid_request_error", text_too_long: "invalid_request_error",
  invalid_api_key: "authentication_error", permission_denied: "permission_error", insufficient_words: "billing_error", result_expired: "invalid_request_error",
  not_found: "invalid_request_error", idempotency_conflict: "invalid_request_error", fidelity_failed: "fidelity_error", quality_failed: "quality_error",
  platform_constraint: "fidelity_error", rate_limited: "rate_limit_error", internal_error: "api_error", overloaded: "api_error", capacity_unavailable: "api_error", billing_unavailable: "billing_error",
};
export type ErrorCode = keyof typeof ERROR_CODES;

export const ApiError = z.object({
  error: z.object({
    type: z.string().describe("Error group: invalid_request_error, authentication_error, permission_error, billing_error, fidelity_error, rate_limit_error or api_error."),
    code: z.string().describe("Specific code, for example fidelity_failed, insufficient_words, rate_limited, result_expired."),
    message: z.string().describe("Plain-language explanation."),
    param: z.string().optional().describe("The request field at fault, when there is one."),
    request_id: z.string().describe("Request or job id to quote to support."),
    doc_url: z.string().optional().describe("Docs link for this code."),
    changed_facts: z.array(ChangedFact).optional().describe("fidelity_failed only: the facts that changed."),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

// ---------------------------------------------------------------- plans, words and overage (mirrors web/src/lib/plans.ts)

/**
 * Words are the unit. A rewrite uses 1 word of allowance per input word; Detect uses 1 word per 5 words scanned
 * (0.2); voice profiles are not billed. (Named CREDIT for backward compatibility: one credit = one allowance word.)
 */
export const CREDIT = { rewrite: 1, detect: 0.2 } as const;
export const WORD_RATE = CREDIT;
/** Launch pricing: API plans, monthly or annual (10 months' price for 12). No free plan and no top-ups; the only free use is the web app's one-rewrite free try (APP_TRIAL). */
export const PLAN_IDS = ["api-basic", "api-pro", "api-ultra"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
/** A workspace without a subscription has plan "none": test keys work, live requests answer 402. */
export const WORKSPACE_PLANS = ["none", ...PLAN_IDS] as const;
export type WorkspacePlan = (typeof WORKSPACE_PLANS)[number];
export const BILLING_PERIODS = ["monthly", "annual"] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];
export const MONTHS_PAID_ANNUAL = 10;

export type PlanSpec = {
  name: string;
  /** Monthly word allowance (annual plans also reset monthly). */
  words: number;
  usd_monthly: number;
  rpm: number; concurrent: number; words_per_min: number; jobs_in_flight: number;
  /** Live voice profiles; 1_000_000 means unlimited. */
  voices: number;
  /** strength "deep" allowed. */
  deep: boolean;
  /** Detect `calibrate_to` allowed. */
  calibrate: boolean;
  /** Job queue priority, lower runs first. */
  priority: number;
};
export const UNLIMITED = 1_000_000;
export const PLANS: Record<WorkspacePlan | "test", PlanSpec> = {
  none: { name: "No plan", words: 0, usd_monthly: 0, rpm: 60, concurrent: 2, words_per_min: 20_000, jobs_in_flight: 5, voices: 0, deep: false, calibrate: false, priority: 3 },
  "api-basic": { name: "Basic API", words: 200_000, usd_monthly: 89, rpm: 60, concurrent: 5, words_per_min: 150_000, jobs_in_flight: 50, voices: 3, deep: false, calibrate: false, priority: 2 },
  "api-pro": { name: "Pro API", words: 600_000, usd_monthly: 189, rpm: 180, concurrent: 20, words_per_min: 600_000, jobs_in_flight: 500, voices: 15, deep: true, calibrate: true, priority: 1 },
  "api-ultra": { name: "Ultra API", words: 1_000_000, usd_monthly: 389, rpm: 600, concurrent: 50, words_per_min: 2_000_000, jobs_in_flight: 5000, voices: UNLIMITED, deep: true, calibrate: true, priority: 0 },
  /** Test keys: simulated results for integration testing, never billed. Not a free product. */
  test: { name: "Test mode", words: 0, usd_monthly: 0, rpm: 60, concurrent: 5, words_per_min: 50_000, jobs_in_flight: 20, voices: UNLIMITED, deep: true, calibrate: true, priority: 3 },
};
export const isPlanId = (v: unknown): v is PlanId => typeof v === "string" && (PLAN_IDS as readonly string[]).includes(v);
export const isBillingPeriod = (v: unknown): v is BillingPeriod => v === "monthly" || v === "annual";
/** USD charged per billing period: the monthly price, or 10 months' price for an annual plan. */
export const planPriceUsd = (plan: PlanId, billing: BillingPeriod) => PLANS[plan].usd_monthly * (billing === "annual" ? MONTHS_PAID_ANNUAL : 1);

/**
 * Pay as you go: opt-in (off by default), with a monthly spend cap the customer picks. $0.55 per started 1,000 words,
 * counted per request, billed monthly in arrears. With it off, or when the next request would pass the cap, the
 * request is refused with 402 insufficient_words before any work.
 */
export const OVERAGE = { usd_per_1k: 0.55, cents_per_1k: 55, cap_options_usd: [50, 100, 250, 500, 1000], default_cap_usd: 100 } as const;
export type OverageCapUsd = (typeof OVERAGE.cap_options_usd)[number];
export const OverageCap = z.union([z.literal(50), z.literal(100), z.literal(250), z.literal(500), z.literal(1000)]);
/** Overage charge for one request's words beyond the allowance, in cents (per started 1,000 words). */
export const overageCents = (wordsOver: number) => (wordsOver <= 0 ? 0 : Math.ceil(wordsOver / 1000) * OVERAGE.cents_per_1k);
export const creditsFor = (kind: "rewrite" | "detect", words: number) => Math.ceil(words * CREDIT[kind]);
export const allowanceWordsFor = creditsFor;

// ---------------------------------------------------------------- web app plans (mirrors web/src/lib/plans.ts appPlans)

/**
 * The web app (the GUI editor at /app) is a second product with its own plans, allowance, overage and Stripe
 * subscription. A workspace holds an API plan (`plan`), a web app plan (`app_plan`), or both; each has its own monthly
 * allowance (credit_ledger bucket 'plan' vs 'app'), its own pay-as-you-go setting and its own allowance period.
 * Words are counted the same way (CREDIT). Voice profiles are shared by the workspace: the limit is the higher of the
 * two plans' limits.
 */
export const APP_PLAN_IDS = ["app-basic", "app-pro", "app-ultra", "app-unlimited"] as const;
export type AppPlanId = (typeof APP_PLAN_IDS)[number];
export const WORKSPACE_APP_PLANS = ["none", ...APP_PLAN_IDS] as const;
export type WorkspaceAppPlan = (typeof WORKSPACE_APP_PLANS)[number];

/**
 * Unlimited is unlimited within fair use. The plan grants `words` a month like any other allowance; past it nothing is
 * charged and rewrites keep running at the lowest queue priority (soft cap). At `pause_multiple` × `words` in one month
 * requests pause with 402 until the reset, and support can lift it. Disclosed on the pricing page and in the web app.
 * Owner decision: these numbers (150,000 = 5× Ultra; pause at 300,000).
 */
export const APP_FAIR_USE = { words: 150_000, pause_multiple: 2 } as const;
/** How far below zero an Unlimited allowance may go before requests pause (see APP_FAIR_USE). */
export const appFairUseOverdraft = () => APP_FAIR_USE.words * (APP_FAIR_USE.pause_multiple - 1);

export type AppPlanSpec = PlanSpec & { unlimited: boolean };
/** rpm/concurrent/words_per_min apply to the signed-in GUI's writes (one person, so modest). */
export const APP_PLANS: Record<WorkspaceAppPlan, AppPlanSpec> = {
  none: { name: "No web app plan", words: 0, usd_monthly: 0, rpm: 30, concurrent: 2, words_per_min: 30_000, jobs_in_flight: 3, voices: 0, deep: false, calibrate: false, priority: 3, unlimited: false },
  "app-basic": { name: "Basic", words: 5_000, usd_monthly: 8.99, rpm: 30, concurrent: 2, words_per_min: 30_000, jobs_in_flight: 3, voices: 1, deep: false, calibrate: false, priority: 2, unlimited: false },
  "app-pro": { name: "Pro", words: 15_000, usd_monthly: 18.99, rpm: 30, concurrent: 3, words_per_min: 50_000, jobs_in_flight: 5, voices: 3, deep: true, calibrate: false, priority: 2, unlimited: false },
  "app-ultra": { name: "Ultra", words: 30_000, usd_monthly: 38.99, rpm: 60, concurrent: 4, words_per_min: 80_000, jobs_in_flight: 8, voices: 10, deep: true, calibrate: false, priority: 1, unlimited: false },
  "app-unlimited": { name: "Unlimited", words: APP_FAIR_USE.words, usd_monthly: 78.99, rpm: 60, concurrent: 5, words_per_min: 120_000, jobs_in_flight: 10, voices: UNLIMITED, deep: true, calibrate: false, priority: 0, unlimited: true },
};
export const isAppPlanId = (v: unknown): v is AppPlanId => typeof v === "string" && (APP_PLAN_IDS as readonly string[]).includes(v);
/** Every plan Stripe Checkout can sell: API plans and web app plans. */
export const CHECKOUT_PLAN_IDS = [...PLAN_IDS, ...APP_PLAN_IDS] as const;
export type CheckoutPlanId = (typeof CHECKOUT_PLAN_IDS)[number];
export const planSpec = (plan: CheckoutPlanId): PlanSpec => (isAppPlanId(plan) ? APP_PLANS[plan] : PLANS[plan]);
export const checkoutPriceUsd = (plan: CheckoutPlanId, billing: BillingPeriod) => Math.round(planSpec(plan).usd_monthly * (billing === "annual" ? MONTHS_PAID_ANNUAL : 1) * 100) / 100;

/**
 * Web app pay as you go: same rules as the API's (opt-in, off by default, monthly cap, billed in arrears per started
 * 1,000 words per request) at the app rate. Not offered on Unlimited.
 */
export const APP_OVERAGE = { usd_per_1k: 1.5, cents_per_1k: 150, cap_options_usd: [10, 20, 50, 100], default_cap_usd: 20 } as const;
export const AppOverageCap = z.union([z.literal(10), z.literal(20), z.literal(50), z.literal(100)]);
export const appOverageCents = (wordsOver: number) => (wordsOver <= 0 ? 0 : Math.ceil(wordsOver / 1000) * APP_OVERAGE.cents_per_1k);
/** Voice profiles a workspace may keep: the higher of its API plan's and its web app plan's limits. */
export const voiceAllowance = (plan: WorkspacePlan, appPlan: WorkspaceAppPlan) => Math.max(PLANS[plan].voices, APP_PLANS[appPlan].voices);

/**
 * The free try (web app only): ONE rewrite of up to `words` input words per account, lifetime (not monthly). Granted to
 * accounts that signed in with Google or Microsoft (Supabase providers `google` / `azure`), once per normalized email
 * address ever (a hashed record outlives account deletion). Same features as Basic minus voices: light or standard
 * strength, platform presets, the fact check and before/after AI-detector scores. No Deep, no voice profiles, no
 * Detect-only checks, never through API keys or the dashboard. Billed through the same reserve/settle path as a plan, so a
 * fidelity-failed rewrite is not charged and leaves the try unused. It ends once a rewrite is charged, or when the account
 * buys any plan (API or web app).
 */
export const APP_TRIAL = { words: 300, providers: ["google", "azure"] } as const;
/**
 * available   = granted and unused: the next rewrite of up to `words_left` words is free
 * used        = one free rewrite was charged
 * ended       = granted, then the account bought a plan before using it
 * needs_oauth = the account only signed in with an email link (sign in with Google or Microsoft to get it)
 * email_used  = this email address already had its free try (on this or a deleted account)
 * not_offered = the account has (or had) a paid plan
 */
export const TRIAL_STATUS = ["available", "used", "ended", "needs_oauth", "email_used", "not_offered"] as const;
export type TrialStatus = (typeof TRIAL_STATUS)[number];
export const AppTrial = z.object({
  status: z.enum(TRIAL_STATUS),
  /** True while the free rewrite can be used (status "available"). */
  eligible: z.boolean(),
  /** The free try's size (APP_TRIAL.words). */
  words: z.number().int(),
  /** Words the free rewrite may still use: `words` while available (less while it runs), else 0. */
  words_left: z.number().int(),
  /** Unix seconds when the free rewrite was charged, or null. */
  used_at: z.number().int().nullable(),
});
export type AppTrial = z.infer<typeof AppTrial>;

// ---------------------------------------------------------------- dashboard (Supabase-authenticated) shapes

export const KEY_SCOPES = ["rewrite", "detect", "voices", "usage"] as const;
export const ApiKey = z.object({
  id: z.string(), object: z.literal("api_key"), name: z.string(), env: z.enum(["test", "live"]), prefix: z.string(),
  scopes: z.array(z.enum(KEY_SCOPES)), created: z.number().int(), last_used: z.number().int().nullable(), revoked: z.number().int().nullable(),
  /** Only present in the create response. */
  secret: z.string().optional(),
});
export const ApiKeyCreate = z.object({ name: z.string().min(1).max(80), env: z.enum(["test", "live"]).default("test"), scopes: z.array(z.enum(KEY_SCOPES)).min(1).default([...KEY_SCOPES]) });
/** Request logs keep metadata only: never request or response bodies. */
export const RequestLog = z.object({
  id: z.string(), created: z.number().int(), method: z.string(), path: z.string(), endpoint: z.string(), status: z.number().int(),
  env: z.enum(["test", "live"]), key_id: z.string().nullable(), words_billed: z.number().int(), duration_ms: z.number().int(), job_id: z.string().nullable(),
  error_code: z.string().nullable(),
  /** For async requests (202): how the job ended, and how long it took end to end. */
  job_status: z.enum(JOB_STATUS).nullable().optional(), job_duration_ms: z.number().int().nullable().optional(),
});
export const WebhookEndpoint = z.object({ id: z.string(), object: z.literal("webhook_endpoint"), url: z.url(), events: z.array(z.enum(WEBHOOK_EVENTS)), enabled: z.boolean(), created: z.number().int() });
export const WebhookEndpointCreate = z.object({ url: z.url(), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).default(["job.succeeded", "job.failed"]) });
/** Pay-as-you-go state for the current allowance period. */
export const OverageState = z.object({
  enabled: z.boolean(),
  cap_usd: OverageCap,
  rate_per_1k: z.number(),
  /** Words billed as overage this period (after rounding nothing; the charge rounds up per request). */
  words_over: z.number().int(),
  /** Charged plus reserved for running jobs, this period, in USD. Billed after the period closes. */
  accrued_usd: z.number(),
  period_start: z.number().int(),
});
export const Workspace = z.object({
  id: z.string(), object: z.literal("workspace"), name: z.string(),
  plan: z.enum(WORKSPACE_PLANS), billing: z.enum(BILLING_PERIODS).nullable(),
  /** Always true: requests stop with 402 at the allowance (or at the overage cap). */
  hard_limit: z.literal(true), webhook_secret: z.string().optional(), alert_thresholds: z.array(z.number().int()), plan_renews: z.number().int(),
  balance: z.object({ plan_words: z.number().int(), plan_words_total: z.number().int(), plan_words_used: z.number().int() }),
  overage: OverageState,
  limits: z.object({ rpm: z.number().int(), concurrent: z.number().int(), words_per_min: z.number().int(), jobs_in_flight: z.number().int(), voices: z.number().int(), deep: z.boolean(), calibrate: z.boolean() }),
  /** The workspace's web app plan ("none" without one); its allowance is on GET /app/v1/account. */
  app_plan: z.enum(WORKSPACE_APP_PLANS).optional(),
  /** The web app free try (APP_TRIAL), so the sign-in landing can open the editor. Absent from older engines. */
  trial: AppTrial.optional(),
});
/** kind "plan" sells an API plan or a web app plan; a workspace can hold one subscription of each. */
export const BillingCheckout = z.object({ kind: z.literal("plan"), plan: z.enum(CHECKOUT_PLAN_IDS), billing: z.enum(BILLING_PERIODS).default("annual") });
export type BillingCheckout = z.infer<typeof BillingCheckout>;
export const PlanOffer = z.object({ plan: z.enum(CHECKOUT_PLAN_IDS), billing: z.enum(BILLING_PERIODS), name: z.string(), words: z.number().int(), usd: z.number(), usd_per_month: z.number(), product: z.enum(["api", "app"]).optional() });
export const BillingStatus = z.object({
  object: z.literal("billing"), enabled: z.boolean(), plan: z.enum(WORKSPACE_PLANS), billing: z.enum(BILLING_PERIODS).nullable(), subscribed: z.boolean(),
  /** Plan × billing period combinations that have a Stripe price configured (empty while billing is off). API and web app. */
  plans_available: z.array(PlanOffer),
  overage: z.object({ rate_per_1k: z.number(), cap_options_usd: z.array(z.number().int()), default_cap_usd: z.number().int() }),
  /** The web app subscription, separate from the API one. */
  app: z.object({
    plan: z.enum(WORKSPACE_APP_PLANS), billing: z.enum(BILLING_PERIODS).nullable(), subscribed: z.boolean(),
    overage: z.object({ rate_per_1k: z.number(), cap_options_usd: z.array(z.number().int()), default_cap_usd: z.number().int() }),
    fair_use_words: z.number().int(),
  }).optional(),
});
export type BillingStatus = z.infer<typeof BillingStatus>;

// ---------------------------------------------------------------- web app (Supabase session, /app/v1) shapes

/** GET /app/v1/account: the web app plan, this period's allowance and pay as you go. Numbers only, never text. */
export const AppAccount = z.object({
  object: z.literal("app_account"),
  plan: z.enum(WORKSPACE_APP_PLANS), name: z.string(), billing: z.enum(BILLING_PERIODS).nullable(), subscribed: z.boolean(),
  status: z.string().nullable(),
  /** Unix seconds: the next allowance reset (monthly, annual plans too) and the start of this period. */
  renews: z.number().int(), period_start: z.number().int(),
  allowance: z.object({
    /** Words granted this period (an upgrade adds the difference). For Unlimited: the fair-use ceiling. */
    total: z.number().int(), used: z.number().int(), left: z.number().int(), unlimited: z.boolean(),
  }),
  /** Unlimited only: past `words` jobs run at the lowest priority; at `pause_at` they pause until the reset. */
  fair_use: z.object({ words: z.number().int(), pause_at: z.number().int(), over: z.boolean(), paused: z.boolean() }).nullable(),
  overage: z.object({
    available: z.boolean(), enabled: z.boolean(), cap_usd: z.number().int(), cap_options_usd: z.array(z.number().int()), rate_per_1k: z.number(),
    words_over: z.number().int(), accrued_usd: z.number(),
  }),
  limits: z.object({ voices: z.number().int(), voices_used: z.number().int(), deep: z.boolean(), queue_priority: z.number().int() }),
  /** The workspace's API plan, so the app can link to the API console. */
  api_plan: z.enum(WORKSPACE_PLANS),
  billing_enabled: z.boolean(),
  /** The free try (APP_TRIAL): one rewrite of up to 300 words without a plan. Absent from older engines. */
  trial: AppTrial.optional(),
});
export type AppAccount = z.infer<typeof AppAccount>;
export const AppAccountUpdate = z.object({ overage: z.object({ enabled: z.boolean().optional(), cap_usd: AppOverageCap.optional() }) });
/** One web app run, metadata only (never a title, a snippet or any text). */
export const AppActivity = z.object({
  id: z.string(), created: z.number().int(), kind: z.enum(["rewrite", "detect", "voice"]), platform: z.enum(PLATFORMS).nullable(),
  /** Allowance words this run used (Detect counts 1 per 5 scanned; failed runs 0). */
  words_used: z.number().int(), words: z.number().int(),
  status: z.enum(["queued", "running", "succeeded", "failed", "rejected"]), error_code: z.string().nullable(), duration_ms: z.number().int().nullable(),
});
export type AppActivity = z.infer<typeof AppActivity>;
/** GET /app/v1/usage: this allowance period, per day. */
export const AppUsage = z.object({
  object: z.literal("app_usage"), period_start: z.string(), period_end: z.string(),
  data: z.array(z.object({ date: z.string(), rewrite_words: z.number().int(), detect_words: z.number().int(), allowance_words: z.number().int(), runs: z.number().int() })),
  totals: z.object({ rewrite_words: z.number().int(), detect_words: z.number().int(), detect_scanned: z.number().int(), allowance_words: z.number().int(), runs: z.number().int(), failed: z.number().int() }),
});
export type AppUsage = z.infer<typeof AppUsage>;
export const WorkspaceUpdate = z.object({
  name: z.string().min(1).max(80).optional(), hard_limit: z.literal(true).optional(), alert_thresholds: z.array(z.number().int().min(1).max(100)).max(5).optional(),
  overage: z.object({ enabled: z.boolean().optional(), cap_usd: OverageCap.optional() }).optional(),
});

// ---------------------------------------------------------------- helpers shared by engine and web

export const countWords = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;

export function confidenceFor(words: number): (typeof CONFIDENCE)[number] {
  return words >= CONFIDENCE_BANDS.high_from ? "high" : words >= CONFIDENCE_BANDS.medium_from ? "medium" : "low";
}

export function verdictFor(p: number): (typeof VERDICTS)[number] {
  return p < VERDICT_BANDS.human_below ? "likely_human" : p > VERDICT_BANDS.ai_above ? "likely_ai" : "mixed";
}

/**
 * Rough processing time once a GPU worker is running, shown in the 202 response and the dashboard. Calibrated to the
 * first real RTX 5090 run (deploy/VAST-TEST-RESULTS-2026-10-06.md: 322 words, standard, 107 s); a cold start adds
 * minutes. Light has no GPU rewriting (Luna edit, fact checks, scores); deep writes more rewrites per piece.
 * Re-fit when more jobs are measured.
 */
export function estimateSeconds(words: number, strength: (typeof STRENGTHS)[number]): number {
  const pieces = Math.ceil(words / 150);
  const [base, perPiece] = strength === "light" ? [15, 4] : strength === "standard" ? [40, 22] : [50, 33];
  return Math.max(10, Math.round(base + pieces * perPiece));
}
