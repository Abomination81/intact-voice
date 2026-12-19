import { demoLink } from "./content";

/**
 * Example voices for the marketing demos: the same AI draft rewritten as four kinds of writer.
 * Every line is original sample copy written for this site (no real person's posts are quoted or imitated); the traits
 * come from how these groups write in public (deploy/VOICE-PERSONAS.md). Facts are identical in every version:
 * 14 days, $32,960 and the link must appear exactly as in the draft.
 */
export type PersonaId = "founder" | "exec" | "creator" | "newsletter";

export type Persona = {
  id: PersonaId;
  name: string;            // "Startup founder"
  short: string;           // compact label for tight spaces
  style: string;           // two or three observable traits, shown under the name
  where: string;           // where this writer usually posts
  /** Standard-strength rewrite, sentence by sentence, without the link line. */
  standard: string[];
  /** Deep-strength rewrite (more candidates, new plan). */
  deep: string[];
  /** How this writer introduces a link. */
  linkLead: string;
  /** Sentences on separate lines (short-line posting) instead of one paragraph. */
  lines?: boolean;
  /** One-line version of the bento example (draft: stock opener + the 14-day rule). */
  line: string;
  /** Illustrative AI-detector score of the rewrite (0 to 1) and closeness to the voice. */
  after: number;
  match: number;
};

export const personas: Persona[] = [
  {
    id: "founder", name: "Startup founder", short: "Founder", style: "Casual, lowercase", where: "X",
    standard: [
      "late invoices were eating our customers' weeks.",
      "so reminders escalate on their own now. 14 days unpaid → firmer nudge.",
      "beta teams got $32,960 back. turns out polite nagging works",
    ],
    deep: [
      "$32,960.",
      "that's what beta teams got back in late payments.",
      "the change is boring on purpose: 14 days unpaid and the reminder escalates. nobody has to remember to chase",
    ],
    linkLead: "", lines: true,
    line: "late invoices were eating our customers' weeks. now 14 days unpaid → firmer nudge, automatically.",
    after: 0.03, match: 0.93,
  },
  {
    id: "exec", name: "Corporate exec", short: "Exec", style: "Measured, formal", where: "LinkedIn",
    standard: [
      "Late payments put a real strain on the businesses we serve.",
      "Today we are introducing Smart Reminders, which escalates any invoice still unpaid after 14 days.",
      "During the beta, participating teams recovered $32,960 in late payments.",
    ],
    deep: [
      "During our beta, participating teams recovered $32,960 in late payments.",
      "The mechanism is simple: any invoice still unpaid after 14 days is escalated automatically.",
      "We expect it to save our customers a meaningful amount of time.",
    ],
    linkLead: "More at ",
    line: "Late payments strain the businesses we serve. Invoices unpaid after 14 days now escalate automatically.",
    after: 0.07, match: 0.91,
  },
  {
    id: "creator", name: "Creator", short: "Creator", style: "Energetic, to followers", where: "Instagram, TikTok",
    standard: [
      "If you send invoices, you need this.",
      "You know that client you keep chasing? Now the reminder does it for you: 14 days unpaid and it gets firmer, automatically.",
      "Beta teams got $32,960 back!",
    ],
    deep: [
      "Okay, $32,960. That's what beta teams got back!",
      "Once an invoice hits 14 days unpaid, the reminder gets firmer on its own.",
      "No more awkward follow-up messages from you.",
    ],
    linkLead: "Try it here: ",
    line: "You shouldn't have to chase anyone for money! 14 days unpaid? The reminder gets firmer by itself.",
    after: 0.04, match: 0.92,
  },
  {
    id: "newsletter", name: "Newsletter writer", short: "Newsletter", style: "First person, asides", where: "Email",
    standard: [
      "A quick one this week.",
      "If you've ever lost an afternoon chasing invoices, reminders now escalate on their own once an invoice is 14 days unpaid.",
      "In the beta, that brought back $32,960 for the teams who tried it (more than I expected, honestly).",
    ],
    deep: [
      "I keep a list of jobs nobody wants, and chasing late invoices is near the top.",
      "So this one makes me happy: an invoice still unpaid after 14 days now gets a firmer reminder without anyone having to remember.",
      "Beta teams recovered $32,960 that way.",
    ],
    linkLead: "Details at ",
    line: "If you've ever lost an afternoon chasing invoices: reminders now escalate on their own after 14 days.",
    after: 0.05, match: 0.94,
  },
];

export const personaById = (id: PersonaId) => personas.find((p) => p.id === id)!;

/** The full standard rewrite as shown in the home demo, with the link line. */
export const personaPost = (p: Persona) => [...p.standard, `${p.linkLead}${demoLink}`].join(p.lines ? "\n" : " ");

/** The draft line the bento card rewrites (stock opener, inflated importance, then the 14-day rule). */
export const bentoDraft: (string | [string])[] = [
  ["In today's fast-paced world,"], " getting paid on time ", ["matters more than ever."], " Invoices unpaid after 14 days are now escalated automatically.",
];

/** Facts the demos lock, in order of appearance. Same strings in every persona. */
export const lockedFacts = [
  { value: "14 days", kind: "Duration", type: "number_unit" },
  { value: "$32,960", kind: "Money", type: "number_unit" },
  { value: demoLink, kind: "Link", type: "link" },
] as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const factRe = new RegExp(`(${lockedFacts.map((f) => escape(f.value)).join("|")})`, "g");
/** Split text into plain runs and fact runs (fact = index into lockedFacts). */
export const splitLocked = (t: string) =>
  t.split(factRe).filter(Boolean).map((x) => ({ t: x, fact: lockedFacts.findIndex((f) => f.value === x) }));
