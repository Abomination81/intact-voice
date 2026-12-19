import { brand } from "@/lib/brand";

/** One story used across the homepage and product pages: a launch note for a fictional "Smart Reminders" feature. */
export const demoLink = `${brand.domain}/reminders`;

export type DemoSentence = { draft: string; heat: number };

/** The AI-sounding draft, sentence by sentence, with an illustrative AI-detector score per sentence (0 to 1). */
export const draftSentences: DemoSentence[] = [
  { draft: "In today's fast-paced world, getting paid on time matters more than ever.", heat: 0.97 },
  { draft: "That's why we're excited to introduce Smart Reminders, a game-changing way to streamline your invoicing.", heat: 0.93 },
  { draft: "Invoices unpaid after 14 days are now escalated automatically.", heat: 0.46 },
  { draft: "In our beta, teams recovered $32,960 in late payments.", heat: 0.38 },
  { draft: "Ultimately, it's not just about reminders, it's about building lasting client relationships.", heat: 0.95 },
  { draft: `Learn more at ${demoLink}.`, heat: 0.52 },
];

/**
 * What the demo flags in the draft, in reading order: the exact phrases, the pattern's name (Detect's signal labels,
 * contract SIGNALS) and a plain reason. `phrases` must appear verbatim in draftSentences.
 */
export const draftSignals: { label: string; phrases: string[]; quote: string; why: string }[] = [
  { label: "Stock opener", phrases: ["In today's fast-paced world"], quote: "In today's fast-paced world",
    why: "A scene-setter that could open any post on any topic. Readers and detectors both link it to AI." },
  { label: "Inflated importance", phrases: ["matters more than ever"], quote: "matters more than ever",
    why: "Says it matters instead of showing why." },
  { label: "Hype vocabulary", phrases: ["excited to introduce", "game-changing", "streamline"], quote: "excited to introduce … game-changing … streamline",
    why: "Words AI drafts overuse. People skim past them." },
  { label: "Not X, it's Y", phrases: ["it's not just about reminders, it's about"], quote: "it's not just about reminders, it's about…",
    why: "A negate-then-reframe line, several times more common in AI text than in human writing." },
];

/** Split a draft sentence into plain runs and flagged runs (signal = index into draftSignals). */
export function markSignals(sentence: string): { t: string; signal: number }[] {
  const hits = draftSignals.flatMap((s, signal) => s.phrases.map((ph) => ({ ph, signal, at: sentence.indexOf(ph) }))).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at);
  const out: { t: string; signal: number }[] = [];
  let i = 0;
  for (const h of hits) {
    if (h.at < i) continue;
    if (h.at > i) out.push({ t: sentence.slice(i, h.at), signal: -1 });
    out.push({ t: h.ph, signal: h.signal });
    i = h.at + h.ph.length;
  }
  if (i < sentence.length) out.push({ t: sentence.slice(i), signal: -1 });
  return out;
}

export const draftWordCount = draftSentences.map((s) => s.draft).join(" ").split(/\s+/).length;

/** Illustrative AI-detector score of the unedited demo draft (0 to 1). Sample data for the demos, not a measured result. */
export const draftScore = 0.99;

/**
 * The hero card's real run: the full draft above (61 words) sent through the production engine on 7 Oct 2026,
 * standard strength, strict fact check, no voice profile (cli.ts rewrite --platform blog). Scores are the engine's own
 * AI-detector likelihood (IntactVoice Detect: MELD, Vanguard, desklib combined), before and after. Replace by re-running
 * the same draft; never hand-edit the output text or the numbers.
 */
export const realRun = {
  date: "7 Oct 2026",
  settings: "standard strength · strict fact check · no voice profile",
  before: 0.8184,
  after: 0.1113,
  detectors: { meld: 0.1069, vanguard: 0.0051, desklib: 0.2219 },
  output: "Smart Reminders now offers automatic escalations for invoices that are over 14 days late. We all want to get paid in a timely manner.\n\nSmart Reminders is meant to make invoicing simple. $32,960 was recovered in late payments by beta teams.\n\nFor more: example.com/reminders",
  facts: ["14 days", "$32,960", "example.com/reminders"],
} as const;
