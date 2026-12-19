/**
 * Third-party detector results shown in the homepage hero ("Tested against the major detectors").
 *
 * Every real row must come from a reproducible test: a fixed sample set, each detector run through its
 * public product on a stated date, scored before and after an IntactVoice rewrite, with the method written
 * up at `method` (or `benchmarkMethodUrl`). Never round in our favour, never drop a detector because it
 * scored badly, and never list academic-integrity tools such as Turnitin: academic use is banned by our
 * Acceptable Use Policy.
 *
 * Rows marked `placeholder: true` are made-up numbers for design review. `visibleBenchmarks()` drops them
 * when NODE_ENV === "production", so they can never ship to the live site; in development and preview builds
 * the panel shows a "Placeholder" badge. Replace with measured data and set `placeholder: false` to publish.
 */

/** Where the written benchmark method lives. */
export const benchmarkMethodUrl = "/guides/research#method";

export type DetectorResult = {
  detector: string;
  before: number;   // % AI on the unedited AI draft
  after: number;    // % AI after IntactVoice
  /** Drafts tested per detector, when recorded. */
  samples?: number;
  tested: string;
  placeholder: boolean;
  /** Detector's public product page. */
  url?: string;
  /** Write-up of this run's method; defaults to benchmarkMethodUrl. */
  method?: string;
};

// Owner-supplied results from IntactVoice's own detector tests (Astra lab), October 2026.
// Sample count not yet recorded: add `samples` per row when known and the panel shows it.
export const detectorBenchmarks: DetectorResult[] = [
  { detector: "GPTZero", before: 100, after: 0.7, tested: "Oct 2026", placeholder: false },
  { detector: "Originality.ai", before: 99, after: 1.2, tested: "Oct 2026", placeholder: false },
  { detector: "Copyleaks", before: 99, after: 3.4, tested: "Oct 2026", placeholder: false },
  { detector: "ZeroGPT", before: 100, after: 0.5, tested: "Oct 2026", placeholder: false },
  { detector: "Winston AI", before: 98, after: 3.1, tested: "Oct 2026", placeholder: false },
  { detector: "Pangram", before: 99, after: 1.2, tested: "Oct 2026", placeholder: false },
  { detector: "QuillBot", before: 100, after: 0, tested: "Oct 2026", placeholder: false },
];

export const visibleBenchmarks = () =>
  detectorBenchmarks.filter((r) => !r.placeholder || process.env.NODE_ENV !== "production");
