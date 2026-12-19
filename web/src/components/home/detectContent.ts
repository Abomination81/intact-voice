/** Example document for Detect visuals. Scores are illustrative; prevalence figures are real (see `structure`). */
export type ScoredSentence = { text: string; score: number; calibrated: number; signal?: string; why?: string };

export const detectDoc: ScoredSentence[] = [
  { text: "In today's fast-paced business landscape, onboarding has never been more important.", score: 0.96, calibrated: 0.93, signal: "Stock opener", why: "A scene-setter that could open any post on any topic. Says nothing the reader can use." },
  { text: "In this post, we'll explore three strategies to help your team get new hires productive faster.", score: 0.92, calibrated: 0.88, why: "No sentence pattern named here, but the detectors still score it high. At document level it shows up in structure[] as an announced thesis: seen in 93% of AI posts, 51% of human ones." },
  { text: "First, set up accounts before day one so nobody spends a morning waiting on IT.", score: 0.41, calibrated: 0.12, why: "Concrete, specific and in a normal human range. Nothing here needs fixing." },
  { text: "Second, pair every new hire with a buddy for their first two weeks.", score: 0.47, calibrated: 0.16 },
  { text: "Third, write down the ten questions everyone asks, and answer them once.", score: 0.38, calibrated: 0.09 },
  { text: "By implementing these strategies, you can create an onboarding experience that drives engagement and retention.", score: 0.89, calibrated: 0.84, signal: "Uniform rhythm", why: "Abstract nouns, no specifics, and the same length and shape as its neighbours." },
  { text: "In conclusion, great onboarding isn't just a process, it's an investment in your people.", score: 0.97, calibrated: 0.95, signal: "Not X, it's Y", why: "Negate-then-reframe construction, several times more common in AI text. At document level the ending also counts as a restated close: 77% of AI posts close this way; 12% of human ones." },
];

export const heat = (v: number) => (v >= 0.7 ? "#C2410C" : v >= 0.5 ? "#D97706" : "#0A7A50");
export const heatBg = (v: number, a = 1) =>
  v >= 0.7 ? `rgba(194,65,12,${(0.1 + (v - 0.7) * 0.5) * a})` : v >= 0.5 ? `rgba(245,165,36,${0.14 * a})` : `rgba(10,122,80,${0.08 * a})`;

/** Share of posts showing each pattern, AI vs human. Source: Sitefire / SlopShape v3 (arXiv 2609.15369). */
export const structure = [
  { label: "Thesis announced up front", ai: 93, human: 51, present: true },
  { label: "Summary section", ai: 88, human: 27, present: true },
  { label: "Close restates the thesis", ai: 77, human: 12, present: true },
  { label: "Old-vs-new framing", ai: 76, human: 26, present: false },
  { label: "No way for the reader to act", ai: 97, human: 38, present: false },
];

export const structureSource = "Share of B2B posts showing each pattern. Source: Sitefire / SlopShape v3, arXiv 2609.15369 (Sept 2026).";

/** Words per sentence. The draft is metronomic; the writer's own samples are not. */
const wc = (t: string) => t.trim().split(/\s+/).length;
const sd = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};
export const docWords = detectDoc.reduce((n, s) => n + wc(s.text), 0);
export const rhythm = {
  draft: detectDoc.map((s) => wc(s.text)),
  writer: [5, 23, 8, 32, 6, 14, 21],
};
export const rhythmSd = { draft: sd(rhythm.draft).toFixed(1), writer: sd(rhythm.writer).toFixed(1) };
